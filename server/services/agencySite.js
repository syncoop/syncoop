import { cursor } from './MessageService.js';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import Joi from 'joi';
import pug from 'pug';
import db, { id } from '../db/connection.js';
import config from '../config.js';
import { configuration } from './agency.js';
import { ensure } from './agencyRules.js';
import { liveSale } from './agencyTrade.js';
import { rentalListing } from './agencyProviders.js';
import { subscribed } from './subscriptions.js';

const sites = db.get('agencysites');
const cards = db.get('agencysitecards');
sites.createIndex({ slug: 1 }, { unique: true });
cards.createIndex({ hoa: 1, record: 1 }, { unique: true });
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = max => Joi.string().trim().max(max);
const image = Joi.string().max(80000).pattern(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/);
const services = [
  { activity: 'sales', key: 'vendre', label: 'Vendre', title: 'Vous souhaitez vendre votre bien ?',
    intro: 'Indiquez-nous la commune, le type de bien et la surface pour préparer un premier échange sur votre projet de vente.',
    action: 'Demander une estimation' },
  { activity: 'management', key: 'gestion', label: 'Gestion locative', title: 'Confier la gestion de votre bien',
    intro: 'Votre logement est déjà loué ou vous préparez sa mise en location ? Échangeons sur le suivi du bail, les loyers et les services adaptés à votre situation.',
    action: 'Parler de mon bien' },
  { activity: 'syndic', key: 'syndic', label: 'Syndic', title: 'Un syndic pour votre copropriété',
    intro: 'Présentez-nous votre résidence, le nombre de lots et les besoins du conseil syndical pour préparer une proposition.',
    action: 'Demander une proposition de syndic' }
];
const serviceKeys = services.map(s => s.key);
const activeServices = activities => services.filter(s => activities.includes(s.activity));
const settings = Joi.object({
  enabled: Joi.boolean().required(), slug: text(60).min(3).pattern(slug).required(),
  name: text(100).required(), intro: text(700), email: text(254).email().required(),
  phone: text(30).pattern(/^[+0-9 ().-]+$/), legal: text(2500), color: text(7).pattern(/^#[a-f0-9]{6}$/i).required(),
  logo: image, ...Object.fromEntries(serviceKeys.map(key => [key, text(1800)]))
});
const advert = Joi.object({
  title: text(120).required(), city: text(100).required(), description: text(3500).required(),
  area: Joi.number().positive().max(1000000), rooms: Joi.number().integer().positive().max(1000),
  transaction: Joi.string().valid('rent', 'sale').required(), price: Joi.number().integer().positive().required(),
  photo: image, visits: Joi.boolean(), applications: Joi.boolean()
});

function available(row, activities) {
  if (activities.includes('letting') && rentalListing(row) && row.stage === 'open') return { transaction: 'rent', price: row.rent };
  if (activities.includes('sales') && liveSale(row) && (row.transaction === undefined || row.transaction === 'sale') && row.rent == null) return { transaction: 'sale', price: row.amount };
}

export async function siteSettings(ctx) {
  ensure(ctx.owner);
  const hoa = ctx.hoa._id;
  const site = await sites.findOne({ _id: hoa }, { projection: { _id: 0 } });
  const selected = await cards.find({ hoa }, { projection: { _id: 0, record: 1, advert: 1 } });
  const { activities } = await configuration(ctx);
  return { site, selected, services: activeServices(activities), url: site && config.websiteRoot + '/agence/' + site.slug };
}

export async function editSite(ctx, input) {
  ensure(ctx.owner && ctx.write);
  const hoa = ctx.hoa._id;
  const { activities } = await configuration(ctx);
  if (input?.disable === true) {
    await sites.update({ _id: hoa }, { $set: { enabled: false } });
  } else if (input?.site) {
    const site = Joi.attempt(input.site, settings, { convert: false });
    await db.transaction(async () => {
      const current = await sites.findOne({ _id: hoa });
      ensure(!current || current.slug === site.slug, 'L’adresse de cette vitrine est déjà définie.');
      ensure(!await sites.findOne({ slug: site.slug, _id: { $ne: hoa } }), 'Adresse indisponible.');
      const unset = Object.fromEntries(['logo', 'phone', 'intro', 'legal', ...serviceKeys].filter(k => !site[k]).map(k => [k, '']));
      await sites.update({ _id: hoa }, { $set: site, ...(Object.keys(unset).length && { $unset: unset }) }, { upsert: true });
    });
  } else {
    const record = Joi.attempt(input?.record, Joi.string().hex().length(24).required());
    if (input.remove === true) await cards.remove({ hoa, record });
    else {
      ensure(await sites.findOne({ _id: hoa }));
      const value = Joi.attempt(input.advert, advert.required(), { convert: false });
      const row = await db.get('agencyrecords').findOne({ _id: id(record), hoa, condo: { $in: ctx.entities.map(e => e._id) } });
      const current = row && available(row, activities);
      ensure(current && current.price === value.price && current.transaction === value.transaction);
      ensure(current.transaction === 'rent' || !(value.visits || value.applications));
      await cards.update({ hoa, record }, { $set: { advert: value }, $setOnInsert: { key: randomBytes(10).toString('hex') } }, { upsert: true });
    }
  }
  return siteSettings(ctx);
}

let template;
const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 });
export async function publicSite(container, name, query) {
  const view = await siteView(container, name, query);
  return view && template(view);
}

