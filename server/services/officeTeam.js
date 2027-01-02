import { createHash, randomBytes } from 'node:crypto';
import Joi from 'joi';
import db, { id } from '../db/connection.js';
import * as hoas from '../db/hoas.js';
import { allocate, subscribed } from './subscriptions.js';
import { assign, officeContext, validatePortfolio } from './office.js';
import { ensure } from './agencyRules.js';
import { commercialProfile } from './portfolio.js';

const invitations = db.get('officeinvitations');
invitations.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
invitations.createIndex({ digest: 1 }, { unique: true });
invitations.createIndex({ hoa: 1, email: 1 }, { unique: true });
const digest = value => createHash('sha256').update(value).digest('hex');

export async function pendingTeam(ctx) {
  ensure(ctx.owner);
  return invitations.find({ hoa: ctx.hoa._id, owner: ctx.hoa.owner, expires: { $gt: new Date() } },
    { projection: { email: 1, expires: 1, 'profile.job': 1 } });
}

export async function inviteTeam(ctx, body) {
  ensure(ctx.owner && ctx.write);
  const hoa = ctx.hoa._id;
  if (body?.revoke) {
    const key = Joi.attempt(body.revoke, Joi.string().hex().length(24));
    ensure((await invitations.remove({ hoa, _id: id(key) })).deleted);
    return { revoked: true };
  }
  const email = Joi.attempt(body?.email, Joi.string().trim().lowercase().email().required());
  ensure(!ctx.members.some(m => m.contact.email.toLowerCase() === email));
  const profile = await validatePortfolio(ctx, body?.profile, true);
  ensure(commercialProfile(profile) && !profile.cover.length);
  const token = 'team-' + randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + 7 * 86400000);
  await invitations.update({ hoa, email }, { $set: { owner: ctx.hoa.owner, digest: digest(token), profile, expires } }, { upsert: true });
  return { token, expires };
}

export async function joinTeam(container, actor, token) {
  ensure(typeof token === 'string' && /^team-[a-f0-9]{48}$/.test(token));
  const query = { digest: digest(token), expires: { $gt: new Date() } };
  const invitation = await invitations.findOne(query);
  ensure(invitation);
  return allocate(invitation.hoa, 'collaborators', async () => {
    const account = await container.get('user').getById(actor);
    ensure(account?.state === 'active' && account.contact.email.toLowerCase() === invitation.email);
    const hoa = await hoas.getById(invitation.hoa);
    ensure(hoa?.profile === 'professional' && String(hoa.owner) === String(invitation.owner) &&
      String(hoa.owner) !== String(actor) && await subscribed(hoa._id, true));
    ensure((await invitations.remove({ ...query, _id: invitation._id })).deleted);
    ensure((await hoas.addUser(hoa._id, id(String(actor)))).matched);
    const ctx = await officeContext(container, await hoas.getById(hoa._id), hoa.owner);
    await assign(ctx, { ...invitation.profile, user: String(actor) });
    return { organisation: hoa._id };
  });
}
