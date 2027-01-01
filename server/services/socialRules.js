import Joi from 'joi';
import db from '../db/connection.js';
import config from '../config.js';
import { ensure, validate } from './agencyRules.js';

const settings = db.get('agencysettings');
const rule = Joi.object({
  provider: Joi.string().valid('facebook', 'instagram', 'linkedin').required(),
  destination: Joi.string().pattern(/^[0-9]{1,32}$/).required(),
  transaction: Joi.string().valid('rent').required(),
  mode: Joi.string().valid('manual', 'review', 'automatic', 'scheduled').required(),
  time: Joi.string().pattern(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  template: Joi.string().trim().max(700),
  photo: Joi.boolean().required(), visits: Joi.boolean().required(), remove: Joi.boolean().required()
});

// The worker and browser use the server's IANA zone. Search actual instants so DST gaps
// are skipped and the first remaining occurrence wins during a repeated hour.
export function nextSlot(time, now, zone = config.timeZone) {
  const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let ms = Math.floor(now.getTime() / 60000) * 60000;
  for (let n = 0; n < 60 * 50; n++) {
    ms += 60000;
    if (clock.format(ms) === time) return new Date(ms);
  }
  ensure(false, 'Horaires invalides.');
}

export async function saveRule(ctx, accounts, body) {
  const data = validate(rule, body);
  const target = accounts.find(a => a.module.id === data.provider && a.module.social && !a.module.manual);
  ensure(target?.connected && (await target.credentials()).account === data.destination);
  ensure((data.mode === 'scheduled') === !!data.time);
  ensure(!target.module.image || data.photo);
  ensure(!data.remove || target.module.remove);
  const saved = { ...data, connected: target.connected, owner: ctx.hoa.owner };
  await settings.update({ _id: ctx.hoa._id }, { $set: { ['socialRules.' + data.provider]: saved } });
  return data;
}

export async function socialRules(ctx) {
  const found = await settings.findOne({ _id: ctx.hoa._id }, { projection: { socialRules: 1 } });
  return found?.socialRules || {};
}

export function activeRule(ctx, rules, account, destination) {
  const current = rules[account.module.id];
  if (current?.transaction !== 'rent' || current.destination !== destination || +current.connected !== +account.connected ||
      String(current.owner) !== String(ctx.hoa.owner)) return { mode: 'manual', photo: !!account.module.image };
  const { mode, photo, visits, remove, time, transaction, template } = current;
  return { mode, photo, visits, remove, time, transaction, template };
}

export function publicMessage(listing, source, rule, template) {
  const fields = { title: source.title, text: source.text,
    rent: new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(source.rent / 100) };
  const content = (rule.template || template || 'À louer · [[title]] · [[rent]] / mois\n[[text]]')
    .replace(/\[\[(title|rent|text)\]\]/g, (_, key) => fields[key]).trim();
  const link = rule.visits && listing.bookingToken && config.websiteRoot + '/visit/' + listing.bookingToken;
  return { text: link ? content + '\nRéserver une visite · ' + link : content,
    ...(link && { bookingToken: listing.bookingToken }), ...(rule.photo && source.property.photo && { photo: source.property.photo }) };
}
