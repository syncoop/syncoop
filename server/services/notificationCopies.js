import { randomBytes, createHash } from 'node:crypto';
import Joi from 'joi';
import db, { id } from '../db/connection.js';
import { getCurrentlyOwnedEstates } from '../db/estates.js';
import { currentOwner, getPeople } from './owners.js';
import { runAlone } from './lock.js';
import { InvalidRequestError } from './errors.js';
import config from '../config.js';

const copies = db.get('notificationCopies');
copies.createIndex({ user: 1, condo: 1, email: 1 }, { unique: true });
copies.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
const token = () => randomBytes(32).toString('hex');
const digest = value => createHash('sha256').update(value).digest('hex');
const link = (action, key) => config.websiteRoot + '/copies#' + action + '/' + key;
const allowed = new Set(['newassembly', 'voteopened', 'voteclosed', 'secondvote', 'newdoc', 'newmsg', 'event', 'poll', 'matter_shared'].map(k => 'notif.' + k));

async function holdings({ user, condo }) {
  const lots = await getCurrentlyOwnedEstates(user, condo);
  return lots.flatMap(lot => {
    const owner = currentOwner(lot);
    return getPeople(owner).some(p => String(p.user) === String(user)) ? [lot._id + '/' + new Date(owner.fromDate).getTime()] : [];
  });
}
const current = (row, lots) => row.holdings.some(key => lots.includes(key));
const fields = { projection: { email: 1, confirmed: 1, expires: 1 } };

export async function manageCopies(container, req) {
  const key = { user: id(req.user._id), condo: req.condo._id };
  const lots = await holdings(key);
  if (!lots.length || req.condo.type === 'sci' || req.condo.archived || req.auditScope?.support) throw Object.assign(new Error('Current owners only.'), { status: 403 });
  if (req.method === 'DELETE') await copies.remove({ ...key, _id: id(req.params.copy) });
  if (req.method === 'POST') {
    const email = Joi.attempt(req.body?.email, Joi.string().trim().lowercase().email().max(254).required());
    const owner = await container.get('user').getById(key.user);
    const mail = container.get('externalcontact');
    if (!mail.canSend() || email === owner.contact.email?.toLowerCase()) throw new InvalidRequestError('Email unavailable.');
    await runAlone('copies:' + key.user + ':' + key.condo, async () => {
      const existing = await copies.find({ ...key });
      for (const row of existing) {
        if (!current(row, lots) || row.expires <= new Date()) await copies.remove({ _id: row._id });
      }
      if (await copies.count(key) >= 5 || await copies.count({ ...key, email })) throw new InvalidRequestError('Already invited or limit reached.');
      const secret = token();
      const entry = await copies.insert({ ...key, email, holdings: lots, invitation: digest(secret), expires: new Date(Date.now() + 48 * 3600000) });
      const sent = await mail.send(email, 'copy', { user: { contact: { firstname: '' } }, invite: true, ownerName: owner.contact.firstname, link: link('accept', secret) }, owner.language);
      if (!sent) {
        await copies.remove({ _id: entry._id });
        throw new InvalidRequestError('Email unavailable.');
      }
    });
  }
  return copies.find({ ...key, holdings: { $in: lots }, $or: [{ expires: { $gt: new Date() } }, { confirmed: { $exists: true } }] }, fields);
}

export async function answerCopy({ action, key } = {}) {
  if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)) return false;
  if (action === 'stop') return !!(await copies.remove({ stop: key })).deleted;
  if (action !== 'accept') return false;
  const filter = { invitation: digest(key), expires: { $gt: new Date() } };
  const row = await copies.findOne(filter);
  if (!row || !current(row, await holdings(row))) return false;
  const result = await copies.update(filter, { $set: { confirmed: new Date(), stop: token() }, $unset: { invitation: '', expires: '' } });
  return !!result.matched;
}

export async function notifyCopies(mail, user, condo, notification) {
  if (!condo || condo.archived || condo.type === 'sci' || !allowed.has(notification.title) || !mail.canSend()) return;
  const key = { user: user._id, condo: condo._id };
  const list = await copies.find({ ...key, confirmed: { $exists: true } });
  if (!list.length) return;
  const lots = await holdings(key);
  for (const row of list) {
    if (!current(row, lots)) {
      await copies.remove({ _id: row._id });
      continue;
    }
    if (row.email === user.contact.email?.toLowerCase()) continue;
    // Never pass the original route, owner account, attachments or private message content.
    mail.send(row.email, 'copy', { user: { contact: { firstname: '' } }, invite: false, title: notification.title, condoname: condo.name,
      label: notification.title === 'notif.newmsg' ? '' : notification.label, link: link('stop', row.stop) }, user.language);
  }
}
