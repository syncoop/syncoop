import { getToday } from './scirules.js';
import db from '../db/connection.js';

export const portfolios = db.get('portfolios');
portfolios.createIndex({ hoa: 1, user: 1 }, { unique: true });

export function allows(profile, condo, day = getToday().toISOString().slice(0, 10)) {
  if (profile?.job === 'agent' && !(profile.start <= day && day <= profile.expiry)) return false;
  return !profile || profile.all || profile.entities.includes(String(condo)) ||
    (profile.from <= day && day <= profile.until && profile.cover.includes(String(condo)));
}

export const commercialKinds = ['task', 'contact', 'prospect', 'sale', 'listing', 'candidate', 'viewing'];
export const commercialProfile = profile => ['agent', 'salesperson'].includes(profile?.job);
export const permissions = { agent: [], salesperson: [], technical: ['visit'], litigation: ['dispute'], assistant: ['visit', 'dispute'] };
export const specialist = profile => Object.hasOwn(permissions, profile?.job);

export function canAssign(ctx, person, condo, kind) {
  const profile = ctx.profiles.find(p => p.user === person);
  return ctx.members.some(m => String(m._id) === person) && allows(profile, condo) &&
    (!specialist(profile) || (commercialProfile(profile)
      ? commercialKinds.includes(kind)
      : permissions[profile.job].includes(kind)));
}

export async function visible(hoa, user, entities) {
  if (!user || String(hoa.owner) === String(user)) return entities;
  const profile = await portfolios.findOne({ hoa: hoa._id, user: String(user) });
  return specialist(profile) ? [] : entities.filter(entity => allows(profile, entity._id));
}

export async function managers(hoa, condo) {
  const profiles = await portfolios.find({ hoa: hoa._id });
  return [hoa.owner, ...(hoa.users || []).filter(user => {
    const profile = profiles.find(row => row.user === String(user));
    return !specialist(profile) && allows(profile, condo);
  })].map(String);
}
