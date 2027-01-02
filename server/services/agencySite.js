import { cursor } from './MessageService.js';
import { specialist } from './portfolio.js';
import { getToday } from './scirules.js';
import { prepareFile } from './files.js';
import { randomBytes, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import Joi from 'joi';
import pug from 'pug';
import db, { id } from '../db/connection.js';
import config from '../config.js';
import { configuration, changeAgency } from './agency.js';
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
  fees: text(2500), team: text(2500), alerts: Joi.boolean(), rss: Joi.boolean(), atom: Joi.boolean(),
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
      const unset = Object.fromEntries(['logo', 'phone', 'intro', 'legal', 'fees', 'team', 'alerts', 'rss', 'atom', ...serviceKeys].filter(k => !site[k]).map(k => [k, '']));
      const values = Object.fromEntries(Object.entries(site).filter(([key]) => !Object.hasOwn(unset, key)));
      await sites.update({ _id: hoa }, { $set: values, ...(Object.keys(unset).length && { $unset: unset }) }, { upsert: true });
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
      await cards.update({ hoa, record }, { $set: { advert: value, updated: new Date() }, $setOnInsert: { key: randomBytes(10).toString('hex') } }, { upsert: true });
    }
  }
  return siteSettings(ctx);
}

let template;
const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 });
const baseUrl = site => config.websiteRoot + '/agence/' + site.slug;
const criteria = Joi.object({ city: text(100).allow(''), budget: Joi.number().positive().max(1e10).empty(''),
  area: Joi.number().positive().max(1000000).empty(''), rooms: Joi.number().integer().positive().max(1000).empty('') });
const criteriaKeys = ['city', 'budget', 'area', 'rooms'];
const searchFor = query => Object.fromEntries(criteriaKeys.filter(key => query[key]).map(key => [key, query[key]]));
const matches = (advert, filter) => (!filter.city || advert.city.toLocaleLowerCase('fr').includes(filter.city.toLocaleLowerCase('fr'))) &&
  (!filter.budget || advert.price <= Math.round(filter.budget * 100)) && (!filter.rooms || advert.rooms >= filter.rooms) &&
  (!filter.area || advert.area >= filter.area);

const xml = value => String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const formats = { rss: 'application/rss+xml', atom: 'application/atom+xml' };

function subscriptions({ site, rent, sale }) {
  return Object.entries(formats).flatMap(([feed, mime]) => !site[feed] ? [] :
    Object.entries({ rent, sale }).filter(([, active]) => active).map(([type]) => ({
      feed, mime, type, title: site.name + ' \u00b7 ' + (type === 'sale' ? 'Acheter' : 'Louer'),
      url: baseUrl(site) + '?feed=' + feed + '&type=' + type
    })));
}

export async function publishedListings(container, hoa, type) {
  const site = await sites.findOne({ _id: hoa, enabled: true }, { projection: { slug: 1 } });
  const view = site && await siteView(container, site.slug, { type }, false, true);
  if (!view || String(view.site._id) !== String(hoa)) return [];
  return view.visible.map(({ key, advert }) => ({ id: key, title: advert.title, city: advert.city,
    transaction: advert.transaction, priceCents: advert.price, url: baseUrl(site) + '?bien=' + key }));
}

export async function siteFeed(container, name, { feed, type }) {
  if (!['rent', 'sale'].includes(type) || typeof feed !== 'string' || !Object.hasOwn(formats, feed)) return;
  const view = await siteView(container, name, { type }, false, true);
  const channel = view && subscriptions(view).find(f => f.feed === feed && f.type === type);
  if (!channel) return;
  const base = baseUrl(view.site);
  const link = xml(base + '?type=' + type);
  const title = xml(channel.title);
  const entries = view.visible.map(({ _id, key, advert, updated }) => ({
    date: updated || _id.getTimestamp(), url: xml(base + '?bien=' + key),
    label: xml(advert.title + ' \u00b7 ' + advert.city + ' \u00b7 ' + (advert.price / 100).toLocaleString('fr-FR') + (type === 'sale' ? ' \u20ac' : ' \u20ac/mois'))
  })).sort((a, b) => b.date - a.date).slice(0, 50);
  const head = '<?xml version="1.0" encoding="UTF-8"?>';
  const self = xml(channel.url);
  const updated = (entries[0]?.date || new Date()).toISOString();
  const content = feed === 'rss'
    ? '<rss version="2.0"><channel><title>' + title + '</title><link>' + link + '</link><description>' + title + '</description>' +
      entries.map(e => '<item><title>' + e.label + '</title><link>' + e.url + '</link><guid>' + e.url + '</guid><pubDate>' + e.date.toUTCString() + '</pubDate></item>').join('') + '</channel></rss>'
    : '<feed xmlns="http://www.w3.org/2005/Atom"><id>' + self + '</id><title>' + title + '</title><author><name>' + xml(view.site.name) +
      '</name></author><updated>' + updated + '</updated><link rel="self" href="' + self + '"/><link href="' + link + '"/>' +
      entries.map(e => '<entry><id>' + e.url + '</id><title>' + e.label + '</title><link href="' + e.url + '"/><updated>' + e.date.toISOString() + '</updated></entry>').join('') + '</feed>';
  return { type: channel.mime, content: head + content };
}

