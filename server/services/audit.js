import { randomUUID } from 'node:crypto';
import config from '../config.js';
import db from '../db/connection.js';

const events = db.get('auditEvents');
const grants = db.get('supportGrants');
grants.createIndex({ grant: 1 }, { unique: true });
events.createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0 });
events.createIndex({ hoa: 1, _id: -1 });
events.createIndex({ actor: 1, _id: -1 });
events.createIndex({ status: 1, created: -1 });
grants.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });

export function record(req, action, details = {}) {
  return events.insert({
    purgeAt: new Date(Date.now() + config.retention.audit * 86400000),
    created: new Date(), request: req.auditId, actor: req.user?._id ?? req.auditActor,
    admin: !!req.user?.roles?.includes('ROLE_ADMIN'),
    method: req.method, route: req.route?.path, action, resources: req.auditResource,
    ...req.auditScope, ...details
  });
}

export function observe(logger) {
  return (req, res, next) => {
    req.auditId = randomUUID();
    res.once('close', () => {
      const route = req.route?.path;
      if (typeof route !== 'string') return;
      const status = res.writableFinished ? res.statusCode : 499;
      if (!req.auditScope && !route.startsWith('/auth/') && !req.user && status !== 401 && status !== 403 && status < 500) return;
      if (!req.auditScope && req.method === 'GET' && status < 400 && !req.user?.roles?.includes('ROLE_ADMIN')) return;
      if (req.headers['x-support-grant'] && status === 403) {
        logger.warn('Support access denied', { request: req.auditId, actor: req.user?._id, hoa: req.auditScope?.hoa });
      }
      record(req, 'http', { status }).catch(error => logger.error('Audit write failed', error));
    });
    next();
  };
}

export async function openSupport(req, hoa, reason, stepUp = false) {
  const grant = randomUUID();
  const expires = new Date(Date.now() + 30 * 60000);
  req.auditScope = { hoa, support: true };
  await record(req, 'support.open', { reason, expires });
  await grants.insert({ grant, hoa, actor: req.user._id, sid: req.sessionId, expires, stepUp });
  return { grant, expires };
}

export async function closeSupport(req, grant) {
  const filter = { grant, actor: req.user._id, sid: req.sessionId };
  const current = await grants.findOne(filter);
  if (!current) return false;
  req.auditScope = { hoa: current.hoa, support: true };
  await grants.update(filter, { $set: { expires: new Date() } });
  await record(req, 'support.close');
  return true;
}

export async function supportRead(req, res, hoa, permission) {
  const grant = req.headers?.['x-support-grant'];
  if (!grant) return false;
  const allowed = permission === 'read' && req.method === 'GET' && req.user.roles.includes('ROLE_ADMIN') &&
    req.sessionId && await grants.findOne({
      ...(!req.user.session.strong && { stepUp: true }),
      grant, hoa, actor: req.user._id, sid: req.sessionId, expires: { $gt: new Date() }
    });
  if (!allowed) {
    await record(req, 'support.denied');
    res.sendStatus(403);
    return null;
  }
  req.auditScope.support = true;
  res.set('Cache-Control', 'no-store');
  // Persist the authorization before releasing any customer data.
  await record(req, 'support.read');
  return true;
}

export function history(filter) {
  return events.find(filter, { projection: { purgeAt: 0 }, sort: { _id: -1 }, limit: 100 });
}