async function siteView(container, name, query, contact = false) {
  if (!slug.test(name) || name.length > 60) return;
  const site = await sites.findOne({ slug: name, enabled: true });
  if (!site) return;
  const hoa = await db.get('hoas').findOne({ _id: site._id, profile: 'professional' });
  if (!hoa || !await subscribed(hoa._id, true)) return;
  const { activities } = await configuration({ hoa });
  const sections = activeServices(activities);
  const service = sections.find(s => s.key === query.service);
  if (query.service !== undefined && !service) return;
  const rent = activities.includes('letting');
  const sale = activities.includes('sales');
  if ((query.type === 'rent' && !rent) || (query.type === 'sale' && !sale)) return;
  template ??= pug.compileFile(fileURLToPath(new URL('./agencySite.pug', import.meta.url)), { compileDebug: false });
  const layout = { owner: hoa.owner, site, sections, service, rent, sale, account: config.websiteRoot + '/user/dashboard' };
  if (contact && query.bien === undefined) return layout;
  if (service || (!rent && !sale)) {
    if (query.bien !== undefined || query.type) return;
    return { ...layout, listings: [], filter: '', pages: 0 };
  }
  const entities = await container.get('hoa').getAllCondominiums(hoa._id);
  if (query.bien !== undefined && (typeof query.bien !== 'string' || !/^[a-f0-9]{20}$/.test(query.bien))) return;
  const filter = ['rent', 'sale'].includes(query.type) && !query.bien ? query.type : '';
  const selected = await cards.find({ hoa: hoa._id, ...(query.bien && { key: query.bien }),
    ...(filter && { 'advert.transaction': filter }) }, { sort: { _id: -1 },
    projection: { record: 1, key: 1, 'advert.transaction': 1, 'advert.price': 1 } });
  const rows = await db.get('agencyrecords').find({ hoa: hoa._id, _id: { $in: selected.map(c => id(c.record)) },
    condo: { $in: entities.map(e => e._id) } }, { projection: { kind: 1, transaction: 1, stage: 1, amount: 1, rent: 1,
    sale: 1, salePrice: 1, contract: 1, accepted: 1, terminated: 1, archived: 1, bookingToken: 1, applyToken: 1 } });
  const records = new Map(rows.map(r => [String(r._id), r]));
  // Load images only for the current page, after checking eligibility and prices.
  const eligible = ({ record, advert }) => {
    const row = records.get(record);
    const current = row && available(row, activities);
    return current && current.transaction === advert.transaction && current.price === advert.price;
  };
  const visible = selected.filter(eligible);
  const pages = Math.ceil(visible.length / 12);
  const page = Math.max(1, Math.min(pages, typeof query.page === 'string' ? parseInt(query.page, 10) || 1 : 1));
  const items = visible.slice((page - 1) * 12, page * 12);
  const content = await cards.find({ hoa: hoa._id, _id: { $in: items.map(item => item._id) } }, { sort: { _id: -1 } });
  const listings = [];
  for (const { key, record, advert } of content.filter(eligible)) {
    const row = records.get(record);
    const rental = advert.transaction === 'rent';
    listings.push({ ...advert, key, rental, amount: euro.format(advert.price / 100),
      visit: rental && advert.visits && row.bookingToken && config.websiteRoot + '/visit/' + row.bookingToken,
      apply: rental && advert.applications && row.applyToken && config.websiteRoot + '/apply/' + row.applyToken });
  }
  const detail = listings.find(item => item.key === query.bien);
  if (query.bien !== undefined && !detail) return;
  return { ...layout, detail, filter, listings, page, pages };
}

const inbox = db.get('agencysitemessages');
inbox.createIndex({ hoa: 1, _id: -1 });
const contactForm = Joi.object({
  name: Joi.string().trim().max(100).required(),
  email: Joi.string().trim().email().max(254).required(),
  phone: Joi.string().trim().max(30).allow(''),
  text: Joi.string().trim().max(3000).required()
}).required();

export async function receiveContact(container, name, query, user, body) {
  const { error, value } = contactForm.validate(body);
  ensure(!error);
  const view = await siteView(container, name, query, true);
  ensure(view);
  const { site, service, detail } = view;
  const subject = detail?.title || service?.label || (query.type === 'rent' ? 'Louer' : query.type === 'sale' ? 'Acheter' : site.name);
  await inbox.insert({ ...value, hoa: site._id, created: new Date(), subject,
    ...(detail && { listing: detail.key }), ...(user && { user: user._id }) });
  await container.get('notification').pushNotificationToUser({
    user: view.owner, title: 'notif.newmsg', description: 'notif.newmsg_descr',
    icon: 'message', category: 'message', label: site.name, route: '/hoa/' + site._id + '/office?section=inbox'
  }).catch(error => container.get('logger').error(error));
}

export async function siteInbox(ctx, body) {
  ensure(ctx.owner);
  const hoa = ctx.hoa._id;
  if (body?.remove) {
    ensure(ctx.write && typeof body.remove === 'string' && /^[a-f0-9]{24}$/.test(body.remove));
    await inbox.remove({ hoa, _id: id(body.remove) });
  }
  return inbox.find({ hoa, ...cursor(body || {}) }, { sort: { _id: -1 }, limit: 30 });
}