export async function siteMap(container, name) {
  const view = await siteView(container, name, {}, false, true);
  if (!view) return;
  const paths = ['', ...(view.sale ? ['?type=sale'] : []), ...(view.rent ? ['?type=rent'] : []),
    ...view.sections.map(s => '?service=' + s.key), ...(view.visible || []).map(item => '?bien=' + item.key)];
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    paths.map(path => '<url><loc>' + baseUrl(view.site) + path + '</loc></url>').join('') + '</urlset>';
}

export async function publicSite(container, name, query) {
  const view = await siteView(container, name, query);
  if (!view) return;
  const search = new URLSearchParams({ ...(view.filter && { type: view.filter }), ...view.search });
  const path = view.detail ? '?bien=' + view.detail.key : view.service ? '?service=' + view.service.key :
    (view.filter ? '?type=' + view.filter : '');
  return template({ ...view, feeds: subscriptions(view), canonical: baseUrl(view.site) + path,
    pageLink: page => '?' + new URLSearchParams([...search, ['page', page]]) });
}

async function siteView(container, name, query, contact = false, all = false) {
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
  const { value: search, error } = criteria.validate(query.bien || service ? {} : searchFor(query));
  if (error) return;
  const layout = { search, owner: hoa.owner, site, sections, service, rent, sale, account: config.websiteRoot + '/user/dashboard' };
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
    projection: { record: 1, key: 1, updated: 1, 'advert.title': 1, 'advert.transaction': 1, 'advert.price': 1, 'advert.area': 1, 'advert.rooms': 1, 'advert.city': 1 } });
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
  const visible = selected.filter(item => eligible(item) && matches(item.advert, search));
  if (all) return { ...layout, visible };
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
const hash = value => createHash('sha256').update(value).digest('hex');
const ref = Joi.string().pattern(/^[a-f0-9]{24}$/);
const token = Joi.string().pattern(/^[a-f0-9]{48}$/);
const contactForm = Joi.object({
  name: Joi.string().trim().max(100).required(),
  email: Joi.string().trim().email().max(254).required(),
  phone: Joi.string().trim().max(30).allow(''),
  city: text(100), area: Joi.number().positive().max(1000000), lots: Joi.number().integer().positive().max(100000),
  occupancy: Joi.string().valid('Libre', 'Loué'), propertyType: Joi.string().valid('Appartement', 'Maison', 'Autre'),
  text: Joi.string().trim().max(3000).required()
}).required();

export async function receiveContact(container, name, query, user, body) {
  if (body?.alert) return manageAlert(container, name, query, body);
  if (body?.reply) {
    const site = await sites.findOne({ slug: name, enabled: true });
    ensure(site);
    return inbound(container, body.reply, body.text, site._id);
  }
  const { error, value } = contactForm.validate(body);
  ensure(!error);
  const view = await siteView(container, name, query, true);
  ensure(view);
  const { site, service, detail } = view;
  const subject = detail?.title || service?.label || (query.type === 'rent' ? 'Louer' : query.type === 'sale' ? 'Acheter' : site.name);
  const project = {};
  if (service) {
    const keys = service.key === 'syndic' ? ['city', 'lots'] : ['city', 'propertyType', 'area', ...(service.key === 'gestion' ? ['occupancy'] : [])];
    for (const k of keys) if (value[k]) project[k] = value[k] + (k === 'area' ? ' m²' : k === 'lots' ? ' lots' : '');
  }
  const { name: visitor, email, phone, text } = value;
  await inbox.insert({ name: visitor, email, phone, text, project, state: 'unread', hoa: site._id, created: new Date(), subject,
    ...(detail && { listing: detail.key }), ...(user && { user: user._id }) });
  await notify(container, site, view.owner);
}

