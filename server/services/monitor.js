import { readdir, lstat } from 'node:fs/promises';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import nodemailer from 'nodemailer';
import db from '../db/connection.js';
import config from '../config.js';
import logger from '../logger.js';
import { getEmailSettings } from '../modules/smtp/index.js';
import { getSchedule } from '../jobs/schedule.js';
import { getBackups } from './backup.js';
import { RuleError } from './errors.js';

const runs = db.get('jobRuns');
runs.createIndex({ started: 1 }, { expireAfterSeconds: 90 * 86400 });
const settings = db.get('monitorSettings');
const hour = 3600000;

// Only scan storage on demand. Do not follow links outside the uploads directory.
let measuring;
export function storage() {
  measuring ??= measure().finally(() => { measuring = undefined; });
  return measuring;
}

async function measure() {
  const root = config.upload.directory;
  const sizes = new Map();
  for (const dir of await readdir(root, { withFileTypes: true })) {
    if (!dir.isDirectory() || !/^[a-f0-9]{24}$/.test(dir.name)) continue;
    const folder = path.join(root, dir.name);
    let bytes = 0;
    for (const file of await readdir(folder, { withFileTypes: true })) {
      if (!file.isFile()) continue;
      const info = await lstat(path.join(folder, file.name)).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (info?.isFile()) bytes += info.size;
    }
    sizes.set(dir.name, bytes);
  }
  const organisations = {};
  for (const { _id, hoa } of await db.get('condominiums').find({}, { projection: { hoa: 1 } })) {
    organisations[hoa] = (organisations[hoa] || 0) + (sizes.get(String(_id)) || 0);
  }
  return { bytes: [...sizes.values()].reduce((a, b) => a + b, 0), organisations };
}

export async function notifyFailure(name, failed) {
  const options = await settings.findOne({ _id: 'alerts' });
  if (!options?.email) return;
  const { smtp, from } = getEmailSettings();
  if (!smtp) return;
  const jobs = db.get('jobs');
  const { matched } = await jobs.update({ name, $or: [{ alerted: { $exists: false } }, { alerted: { $lte: new Date(failed - hour) } }] }, { $set: { alerted: failed } });
  if (!matched) return;
  const transport = nodemailer.createTransport({ ...smtp, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
  try {
    await transport.sendMail({ from, to: options.email, subject: 'Syncoop · ' + name,
      text: 'Échec de la tâche / Job failed · ' + name + ' · ' + failed.toISOString() + '\n' + config.websiteRoot + '/admin/monitor' });
  } catch (error) {
    await jobs.update({ name, alerted: failed }, { $unset: { alerted: '' } });
    throw error;
  } finally {
    transport.close();
  }
}

export async function monitor(health) {
  const state = await health.getState();
  const since = new Date(Date.now() - 24 * hour);
  const audit = db.get('auditEvents');
  const [history, jobs, errors, rejected, active, alerts, backups, failures] = await Promise.all([
    runs.find({}, { sort: { started: -1 }, limit: 100 }),
    db.get('jobs').find({}, { projection: { error: 0 } }),
    audit.count({ created: { $gte: since }, status: { $gte: 500 } }),
    audit.count({ created: { $gte: since }, route: { $in: ['/auth/login', '/auth/twofactor', '/auth/passkey'] }, status: 401 }),
    db.get('supportGrants').count({ expires: { $gt: new Date() } }),
    settings.findOne({ _id: 'alerts' }),
    config.backup.directory ? getBackups(config.backup.directory) : [],
    audit.find({ created: { $gte: since }, status: { $gte: 500 } }, { projection: { route: 1, method: 1, status: 1, request: 1, created: 1 }, sort: { created: -1 }, limit: 30 })
  ]);
  return { ...state, history, errors, rejected, active, failures, smtp: !!getEmailSettings().smtp, email: alerts?.email || '',
    backup: backups[0]?.date, schedule: getSchedule().map(({ name, hours }) => ({
      ...jobs.find(job => job.name === name), name, hours, status: state.checks['job_' + name]
    })) };
}

export async function configureAlerts(email) {
  if (typeof email !== 'string' || email.length > 254 || (email && !/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(email))) throw new RuleError('alert_email', 'Invalid email');
  await settings.update({ _id: 'alerts' }, { $set: { email } }, { upsert: true });
  return { email };
}

const pending = new Set();
export async function retry(name) {
  if (!getSchedule().some(job => job.name === name) || !await db.get('jobs').findOne({ name, failed: { $exists: true } }) || pending.has(name)) {
    throw new RuleError('retry_unavailable', 'Only failed scheduled jobs can be retried.');
  }
  const worker = new Worker(new URL('../jobs/' + name + '.js', import.meta.url));
  pending.add(name);
  worker.on('error', error => logger.error(error));
  worker.once('exit', () => pending.delete(name));
  return { started: true };
}