async function notify(container, site, user) {
  await container.get('notification').pushNotificationToUser({
    user, title: 'notif.newmsg', description: 'notif.newmsg_descr',
    icon: 'message', category: 'message', label: site.name, route: '/hoa/' + site._id + '/office?section=inbox'
  }).catch(error => container.get('logger').error(error));
}

export async function inbound(container, key, text, hoa, sender) {
  Joi.assert(key, token.required());
  const message = Joi.attempt(text, contactForm.extract('text'));
  const query = { replyHash: hash(key), expires: { $gt: new Date() }, ...(hoa && { hoa }) };
  const row = await inbox.findOne(query);
  ensure(row && (!sender || row.email.toLowerCase() === sender.toLowerCase()));
  const site = await sites.findOne({ _id: row.hoa, enabled: true });
  const org = await db.get('hoas').findOne({ _id: row.hoa, profile: 'professional' });
  ensure(site && org && await subscribed(row.hoa, true));
  const result = await inbox.update(query, { $unset: { replyHash: '', expires: '' }, $set: { state: 'unread' },
    $push: { history: { incoming: true, text: message, at: new Date() } } });
  ensure(result.matched);
  await notify(container, site, org.owner);
  if (row.person && org.users?.some(u => String(u) === row.person)) await notify(container, site, id(row.person));
}

async function convert(ctx, row, condo) {
  ensure(ctx.owner && ctx.entities.some(c => String(c._id) === condo));
  await db.transaction(async () => {
    const query = { _id: row._id, hoa: ctx.hoa._id, converted: { $exists: false } };
    ensure((await inbox.update(query, { $set: { converted: condo } })).matched);
    const local = { hoa: ctx.hoa._id, condo: id(condo), kind: 'contact', email: row.email.toLowerCase() };
    const records = db.get('agencyrecords');
    if (!await records.findOne(local)) await changeAgency(ctx, [{ kind: 'contact', data: {
      condo, label: row.name, email: row.email, ...(row.phone && { phone: row.phone }) } }]);
    const contact = await records.findOne(local);
    await changeAgency(ctx, [{ kind: 'prospect', data: { contact: String(contact._id), condo, origin: 'Vitrine',
      date: getToday().toISOString().slice(0, 10), person: row.person || String(ctx.actor),
      label: row.subject, note: [Object.values(row.project || {}).join(' · '), row.text].filter(Boolean).join('\n').slice(0, 3000) } }]);
  });
}

async function answer(ctx, row, text, file) {
  const site = await sites.findOne({ _id: ctx.hoa._id, enabled: true });
  ensure(site);
  const files = [];
  if (file) {
    const { content, filetype } = await prepareFile(file.buffer, ['pdf', 'jpg']);
    files.push({ filename: 'document.' + filetype, content });
  }
  const key = randomBytes(24).toString('hex');
  const provider = await ctx.container.get('module').getFirst('agencyreply');
  const replyTo = provider?.address(key);
  const sent = await ctx.container.get('externalcontact').sendAgencyNotice(row.email, {
    brand: site.name, greeting: row.subject, message: text, portal: true, replyTo,
    link: config.websiteRoot + '/agence/' + site.slug + '#reply=' + key, action: 'Répondre à l’agence'
  }, files);
  ensure(sent, 'Envoi impossible.');
  const result = await inbox.update({ _id: row._id, hoa: row.hoa }, {
    $push: { history: { text, at: new Date(), actor: ctx.actor, file: files[0]?.filename } },
    $set: { state: 'read', replyHash: hash(key), expires: new Date(Date.now() + 30 * 86400000) }
  });
  ensure(result.matched);
}

export async function siteInbox(ctx, body, params, file, query = {}) {
  const hoa = ctx.hoa._id;
  const actor = String(ctx.actor);
  const filter = { hoa };
  if (!ctx.owner) {
    ensure(!specialist(ctx.profile) && ctx.hoa.users?.some(u => String(u) === actor));
    filter.person = actor;
  }
  if (body?.remove) {
    ensure(ctx.owner && ctx.write);
    await inbox.remove({ hoa, _id: id(Joi.attempt(body.remove, ref.required())) });
  } else if (body?.key) {
    ensure(ctx.write);
    const data = Joi.attempt(body, Joi.object({ key: ref.required(), person: ref.allow(''), condo: ref,
      state: Joi.string().valid('read', 'unread', 'done', 'archived'), text: contactForm.extract('text').optional()
    }).xor('person', 'condo', 'state', 'text'));
    const target = { ...filter, _id: id(data.key) };
    const row = await inbox.findOne(target);
    ensure(row);
    if (data.text) await answer(ctx, row, data.text, file);
    else if (data.condo) await convert(ctx, row, data.condo);
    else if (data.person !== undefined) {
      ensure(ctx.owner && (!data.person || (ctx.hoa.users?.some(u => String(u) === data.person) &&
        !specialist(ctx.profiles.find(p => p.user === data.person)))));
      await inbox.update(target, { $set: { person: data.person } });
      if (data.person) await notify(ctx.container, await sites.findOne({ _id: hoa }), id(data.person));
    } else await inbox.update(target, { $set: { state: data.state } });
  }
  if (typeof query.state === 'string' && query.state) filter.state = query.state;
  if (ctx.owner && query.person) filter.person = Joi.attempt(query.person, ref.required());
  if (typeof query.q === 'string' && query.q.trim()) {
    const term = new RegExp(query.q.slice(0, 80).replace(/[^a-zA-Z0-9À-ÿ ]/g, c => '\\' + c), 'i');
    filter.$or = ['name', 'email', 'text', 'subject', 'history.text'].map(field => ({ [field]: term }));
  }
  return inbox.find({ ...filter, ...cursor(query) }, { sort: { _id: -1 }, limit: 30, projection: { replyHash: 0, expires: 0 } });
}

const alerts = db.get('agencysitealerts');
alerts.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
alerts.createIndex({ token: 1 }, { unique: true });
const day = 86400000;

async function manageAlert(container, name, query, body) {
  const site = await sites.findOne({ slug: name });
  ensure(site);
  if (body.alert === 'stop' || body.alert === 'confirm') {
    const filter = { hoa: site._id, token: hash(Joi.attempt(body.key, token.required())) };
    if (body.alert === 'stop') return alerts.remove({ hoa: site._id, stops: filter.token });
    ensure(site.enabled && site.alerts && (await alerts.update({ ...filter, active: false, expires: { $gt: new Date() } },
      { $set: { active: true, expires: new Date(Date.now() + 180 * day) } })).matched);
    return;
  }
  ensure(site.alerts && body.alert === 'subscribe' && ['sale', 'rent'].includes(query.type) && !query.bien && !query.service);
  const view = await siteView(container, name, query, false, true);
  ensure(view?.visible);
  const email = Joi.attempt(body.email, contactForm.extract('email'));
  const key = randomBytes(24).toString('hex');
  const alert = await alerts.insert({ hoa: site._id, email, active: false, type: query.type, search: view.search,
    seen: view.visible.map(item => item.key), token: hash(key), expires: new Date(Date.now() + day) });
  const sent = await container.get('externalcontact').sendAgencyNotice(email, { brand: site.name, portal: true,
    message: 'Confirmez votre alerte ' + (query.type === 'rent' ? 'location' : 'achat') + ' pour six mois. Ignorez ce message si vous n’êtes pas à l’origine de la demande.',
    action: 'Confirmer mon alerte', link: baseUrl(site) + '#confirm=' + key }, []);
  if (!sent) await alerts.remove({ _id: alert._id });
  ensure(sent);
}

export async function sendSiteAlerts(container) {
  const errors = [];
  for (const site of await sites.find({ enabled: true, alerts: true }, { projection: { slug: 1, name: 1 } })) {
    const rows = await alerts.find({ hoa: site._id, active: true, expires: { $gt: new Date() } });
    if (!rows.length) continue;
    const view = await siteView(container, site.slug, {}, false, true);
    for (const row of rows) {
      const item = view?.visible?.find(c => c.advert.transaction === row.type && !row.seen.includes(c.key) && matches(c.advert, row.search));
      if (!item) continue;
      const key = randomBytes(24).toString('hex');
      const target = { _id: row._id, active: true, seen: { $ne: item.key } };
      if (!(await alerts.update(target, { $addToSet: { seen: item.key, stops: hash(key) } })).matched) continue;
      try {
        ensure(await container.get('externalcontact').sendAgencyNotice(row.email, { brand: site.name, portal: true,
          message: [row.type === 'rent' ? 'Nouvelle location' : 'Nouvelle vente', item.advert.city, euro.format(item.advert.price / 100)].join(' · '),
          link: baseUrl(site) + '?bien=' + item.key, action: 'Voir le bien', stop: baseUrl(site) + '#stop=' + key }, []));
      } catch (error) {
        await alerts.update({ _id: row._id }, { $pull: { seen: item.key, stops: hash(key) } });
        errors.push(error);
      }
    }
  }
  if (errors.length) throw new AggregateError(errors, 'Agency listing alerts failed');
}
