import { Connectors } from './connectors.js';
import { inboundContact, sharedApplications } from './agencyApplications.js';
import { checkBankClose } from './agencyBank.js';
import { socialAction, socialPosts, stageSocial, retireListing, socialTargets, publishStaged } from './agencySocial.js';
import { createCode, checkCode } from './mail/code.js';
import config from '../config.js';
import { subscribed } from './subscriptions.js';
import db, { id } from '../db/connection.js';
import { leases, operations } from '../db/sci.js';
import { change, runAlone } from './lock.js';
import { getMonthEnd, getToday } from './scirules.js';
import { providers, useListingProvider, publicationAccounts, configureDestination, delivery, rentalListing } from './agencyProviders.js';
import { trade, matchProspects, visitReport, liveSale, saleInFeed, issueSplit } from './agencyTrade.js';
import { sales } from './agencySales.js';
import { transferFile, transferRequest } from './agencyTransfers.js';
import Joi from 'joi';
import { randomBytes, createHash } from 'node:crypto';
import { commercialKinds, canAssign, specialist } from './portfolio.js';
import { ensure, validate, schemas, codeRequest, booking, settings, posting, totals, transferable, feeSummary } from './agencyRules.js';
import { readRows } from './spreadsheet.js';
import { parseNumber } from './bankformats.js';
import { prepareFile } from './files.js';
import { officePdf } from './officeReport.js';

const codes = db.get('agencyvisitcodes');
codes.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
const configs = db.get('agencysettings');
const records = db.get('agencyrecords');
records.createIndex({ bookedBy: 1 }, { sparse: true });
const feeds = db.get('agencyfeeds');
feeds.createIndex({ hoa: 1, provider: 1 }, { unique: true });
feeds.createIndex({ digest: 1 }, { unique: true });
const journal = db.get('agencyjournal');
const bills = db.get('agencybills');
bills.createIndex({ hoa: 1, mandate: 1, month: 1 }, { unique: true });
records.createIndex({ hoa: 1, condo: 1, kind: 1 });
records.createIndex({ hoa: 1, automationKey: 1 }, { unique: true, partialFilterExpression: { automationKey: { $exists: true } } });
records.createIndex({ bookingToken: 1 }, { sparse: true, unique: true });
records.createIndex({ reader: 1 }, { sparse: true });
records.createIndex({ hoa: 1, number: 1 }, { unique: true, partialFilterExpression: { kind: 'mandate' } });
records.createIndex({ hoa: 1, condo: 1, email: 1 }, { unique: true, partialFilterExpression: { kind: 'contact' } });
journal.createIndex({ condo: 1 });
records.createIndex({ secret: 1 }, { sparse: true });
journal.createIndex({ hoa: 1, mandate: 1, sequence: 1 }, { unique: true });
journal.createIndex({ hoa: 1, reference: 1 }, { unique: true, partialFilterExpression: { reference: { $exists: true } } });
const today = () => getToday().toISOString().slice(0, 10);
const monthEnd = month => getMonthEnd(month).toISOString().slice(0, 10);
const key = s => s.trim().normalize('NFC').toLowerCase();
const stages = {
  task: ['open', 'done'], listing: ['open', 'closed'], candidate: ['new', 'visit', 'accepted', 'declined'],
  prospect: ['new', 'contacted', 'valuation', 'proposal', 'won', 'lost'],
  viewing: ['scheduled', 'confirmed', 'done', 'cancelled'],
  intervention: ['open', 'quote', 'approved', 'scheduled', 'done', 'cancelled'],
  sale: sales.stages
};
const activity = { mandate: 'management', tenant: 'management', intervention: 'management',
  listing: 'letting', candidate: 'letting', viewing: 'letting', sale: 'sales' };

export async function configuration(ctx) {
  const found = await configs.findOne({ _id: ctx.hoa._id });
  return found?.settings || { activities: ['syndic'], brand: ctx.hoa.name };
}

const commercialActivity = activities => activities.some(a => ['letting', 'management', 'sales'].includes(a));
function scope(ctx, commercial = false) {
  ensure((!specialist(ctx.profile) || (commercial && ctx.agent)) && !ctx.visitsOnly);
  return { hoa: ctx.hoa._id, condo: { $in: ctx.entities.map(c => c._id) },
    ...(ctx.agent && { person: String(ctx.actor), $and: [{ kind: { $in: commercialKinds } }] }) };
}

export async function addressContacts(ctx) {
  if (ctx.agent && !commercialActivity((await configuration(ctx)).activities)) return [];
  return records.find({ ...scope(ctx, true), kind: 'contact' }, { projection: { label: 1, email: 1, phone: 1 } });
}

async function entries(hoa, mandate) {
  return journal.find({ hoa, mandate }, { sort: { sequence: 1 } });
}

export function openTasks(ctx) {
  return records.find({ ...scope(ctx), kind: 'task', stage: 'open' }, { projection: { condo: 1, person: 1, date: 1 } });
}

async function ledger(query, mandates, summary) {
  const movements = await journal.find({ ...query, mandate: { $in: mandates.map(m => String(m._id)) } },
    { sort: { sequence: 1 }, ...(summary && { projection: { mandate: 1, lines: 1 } }) });
  const grouped = Map.groupBy(movements, e => e.mandate);
  const history = m => grouped.get(String(m._id)) || [];
  return { movements, history, balance: m => totals(history(m)) };
}

export async function workspace(ctx, summary = false) {
  const query = scope(ctx, true);
  let { activities } = await configuration(ctx);
  if (ctx.agent) activities = activities.filter(a => a !== 'syndic');
  const projection = summary ? { kind: 1, stage: 1, end: 1, retention: 1 } : { secret: 0, clauses: 0, exports: 0, skipped: 0 };
  const rows = (await records.find(query, { projection })).filter(r => (!ctx.agent || commercialActivity(activities)) &&
    (r.kind === 'prospect' ? commercialActivity(activities) : !activity[r.kind] || activities.includes(activity[r.kind])));
  for (const row of rows) {
    if (!ctx.owner && row.kind === 'sale') {
      row.splits = row.splits?.filter(s => s.role === 'agent' && s.beneficiary === String(ctx.actor));
      row.events = row.events?.filter(e => !['invoice', 'payment', 'share', 'unshare'].includes(e.action));
    }
    if (ctx.agent) {
      for (const field of ['reader', 'application', 'intake', 'publications', 'signed', 'bookedBy', 'expires', 'sent', 'payouts', 'billing']) delete row[field];
    }
    if (row.bookingToken && ctx.owner) row.bookingUrl = config.websiteRoot + '/visit/' + row.bookingToken;
    delete row.bookingToken;
    if (row.applyToken && ctx.owner) row.applyUrl = config.websiteRoot + '/apply/' + row.applyToken;
    delete row.applyToken;
    if (row.intake) delete row.intake.dossier;
    delete row.applicant;
    if (row.application) {
      if (row.application.expires <= new Date()) delete row.application;
      else delete row.application.reader;
    }
    if (row.bookedBy) row.accountLinked = true;
    delete row.bookedBy;
  }
  const properties = !ctx.agent && activities.some(a => a !== 'syndic') ? await db.get('sciproperties').find({
    condo: { $in: ctx.entities.filter(e => e.type === 'sci').map(e => e._id) }
  }, { projection: { label: 1, condo: 1 } }) : [];
  const mandates = rows.filter(r => r.kind === 'mandate');
  const { movements, balance } = await ledger(query, mandates, summary);
  for (const m of mandates) {
    m.balance = balance(m);
    m.transferable = transferable(m, m.balance.available, today());
  }
  if (summary) {
    const open = kind => rows.filter(r => r.kind === kind && r.stage === 'open').length;
    return { organisation: ctx.hoa.name, activities, properties: properties.length, tasks: open('task'), listings: open('listing'),
      mandates: mandates.map(m => ({ _id: m._id, end: m.end, transferable: m.transferable, ...m.balance })) };
  }
  const rentals = ctx.owner && activities.includes('management') ? await leases.collection.find({
    condo: { $in: ctx.entities.filter(e => e.type === 'sci').map(e => e._id) }
  }, { projection: { condo: 1, property: 1, startdate: 1, enddate: 1, 'tenants.email': 1 } }) : [];
  const enabled = Object.fromEntries(Object.entries(stages).filter(([kind]) => !activity[kind] || activities.includes(activity[kind])));
  const channels = ctx.owner && activities.includes('letting') ? await providers(ctx) : [];
  const sales = rows.filter(r => r.kind === 'sale');
  const salesEnabled = activities.includes('sales') && (ctx.owner || sales.some(r => r.advert)) && await salesProvider(ctx);
  const salesFeed = ctx.owner && salesEnabled;
  for (const sale of sales) {
    sale.saleAvailable = !!liveSale(sale);
    sale.salePublished = !!salesEnabled && saleInFeed(sale);
    sale.saleExpired = !!sale.contract && sale.contract.end < today() && !sale.accepted &&
      !sale.archived && !['lost', 'deed'].includes(sale.stage);
  }
  matchProspects(rows);
  const formats = ctx.owner && (salesFeed || channels.some(c => c.id === 'listingexport')) ?
    await ctx.container.get('module').getActive('listingformat') : [];
  const extraFeeds = [];
  for (const { id, name } of formats) {
    for (const transaction of ['rent', 'sale']) {
      if (transaction === 'sale' ? !salesFeed : !channels.some(c => c.id === 'listingexport')) continue;
      const provider = id + transaction;
      const link = await feeds.findOne({ hoa: query.hoa, provider });
      extraFeeds.push({ provider, name, transaction, shared: link?.format || null });
    }
  }
  const saleExport = salesFeed && { shared: (await feeds.findOne({ hoa: query.hoa, provider: 'salesexport' }))?.format || null };
  const issuers = ctx.profile?.job !== 'salesperson' && rows.some(r => r.splits?.some(s => s.beneficiary === String(ctx.actor))) ?
    await db.get('hoas').find({ owner: id(String(ctx.actor)), profile: 'professional', _id: { $ne: query.hoa } }, { projection: { name: 1 } }) : [];
  if (ctx.owner && !summary && activities.includes('letting')) {
    const byId = new Map(rows.filter(r => r.kind === 'listing').map(r => [String(r._id), r]));
    if (byId.size) for (const post of await socialPosts(query)) {
      const listing = byId.get(String(post.listing));
      if (listing) (listing.social ||= []).push(post);
    }
  }
  if (channels.some(c => c.exportFeed)) {
    const inbound = await hooks.find({ hoa: ctx.hoa._id }, { projection: { provider: 1 } });
    for (const channel of channels) if (inbound.some(h => h.provider === channel.id)) channel.leads = true;
    const shared = await feeds.find({ hoa: ctx.hoa._id }, { projection: { provider: 1, format: 1 } });
    for (const channel of channels) if (channel.exportFeed) {
      const link = shared.find(f => f.provider === channel.id);
      channel.shared = !!link;
      if (link) channel.sharedFormat = link.format || 'xml';
    }
  }
  if (ctx.owner && mandates.length) {
    const issued = await bills.find({ ...query, mandate: { $in: mandates.map(m => String(m._id)) } });
    const invoices = await db.get('einvoices').find({ condo: query.hoa, _id: { $in: issued.map(b => b.invoice) },
      state: { $in: matchableStates }, test: { $ne: true } }, { projection: { _id: 1 } });
    const valid = new Set(invoices.map(i => String(i._id)));
    const grouped = Map.groupBy(issued.filter(b => valid.has(String(b.invoice))), b => b.mandate);
    for (const m of mandates) m.billed = (grouped.get(String(m._id)) || []).reduce((sum, b) => sum + b.fees, 0);
  }
  const crm = ctx.owner && commercialActivity(activities) ?
    (await new Connectors('crmprovider', ctx.container).getUsable(query.hoa)).map(({ provider, name }) => ({ provider, name })) : [];
  return { rows, properties, movements, rentals, stages: enabled, channels, saleExport, extraFeeds, issuers, crm };
}

export async function sendCrmContact(ctx, body, { provider, key }) {
  ensure(ctx.owner && ctx.write && commercialActivity((await configuration(ctx)).activities) && /^[a-f0-9]{24}$/.test(key));
  const query = scope(ctx);
  const { label, email, phone } = await linked(query, key, 'contact');
  ensure(email && body?.confirm === true);
  const accounts = new Connectors('crmprovider', ctx.container);
  const target = await accounts.modules.check('crmprovider', provider);
  return runAlone('crm:' + query.hoa + ':' + provider + ':' + digest(email), async () =>
    target.sendContact(await accounts.getCredentials(query.hoa, provider), { label, email, phone }));
}

const hooks = db.get('agencyleads');
hooks.createIndex({ hoa: 1, provider: 1 }, { unique: true });
hooks.createIndex({ secret: 1 }, { unique: true });

export async function leadKey(ctx, body, { provider }) {
  const hoa = ctx.hoa._id;
  ensure(ctx.owner && ctx.write && typeof body.enable === 'boolean');
  const target = (await publicationAccounts(ctx)).find(a => a.module.id === provider && !a.module.social);
  ensure(target && (await configuration(ctx)).activities.includes('letting'));
  if (!body.enable) {
    await hooks.remove({ hoa, provider });
    return { enabled: false };
  }
  const token = randomBytes(32).toString('hex');
  await hooks.update({ hoa, provider }, { $set: { secret: digest(token) } }, { upsert: true });
  return { token };
}

const leadSchema = Joi.object({
  reference: Joi.string().pattern(/^[a-f0-9]{24}$/).required(), externalId: Joi.string().trim().max(120).required(),
  email: Joi.string().email().max(254).required(), name: Joi.string().trim().max(120).required(), message: Joi.string().trim().max(2000)
});

export async function receiveLead(container, authorization, body) {
  ensure(/^Bearer [a-f0-9]{64}$/.test(authorization));
  const secret = digest(authorization.slice(7));
  const hook = await hooks.findOne({ secret });
  ensure(hook);
  const { hoa, provider } = hook;
  const data = validate(leadSchema, body);
  const org = await db.get('hoas').findOne({ _id: hoa, profile: 'professional' });
  ensure(org && await subscribed(hoa, true));
  const ctx = { hoa: org, container };
  const target = (await publicationAccounts(ctx)).find(a => a.module.id === provider);
  ensure(target && !target.status?.paused && !target.module.social);
  return db.transaction(async () => {
    ensure((await configs.update({ _id: hoa, 'settings.activities': 'letting' }, { $inc: { version: 1 } })).matched);
    ensure(await hooks.findOne({ secret }));
    const listing = await records.findOne({ _id: id(data.reference), hoa, kind: 'listing', stage: 'open' });
    ensure(listing && rentalListing(listing) && isPublished(listing, target.all ? 'listingexport' : provider));
    const local = { hoa, condo: listing.condo };
    ensure(await db.get('condominiums').findOne({ _id: local.condo, hoa, archived: { $exists: false } }));
    const lead = digest(JSON.stringify([provider, data.reference, data.externalId]));
    if (await records.findOne({ hoa, lead })) return;
    const meta = { actor: org.owner, at: new Date() };
    const contact = await inboundContact(local, key(data.email), data.name, meta);
    await records.insert({ ...local, ...meta, lead, contact, origin: provider, person: String(org.owner), date: today(),
      kind: 'prospect', stage: 'new', listing: data.reference,
      label: provider + ' · ' + listing.label, note: data.message });
  });
}

function isPublished(listing, provider) {
  const states = new Map((listing.publications || []).map(event => [event.provider, event.published]));
  return provider ? states.get(provider) : [...states.values()].some(Boolean);
}

const withListings = (ctx, fn) => runAlone('listings:' + ctx.hoa._id, fn);

async function checkWithdrawn(ctx, provider) {
  const listings = await records.find({ hoa: ctx.hoa._id, kind: 'listing', 'publications.0': { $exists: true } }, { projection: { publications: 1 } });
  ensure(!listings.some(listing => isPublished(listing, provider)), 'Retirez d’abord les publications actives.');
}

export function changeProvider(ctx, kind, provider, change) {
  if (kind !== 'listingfeed') return change();
  return withListings(ctx, async () => {
    await checkWithdrawn(ctx, provider);
    const result = await change();
    await feeds.remove({ hoa: ctx.hoa._id, provider });
    await hooks.remove({ hoa: ctx.hoa._id, provider });
    return result;
  });
}

export async function destinationAction(ctx, body) {
  ensure(ctx.owner && ctx.write);
  return withListings(ctx, async () => {
    ensure((await configuration(ctx)).activities.includes('letting'));
    return configureDestination(ctx, body, async provider => {
      await checkWithdrawn(ctx, provider);
      await feeds.remove({ hoa: ctx.hoa._id, provider });
      await hooks.remove({ hoa: ctx.hoa._id, provider });
    });
  });
}

export async function socialPublication(ctx, body, { key }) {
  ensure(ctx.owner && ctx.write && /^[a-f0-9]{24}$/.test(key));
  return withListings(ctx, async () => {
    ensure((await configuration(ctx)).activities.includes('letting'));
    return socialAction(ctx, await linked(scope(ctx), key, 'listing'), body);
  });
}

export async function listingAction(ctx, body, { key }) {
  ensure(ctx.owner && ctx.write && body && /^[a-f0-9]{24}$/.test(key));
  const query = scope(ctx);
  return withListings(ctx, async () => {
    ensure((await configuration(ctx)).activities.includes('letting'));
    const listing = await linked(query, key, 'listing');
    const result = await useListingProvider(ctx, listing, body);
    if (result.published !== undefined) {
      const { advert, keepEmpty, ...status } = result;
      const event = { provider: body.provider, global: body.global, test: body.test, ...status, actor: ctx.actor, at: new Date() };
      const path = 'exports.' + body.provider;
      const save = () => records.update({ _id: listing._id }, { $push: { publications: event },
        ...(advert ? { $set: { [path]: advert } } : !result.published ? { $unset: { [path]: '' } } : {}) });
      if (body.provider === 'listingexport') {
        const targets = advert ? await socialTargets(ctx) : [];
        const immediate = await db.transaction(async () => {
          await save();
          if (advert) return stageSocial(ctx, listing, advert.source, targets);
          await db.get('resopublic').remove({ listing: key, hoa: ctx.hoa._id });
          await retireListing(listing, false);
          return [];
        });
        await publishStaged(immediate);
      } else await save();
      if (!result.published && !keepEmpty && !await records.findOne({ hoa: ctx.hoa._id, kind: 'listing', [path]: { $exists: true } })) {
        await feeds.remove({ hoa: ctx.hoa._id, provider: body.provider });
      }
      return status;
    }
    return result;
  });
}

export function shareFeed(ctx, body, { provider }) {
  ensure(ctx.owner && ctx.write && /^[a-z][a-z0-9]*$/.test(provider));
  return withListings(ctx, async () => {
    const query = { hoa: ctx.hoa._id, provider };
    if (body?.revoke === true) {
      await feeds.remove(query);
      return { revoked: true };
    }
    ensure(body?.share === true);
    const { format = 'xml' } = body;
    await exportListings(ctx, null, { provider, format });
    const token = randomBytes(32).toString('hex');
    await feeds.update(query, { $set: { digest: digest(token), format, at: new Date(), actor: ctx.actor } }, { upsert: true });
    return { path: '/listing-feeds/' + token + '.' + format };
  });
}

export async function sharedFeed(container, token) {
  ensure(/^[a-f0-9]{64}\.(xml|json)$/.test(token));
  const [secret, format] = token.split('.');
  const link = await feeds.findOne({ digest: digest(secret) });
  ensure(link && (link.format || 'xml') === format);
  const hoa = await db.get('hoas').findOne({ _id: link.hoa, profile: 'professional' });
  ensure(hoa && await subscribed(hoa._id, true));
  const entities = await container.get('hoa').getAllCondominiums(hoa._id);
  const ctx = { owner: true, container, hoa, entities };
  return delivery(ctx, link.provider, () => exportListings(ctx, null, { provider: link.provider, format }));
}

async function salesProvider(ctx) {
  const account = (await publicationAccounts(ctx)).find(a => a.module.id === 'listingexport');
  return account && !account.status?.paused && account.module.exportSales;
}

export async function exportListings(ctx, body, { provider, format = 'xml' }) {
  const extension = /^([a-z][a-z0-9]*)(rent|sale)$/.exec(provider);
  if (extension && !/^dest[a-f0-9]{24}$/.test(provider)) {
    const [, name, transaction] = extension;
    const converter = (await ctx.container.get('module').getActive('listingformat')).find(m => m.id === name);
    if (converter) {
      ensure(ctx.owner && format === 'json');
      const source = transaction === 'rent' ? 'listingexport' : 'salesexport';
      const feed = await exportListings(ctx, null, { provider: source, format });
      const approved = JSON.parse(feed.content.toString());
      const identifiers = (approved.listings || approved.sales).map(item => item.reference);
      const details = await db.get('resopublic').find({ hoa: ctx.hoa._id, listing: { $in: identifiers } });
      const value = converter.convert(approved, transaction, { OfficeKey: String(ctx.hoa._id), OfficeName: ctx.hoa.name },
        new Map(details.map(d => [d.listing, d])));
      return { type: 'application/json', content: Buffer.from(JSON.stringify(value)) };
    }
  }
  if (provider === 'salesexport') {
    ensure(ctx.owner && (await configuration(ctx)).activities.includes('sales'));
    const render = await salesProvider(ctx);
    ensure(render && ['xml', 'json'].includes(format));
    const offers = await records.find({ ...scope(ctx), kind: 'sale', 'advert.transaction': 'sale' });
    const data = offers.filter(saleInFeed);
    return { type: 'application/' + format, content: Buffer.from(render(data.map(r => r.advert), format)) };
  }
  ensure(ctx.owner && (await configuration(ctx)).activities.includes('letting'));
  const accounts = await publicationAccounts(ctx);
  const target = accounts.find(a => a.module.id === provider && a.module.exportFeed);
  ensure(target && !target.status?.paused && (target.module.formats || ['xml']).includes(format));
  const source = target.all ? 'listingexport' : provider;
  const listings = await records.find({ hoa: ctx.hoa._id, kind: 'listing', ['exports.' + source]: { $exists: true } }, { sort: { _id: 1 } });
  const allowed = new Set(ctx.entities.map(e => String(e._id)));
  ensure((target.module.localAccount || listings.length) && listings.every(l => rentalListing(l) && l.stage === 'open' && allowed.has(String(l.condo))), 'Vérifiez les annonces sélectionnées et les dossiers archivés.');
  const credentials = await target.credentials();
  const adverts = listings.map(listing => {
    const advert = listing.exports[source];
    // Legacy Syncoop feeds predate the explicit rent marker. Only recognise the old monthly rent schema.
    if (source === 'listingexport' && listing.transaction === undefined && advert.item?.transaction === undefined &&
        advert.item?.price?.monthlyRentCents === listing.rent && advert.item.reference === String(listing._id)) {
      advert.item.transaction = 'rent';
    }
    if (!target.all) return advert;
    ensure(advert.source?.transaction === 'rent', 'Actualisez les annonces du flux principal avant de les diffuser.');
    return target.module.publish(credentials, advert.source);
  });
  const content = await target.module.exportFeed(credentials, adverts, format);
  return { type: 'application/' + format, content: Buffer.from(content) };
}

async function linked(query, value, kind) {
  const row = await records.findOne({ ...query, _id: id(value), kind });
  ensure(row);
  return row;
}

export async function leaseDraft(ctx, body, { key }) {
  ensure(ctx.write && (await configuration(ctx)).activities.includes('letting'));
  const candidate = await linked(scope(ctx), key, 'candidate');
  ensure(candidate.stage === 'accepted');
  const local = { hoa: ctx.hoa._id, condo: candidate.condo };
  const listing = await linked(local, candidate.listing, 'listing');
  const contact = await linked(local, candidate.contact, 'contact');
  return { condo: candidate.condo, property: listing.property, rent: listing.rent / 100,
    tenants: [{ lastname: contact.label, email: contact.email, phone: contact.phone }] };
}

const rentSource = (mandate, sequence) => 'agency:' + mandate + ':' + sequence;
const eligibleRent = mandate => ({
  property: id(mandate.property), category: 'rent', state: 'confirmed', lease: { $exists: true },
  source: { $exists: false }, paidby: { $exists: false }, online: { $ne: true }, opening: { $exists: false },
  date: { $gte: new Date(mandate.date), $lte: new Date([mandate.end, today()].sort()[0]) }
});

function checkMonth(month) {
  ensure(/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= today().slice(0, 7));
}

const matchableStates = ['issued', 'sent', 'delivered', 'accepted'];
const unmatched = bill => bill.fees - bill.matches.reduce((sum, m) => sum + m.amount, 0);

export async function monthlyFees(ctx, body, { month, mandate }) {
  checkMonth(month);
  const query = scope(ctx);
  ensure((await configuration(ctx)).activities.includes('management'));
  const end = monthEnd(month);
  const mandates = await records.find({ ...query, ...(mandate && { _id: id(mandate) }), kind: 'mandate', date: { $lte: end } },
    { projection: { condo: 1, vatRate: 1, closed: 1 } });
  const { history } = await ledger({ ...query, date: { $lte: end } }, mandates, false);
  const issued = await bills.find({ ...query, month, ...(mandate && { mandate }) });
  const invoices = await db.get('einvoices').find({ condo: query.hoa, _id: { $in: issued.map(b => b.invoice) } },
    { projection: { state: 1, number: 1 } });
  const states = new Map(invoices.map(i => [String(i._id), i]));
  const byMandate = new Map(issued.map(b => [b.mandate, b]));
  // A later withdrawal may settle an earlier month. Keep this separate from the month-end balance.
  const available = new Map();
  if (ctx.owner && !mandate && issued.length) {
    const filter = { ...query, mandate: { $in: [...byMandate.keys()] } };
    const [payments, linked] = await Promise.all([
      journal.find({ ...filter, kind: { $in: ['collect', 'reverse'] } }, { projection: { mandate: 1, kind: 1, amount: 1, original: 1 } }),
      bills.find(filter, { projection: { matches: 1 } })
    ]);
    const used = new Set(linked.flatMap(b => b.matches.map(m => m.collection)));
    for (const p of payments) if (p.original) used.add(p.original);
    for (const bill of issued) available.set(bill.mandate, []);
    const remaining = new Map(issued.filter(b => matchableStates.includes(states.get(String(b.invoice))?.state)).map(b => [b.mandate, unmatched(b)]));
    for (const p of payments) {
      if (p.kind === 'collect' && !used.has(String(p._id)) && p.amount <= remaining.get(p.mandate)) available.get(p.mandate).push(p._id);
    }
  }
  return mandates.map(m => {
    const bill = byMandate.get(String(m._id));
    const summary = feeSummary(history(m), month);
    const closed = !!m.closed && m.closed >= month;
    const eligible = closed && summary.net > 0 && m.vatRate > 0 && Math.round(summary.net * m.vatRate / 10000) === summary.vat;
    return { mandate: m._id, entity: m.condo, month, closed, vatRate: m.vatRate, ...summary,
      billable: !!eligible && !bill, ...(bill && { available: available.get(bill.mandate), invoice: { ...(states.get(String(bill.invoice)) || { _id: bill.invoice, state: 'missing' }), matches: bill.matches } }) };
  });
}

export async function issueAgencyFee(ctx, body, { month, mandate }) {
  ensure(ctx.owner && ctx.write && /^[a-f0-9]{24}$/.test(mandate));
  return runAlone('agencyfee:' + mandate, async () => {
    const [summary] = await monthlyFees(ctx, null, { month, mandate });
    ensure(summary?.billable && body?.fees === summary.fees, 'Vérifiez la clôture, la TVA et les honoraires déjà facturés.');
    const { number, name, siren, address, duedate, individual = false } = body;
    ensure(typeof individual === 'boolean' && !(individual && siren));
    const record = await records.findOne({ _id: id(mandate), hoa: ctx.hoa._id });
    const invoice = { number, name, siren, address, duedate, label: 'Honoraires de gestion · ' + record.label + ' · ' + month,
      from: month + '-01', to: monthEnd(month), amount: summary.net / 100, rate: summary.vatRate / 100 };
    const result = await ctx.container.get('einvoice').sendFee(ctx.hoa, invoice, row => {
      ensure(Math.round(row.total * 100) === summary.fees && Math.round(row.vat * 100) === summary.vat);
      return bills.insert({ hoa: ctx.hoa._id, condo: record.condo, mandate, month, invoice: row._id,
        fees: summary.fees, matches: [], actor: ctx.actor, created: new Date() });
    }, individual);
    return { number: result.number, state: result.state, test: result.test, invoice: result._id };
  });
}

async function matchFee(hoa, history, { invoice, mandate, collection, action }, meta) {
  const bill = await bills.findOne({ hoa, mandate, invoice: id(invoice) });
  const entry = history.find(e => String(e._id) === collection && e.kind === 'collect');
  ensure(bill && entry);
  const match = { collection, amount: entry.amount };
  if (action === 'link') {
    ensure(!history.some(e => e.original === collection) && !await bills.findOne({ hoa, mandate, 'matches.collection': collection }));
    ensure(entry.amount <= unmatched(bill));
    ensure(await db.get('einvoices').findOne({ _id: bill.invoice, condo: hoa, state: { $in: matchableStates } }));
  } else ensure(bill.matches.some(m => m.collection === collection));
  const matches = action === 'link' ? [...bill.matches, match] : bill.matches.filter(m => m.collection !== collection);
  await bills.update({ _id: bill._id }, { $set: { matches }, $push: { history: { ...meta, action, collection } } });
}

export async function monthlyRentals(ctx, body, { entity, month }) {
  const query = scope(ctx);
  ensure(query.condo.$in.some(c => String(c) === entity) && (await configuration(ctx)).activities.includes('management'));
  checkMonth(month);
  const condo = id(entity);
  const mandates = await records.find({ hoa: query.hoa, condo, kind: 'mandate', date: { $lte: monthEnd(month) }, end: { $gte: month + '-01' } });
  const byProperty = Map.groupBy(mandates, m => m.property);
  const rental = ctx.container.get('rental');
  const batches = await rental.mapAccounts(condo, { property: { $in: [...byProperty.keys()].map(k => id(k)) } }, (lease, account) =>
    account.calls.filter(c => c.period === month && c.type === 'rent').flatMap(c => {
      const date = c.duedate.toISOString().slice(0, 10);
      const mandate = byProperty.get(String(lease.property)).find(m => m.date <= date && m.end >= date);
      return mandate ? [{ mandate: mandate._id, lease: lease._id, call: c._id, date, remaining: c.remaining, late: c.late,
        receipt: !!c.receipt, ready: !c.receipt && rental.canReceipt(c), notices: !!lease.emails?.notices, receipts: !!lease.emails?.receipts }] : [];
    }));
  return batches.flat();
}

function configureOption(activity, field, input) {
  return async (ctx, body) => {
    ensure(ctx.owner && ctx.write && body?.[input] !== undefined);
    return db.transaction(async () => {
      const current = await configuration(ctx);
      ensure(current.activities.includes(activity));
      const value = validate(settings, { ...current, [field]: body[input] })[field];
      await configs.update({ _id: ctx.hoa._id }, { $set: { ['settings.' + field]: value }, $inc: { version: 1 } });
      return { [input]: value };
    });
  };
}

export async function configureNotices(ctx, body) {
  ensure(ctx.owner && ctx.write && Array.isArray(body?.notices));
  return db.transaction(async () => {
    const current = await configuration(ctx);
    const settingsData = validate(settings, { ...current, notices: body.notices, ...(body.templates && { templates: body.templates }), ...(body.greeting && { greeting: body.greeting }) });
    await storeSettings(ctx.hoa._id, settingsData, current.notices);
    return { notices: settingsData.notices };
  });
}

async function storeSettings(hoa, data, notices = []) {
  const starts = (data.notices || []).filter(k => !notices.includes(k)).map(k => ['noticeStart.' + k, new Date()]);
  await configs.update({ _id: hoa }, { $set: { settings: data, ...Object.fromEntries(starts) } });
}

export const configureRoutines = configureOption('management', 'automation', 'enabled');
export const configureVisits = configureOption('letting', 'visits', 'visits');

export async function automateMonth(ctx, body, { month }) {
  ensure(ctx.owner && ctx.write);
  checkMonth(month);
  const { activities, automation = [] } = await configuration(ctx);
  ensure(activities.includes('management'));
  const counts = { receipts: 0, reports: 0, renewals: 0, arrears: 0 };
  if (!automation.length) return counts;
  const mandates = await records.find({ ...scope(ctx), kind: 'mandate', date: { $lte: monthEnd(month) }, end: { $gte: month + '-01' } });
  const put = async (m, type, key, values) => {
    const filter = { hoa: ctx.hoa._id, automationKey: type + ':' + key };
    const result = await records.insertIfMissing(filter, { ...filter, condo: m.condo,
      at: new Date(), actor: ctx.actor, ...(type !== 'reports' && { kind: 'task', person: String(ctx.actor), stage: 'open', date: today() }), ...values });
    counts[type] += result.inserted;
  };
  const horizon = new Date(getToday().getTime() + 60 * 86400000).toISOString().slice(0, 10);
  for (const m of mandates) {
    if (automation.includes('renewals') && m.end >= today() && m.end <= horizon) {
      await put(m, 'renewals', m._id + ':' + m.end, { label: 'Échéance du mandat ' + m.label, date: m.end });
    }
    if (automation.includes('reports') && m.closed >= month && await records.findOne({
      _id: id(m.contact), kind: 'contact', hoa: m.hoa, condo: m.condo, reader: { $exists: true }
    })) {
      await put(m, 'reports', m._id + ':' + month, { kind: 'message', contact: m.contact, report: String(m._id), month,
        label: 'Compte rendu · ' + m.label + ' · ' + month, note: 'Votre compte rendu mensuel est disponible sur le portail.' });
    }
  }
  if (!automation.includes('receipts') && !automation.includes('arrears')) return counts;
  const byId = new Map(mandates.map(m => [String(m._id), m]));
  const entities = new Set(mandates.map(m => String(m.condo)));
  for (const condo of ctx.entities.filter(e => entities.has(String(e._id)))) {
    const rows = await monthlyRentals(ctx, null, { entity: String(condo._id), month });
    for (const row of rows) {
      const m = byId.get(String(row.mandate));
      if (!m) continue;
      if (automation.includes('arrears') && row.late && row.remaining > 0) {
        await put(m, 'arrears', row.call, { label: 'Vérifier le retard de loyer · ' + m.label + ' · ' + month });
      }
      // The lease's email workflow must generate its own receipt to keep its delivery state.
      if (automation.includes('receipts') && row.ready && !row.receipts && await ctx.container.get('rental').generateReceipt(condo, row.call)) counts.receipts++;
    }
  }
  return counts;
}

export async function unmatchedRents(ctx, body, { key }) {
  ensure(ctx.owner && (await configuration(ctx)).activities.includes('management'));
  const mandate = await linked(scope(ctx), key, 'mandate');
  const rents = await operations.getAll(mandate.condo, eligibleRent(mandate), { date: 1, _id: 1 });
  return rents.map(({ _id, lease, date, amount }) => ({
    operation: _id, lease, date: date.toISOString().slice(0, 10), amount: Math.round(amount * 100)
  }));
}

async function syncRent(ctx, mandate, entry, receipt, sequence) {
  const { condo } = mandate;
  const source = rentSource(entry.mandate, sequence);
  entry.lease = receipt.lease;
  if (receipt.matched) {
    // The rent existed before this receipt. Reversing the match must not refund the tenant.
    const filter = { condo, _id: id(receipt.operation), source: rentSource(entry.mandate, receipt.sequence) };
    ensure((await operations.collection.update(filter, { $unset: { source: '' } })).matched);
    return;
  }
  const lease = await leases.getById(condo, id(receipt.lease));
  ensure(lease && String(lease.property) === mandate.property && lease.startdate.toISOString().slice(0, 10) <= receipt.date,
    'Bail incompatible avec le bien ou la date de paiement.');
  const amount = receipt.amount / 100;
  if (entry.operation) {
    const filter = { ...eligibleRent(mandate), lease: lease._id, amount };
    filter.date.$eq = new Date(entry.date);
    ensure((await operations.set(condo, id(entry.operation), { source }, filter)).matched, 'Paiement modifié ou déjà rapproché.');
    entry.matched = true;
    return;
  }
  const operation = await ctx.container.get('scioperation').create(condo, {
    category: entry.kind === 'reverse' ? 'rent_refund' : 'rent', payer: 'tenant', lease: receipt.lease,
    date: entry.date, label: entry.label, amount
  }, undefined, source);
  entry.operation = String(operation._id);
}

async function checkTerm({ hoa, condo }, { date, end, property, _id }) {
  ensure(end >= date);
  const overlap = await records.findOne({ hoa, condo, kind: 'mandate', property, ...(_id && { _id: { $ne: _id } }),
    date: { $lte: end }, end: { $gte: date } });
  ensure(!overlap, 'Mandats superposés.');
}

async function save(ctx, query, activities, kind, data, books) {
  const meta = { actor: ctx.actor, at: new Date() };
  const hoa = query.hoa;
  if (kind === 'prospect' || ctx.agent) ensure(commercialActivity(activities));
  if (ctx.agent && kind !== 'stage') {
    ensure(!data.person || data.person === query.person);
    data.person = query.person;
  }
  if (kind === 'openSlot' || kind === 'revokeSlots') {
    ensure(ctx.owner && activities.includes('letting'));
    const listing = await linked(query, data.listing, 'listing');
    if (kind === 'revokeSlots') return revokeSlots(listing);
    ensure(listing.stage === 'open' && futureSlot(data) && canAssign(ctx, data.person, listing.condo, 'viewing'));
    await checkViewing(query, data);
    if (!listing.bookingToken) await records.update({ _id: listing._id }, { $set: { bookingToken: randomBytes(24).toString('hex') } });
    await records.insert({ ...data, ...meta, kind: 'viewing', hoa, condo: listing.condo, label: listing.label, stage: 'available' });
    return;
  }
  if (kind === 'saleTerms') {
    ensure(activities.includes('sales'));
    const sale = await linked(query, data.record, 'sale');
    ensure(ctx.owner && !sale.advert && !sale.accepted && !sale.archived);
    const changes = sales.revise(sale, data, meta, ensure);
    changes.$unset = { tariff: '' };
    changes.$inc.version = 1;
    await records.update({ _id: sale._id }, changes);
    await db.get('agencysitecards').remove({ hoa, record: data.record });
    return;
  }
  if (kind === 'stage') {
    const row = await records.findOne({ ...query, _id: id(data.record) });
    ensure(row && stages[row.kind]?.includes(data.stage) && row.stage === data.previous);
    ensure(!activity[row.kind] || activities.includes(activity[row.kind]));
    ensure(row.stage !== data.stage);
    if (row.kind === 'sale') {
      ensure(ctx.owner && !row.archived && !['deed', 'lost'].includes(row.stage) &&
        (data.stage === 'lost' || (!row.contract && ['valuation', 'marketed', 'offer'].includes(data.stage))));
      if (row.advert) {
        await records.update({ _id: row._id }, { $unset: { advert: '' } });
        await db.get('resopublic').remove({ hoa, listing: data.record });
      }
    }
    if (ctx.agent) ensure(['task', 'viewing', 'prospect'].includes(row.kind));
    if (row.kind === 'listing' && data.stage === 'closed') ensure(!isPublished(row), 'Retirez d’abord les publications actives.');
    if (row.kind === 'listing' && data.stage === 'closed') {
      await retireListing(row, true);
      await db.get('agencysitecards').remove({ hoa, record: data.record });
      await records.updateAll({ hoa, kind: 'candidate', listing: String(row._id), 'application.reader': { $exists: true } },
        { $unset: { 'application.reader': '', 'application.sharedAt': '' } });
      await revokeSlots(row);
      await records.update({ _id: row._id }, { $unset: { applyToken: '', intake: '' } });
    }
    if (row.stage === 'available') ensure(data.stage === 'cancelled');
    if (row.kind === 'viewing' && ['scheduled', 'confirmed'].includes(data.stage)) {
      ensure((await linked(query, row.listing, 'listing')).stage === 'open');
      await checkViewing(query, row);
    }
    if (row.kind === 'candidate' && data.stage === 'declined') {
      await records.update({ _id: row._id }, { $unset: { 'application.reader': '', 'application.sharedAt': '' } });
    }
    await transition(row, data.stage, meta);
    return;
  }
  if (data.mandate) {
    ensure(ctx.owner && activities.includes('management'));
    const mandate = await linked(query, data.mandate, 'mandate');
    const history = await entries(hoa, data.mandate);
    if (kind === 'matchFee') return matchFee(hoa, history, data, meta);
    if (kind === 'reverse') ensure(!await bills.findOne({ hoa, mandate: data.mandate, 'matches.collection': data.original }),
      'Détachez d’abord ce prélèvement de la facture.');
    if (kind === 'term') {
      ensure(data.previous === mandate.end && data.end !== mandate.end, 'Échéance modifiée, actualisez le mandat.');
      ensure(!mandate.closed || [data.end, mandate.end].every(d => d.slice(0, 7) > mandate.closed), 'Période clôturée.');
      ensure(!history.some(e => ['receipt', 'opening', 'serviceFee'].includes(e.kind) && e.date > data.end), 'Des mouvements sont postérieurs à cette date.');
      await checkTerm(mandate, { ...mandate, end: data.end });
      await records.update({ _id: mandate._id }, { $set: { end: data.end }, $push: { amendments: { ...data, ...meta } } });
      return;
    }
    if (kind === 'close') {
      const { month, sequence, bank } = data;
      ensure(month >= mandate.date.slice(0, 7) && month < today().slice(0, 7) && (!mandate.closed || month > mandate.closed),
        'Choisissez un mois terminé et non clôturé.');
      const period = history.filter(e => e.date.slice(0, 7) <= month);
      const balance = totals(period);
      await checkBankClose(hoa, period, month);
      ensure(period.length === sequence && balance.bank === bank, 'Le journal a changé. Vérifiez le solde.');
      await records.update({ _id: mandate._id }, { $set: { closed: month }, $push: { closures: { month, sequence, balance, ...meta } } });
      return;
    }
    const entry = posting(kind, data, mandate, history, today());
    if (kind === 'serviceFee') {
      ensure(!history.some(e => e.serviceRef && key(e.serviceRef) === key(entry.serviceRef)), 'Référence de prestation déjà utilisée.');
    }
    ensure(!mandate.closed || entry.date.slice(0, 7) > mandate.closed, 'Cette période est clôturée.');
    if (['receipt', 'expense', 'settle', 'collect'].includes(kind)) {
      entry.reference = key(data.label);
      ensure(!await journal.findOne({ hoa, reference: entry.reference }), 'Référence bancaire déjà utilisée.');
    }
    const sequence = history.length + 1;
    const receipt = kind === 'reverse' ? history.find(e => String(e._id) === data.original) : entry;
    if (receipt.lease) {
      ensure(books?.equals(mandate.condo), 'Traitez les encaissements liés par dossier.');
      await syncRent(ctx, mandate, entry, receipt, sequence);
    }
    await journal.insert({ ...entry, ...meta, hoa, condo: mandate.condo, sequence });
    return;
  }
  ensure(!activity[kind] || activities.includes(activity[kind]));
  if (data.listing) {
    const listing = await linked(query, data.listing, 'listing');
    ensure(listing.stage === 'open');
    if (kind === 'candidate') ensure(!await records.findOne({ hoa, kind, listing: data.listing, contact: data.contact }));
    if (kind === 'viewing') {
      ensure(data.condo === String(listing.condo));
      await checkViewing(query, data);
    }
    data.condo = listing.condo;
  }
  data.condo = id(data.condo);
  ensure(query.condo.$in.some(c => c.equals(data.condo)));
  const local = { hoa, condo: data.condo };
  const contact = data.contact && await linked({ ...query, ...local }, data.contact, 'contact');
  if (kind === 'tenant') {
    ensure(ctx.owner);
    const lease = await leases.getById(id(data.condo), id(data.lease));
    ensure(lease?.tenants.some(t => t.email && key(t.email) === contact.email));
    ensure(!await records.findOne({ ...local, kind, contact: data.contact, lease: data.lease }));
  }
  if (data.person) ensure(canAssign(ctx, data.person, data.condo, kind));
  if (data.property) {
    ensure(await db.get('sciproperties').findOne({ _id: id(data.property), condo: id(data.condo) }));
    const filter = { ...local, kind, property: data.property };
    if (kind === 'mandate') {
      ensure(ctx.owner);
      await checkTerm(local, data);
      ensure(!await records.findOne({ hoa, kind, number: key(data.label) }), 'Numéro déjà utilisé.');
      data.number = key(data.label);
    } else if (kind === 'listing') ensure(!await records.findOne({ ...filter, stage: 'open' }));
  }
  if (kind === 'contact') {
    data.email = key(data.email);
    ensure(!await records.findOne({ ...local, kind, email: data.email }), 'Contact déjà enregistré dans ce dossier.');
  }
  if (stages[kind]) data.stage = stages[kind][0];
  await records.insert({ hoa, ...data, ...meta, kind });
}

async function transition(row, stage, meta) {
  const result = await records.update({ _id: row._id, stage: row.stage }, { $set: { stage, ...meta },
    $inc: { version: 1 }, $push: { transitions: { from: row.stage, to: stage, ...meta } } });
  ensure(result.matched);
}

const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: config.timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
export function futureSlot(slot, hours = 0) {
  const cutoff = new Date(Date.now() + hours * 3600000);
  return slot.date + 'T' + slot.time > getToday(cutoff).toISOString().slice(0, 10) + 'T' + clock.format(cutoff);
}

async function revokeSlots(listing) {
  await records.update({ _id: listing._id }, { $unset: { bookingToken: '' } });
  await records.updateAll({ hoa: listing.hoa, kind: 'viewing', listing: String(listing._id), stage: 'available' }, { $set: { stage: 'cancelled', at: new Date() } });
}

export async function publicVisit(container, user, token, body, sendCode) {
  ensure(/^[a-f0-9]{48}$/.test(token));
  const listing = await records.findOne({ bookingToken: token, kind: 'listing', stage: 'open' });
  ensure(listing);
  const { hoa, condo } = listing;
  ensure(await db.get('hoas').findOne({ _id: hoa, profile: 'professional' }) && await subscribed(hoa, true));
  ensure(await db.get('condominiums').findOne({ _id: condo, hoa, archived: { $exists: false } }));
  const { brand, activities, visits = {} } = await configuration({ hoa: { _id: hoa } });
  ensure(activities.includes('letting'));
  const query = { hoa, condo, kind: 'viewing', listing: String(listing._id), stage: 'available' };
  const users = container.get('user');
  const account = user && await users.getById(user._id);
  const profile = account?.state === 'active' ? account.contact : null;
  if (body === undefined) {
    const slots = await records.find({ ...query, date: { $gte: today() } }, { sort: { date: 1, time: 1 }, projection: { date: 1, time: 1, duration: 1 } });
    return { brand, title: listing.label, timeZone: config.timeZone, visits,
      profile: profile && { firstname: profile.firstname, name: profile.lastname, email: profile.email, ...(visits.phone && { phone: profile.mobile }) },
      slots: slots.filter(slot => futureSlot(slot, visits.leadHours)) };
  }
  const data = validate(sendCode ? codeRequest : booking(visits), body);
  const visitor = key(data.email);
  const target = { ...query, _id: id(data.slot) };
  const binding = { listing: query.listing, slot: data.slot, email: visitor };
  if (sendCode) {
    const slot = await records.findOne(target);
    ensure(slot && futureSlot(slot, visits.leadHours));
    const { _id } = await codes.insert({ ...binding, expires: new Date(Date.now() + 900000) });
    const code = await createCode(codes, { _id }, 'code');
    ensure(code && await container.get('externalcontact').sendVisitCode(visitor, code, data.language || 'fr'));
    return { challenge: _id };
  }
  const proof = data.challenge && { ...binding, _id: id(data.challenge) };
  // Count failed attempts outside the transaction. Only consume a code on successful booking.
  if (body.challenge) ensure(proof && await checkCode(codes, proof, 'code', data.code));
  const signedIn = profile?.email && key(profile.email) === visitor;
  ensure(!visits.verify || proof || signedIn);
  const owner = signedIn ? account : proof && await users.getByEmail(visitor);
  const note = [...(data.answers || []).map((answer, i) => visits.questions[i] + ' — ' + answer), data.message].filter(Boolean).join('\n');
  return db.transaction(async () => {
    await configs.update({ _id: hoa }, { $inc: { version: 1 } });
    const current = await configuration({ hoa: { _id: hoa } });
    ensure(current.activities.includes('letting') && JSON.stringify(current.visits || {}) === JSON.stringify(visits));
    ensure(await records.findOne({ _id: listing._id, bookingToken: token, stage: 'open' }));
    const visit = await records.findOne(target);
    ensure(visit && futureSlot(visit, visits.leadHours));
    ensure(!await records.findOne({ hoa, listing: query.listing, email: visitor, kind: 'viewing',
      date: { $gte: today() }, stage: { $in: ['scheduled', 'confirmed'] } }));
    if (proof) ensure((await codes.remove(proof)).deleted === 1);
    const result = await records.update(target, { $set: {
      label: [data.firstname, data.name].filter(Boolean).join(' '), email: visitor,
      ...(data.firstname && { firstname: data.firstname, lastname: data.name }), ...(data.phone && { phone: data.phone }),
      ...(note && { note }), ...(owner && { bookedBy: String(owner._id) }), emailVerified: !!(proof || signedIn),
      stage: visits.automatic ? 'confirmed' : 'scheduled', at: new Date(), publicBooking: true
    } });
    ensure(result.matched);
    return { booked: true, date: visit.date, time: visit.time };
  });
}

function minutes(time) {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

async function checkViewing(query, row) {
  if (!row._id) row.duration = (await configuration({ hoa: { _id: query.hoa } })).visits?.duration || 30;
  const start = minutes(row.time);
  const end = start + (row.duration || 30);
  ensure(end <= 1440);
  const others = await records.find({ hoa: query.hoa, kind: 'viewing', person: row.person, date: row.date,
    stage: { $in: ['available', 'scheduled', 'confirmed'] }, ...(row._id && { _id: { $ne: row._id } }) });
  ensure(!others.some(other => minutes(other.time) < end && minutes(other.time) + (other.duration || 30) > start), 'Créneau déjà réservé.');
}

export async function commercialAction(ctx, body) {
  const query = scope(ctx, true);
  return db.transaction(async () => {
    await configs.update({ _id: query.hoa }, { $inc: { version: 1 } });
    const { activities } = await configuration(ctx);
    ensure(commercialActivity(activities));
    if (body?.action === 'publish') ensure(ctx.owner && await salesProvider(ctx));
    return trade(ctx, query, activities, body);
  });
}

export async function tradeReport(ctx, body, { key, index }) {
  ensure(commercialActivity((await configuration(ctx)).activities));
  return visitReport(ctx, scope(ctx, true), key, index);
}

const keyLog = db.get('agencykeys');
keyLog.createIndex({ hoa: 1, condo: 1, property: 1, tag: 1 }, { unique: true });

export async function keyRegister(ctx, body, { key }) {
  ensure(/^[a-f0-9]{24}$/.test(key));
  const row = await records.findOne({ ...scope(ctx), _id: id(key), kind: { $in: ['listing', 'sale', 'mandate'] } });
  ensure(row?.property);
  const target = { hoa: row.hoa, condo: row.condo, property: row.property };
  if (body) {
    ensure(ctx.write);
    const data = validate(Joi.object({
      tag: Joi.string().trim().uppercase().max(40).required(),
      action: Joi.string().valid('receive', 'lend', 'recover', 'return').required(),
      holder: Joi.string().trim().max(120).required(),
      version: Joi.number().integer().min(0).required()
    }), body);
    await db.transaction(async () => {
      const match = { ...target, tag: data.tag };
      const current = await keyLog.findOne(match);
      ensure((current?.version || 0) === data.version);
      const transitions = { outside: { receive: 'office' }, office: { lend: 'loan', return: 'outside' }, loan: { recover: 'office' } };
      const state = transitions[current?.state || 'outside'][data.action];
      ensure(state);
      const event = { action: data.action, holder: data.holder, actor: ctx.actor, at: new Date() };
      await keyLog.update(match, { $inc: { version: 1 }, $set: { state }, $push: { events: event } }, { upsert: true });
    });
  }
  return keyLog.find(target, { sort: { tag: 1 } });
}

export async function followVisit(ctx, body, { key, index }) {
  const query = scope(ctx);
  ensure(ctx.write && /^[a-f0-9]{24}$/.test(key) && /^(0|[1-9][0-9]{0,5})$/.test(index));
  const row = await linked(query, key, 'prospect');
  const event = row.events?.[Number(index)];
  ensure(event?.action === 'visit');
  const field = 'events.' + index;
  if (body?.action === 'signature') {
    if (event.document) return { document: event.document };
    const { content } = await tradeReport(ctx, null, { key, index });
    const service = ctx.container.get('document');
    const document = await service.writeFile(row.condo, content, 'pdf');
    try {
      await service.create(row.condo, document, { filetype: 'pdf', name: 'Bon de visite · ' + event.date + ' · ' + event.label.slice(0, 100),
        category: 'contracts', forusers: [] }, async () => {
        ensure((await records.update({ _id: row._id, [field + '.document']: { $exists: false } },
          { $set: { [field + '.document']: document } })).matched);
      });
      return { document };
    } catch (error) {
      if (!await db.get('documents').findOne({ _id: document })) await service.removeFile(row.condo, document, 'pdf');
      throw error;
    }
  }
  ensure(body?.action === 'report');
  return db.transaction(async () => {
    const target = await records.findOne({ ...query, condo: row.condo, _id: id(event.target), kind: { $in: ['listing', 'sale'] } });
    ensure(target);
    const mandate = target.kind === 'listing' && await records.findOne({ hoa: row.hoa, condo: row.condo, kind: 'mandate',
      property: target.property, date: { $lte: event.date }, end: { $gte: event.date } });
    const contact = target.kind === 'sale' ? target.contact : mandate?.contact;
    ensure(contact && contact === body.contact);
    const owner = await linked({ ...query, condo: row.condo }, contact, 'contact');
    ensure(owner.reader);
    const sent = { at: new Date(), actor: ctx.actor, contact };
    ensure((await records.update({ _id: row._id, [field + '.sentReport']: { $exists: false } },
      { $set: { [field + '.sentReport']: sent } })).matched);
    await changeAgency(ctx, [{ kind: 'message', data: { condo: String(row.condo), contact, note: body.text,
      label: ('Compte rendu de visite · ' + event.date + ' · ' + event.label).slice(0, 160) } }]);
    return { sent: true };
  });
}

export async function splitBill(ctx, body, { key }) {
  ensure(ctx.write && (await configuration(ctx)).activities.includes('sales'));
  return issueSplit(ctx, scope(ctx, true), key, body);
}

export async function changeAgency(ctx, body) {
  const query = scope(ctx, true);
  ensure(ctx.write && Array.isArray(body) && body.length && body.length <= 500);
  // Acquire the books lock before opening the shared transaction, as for direct rent payments.
  const actions = body.map(action => {
    const kind = action?.kind;
    ensure(typeof kind === 'string' && (kind === 'settings' || Object.hasOwn(schemas, kind)));
    if (ctx.agent) ensure(['task', 'contact', 'prospect', 'viewing', 'stage'].includes(kind));
    return { kind, data: validate(kind === 'settings' ? settings : schemas[kind], action.data) };
  });
  const payment = actions.find(({ kind, data }) => kind === 'reverse' || (kind === 'receipt' && data.lease));
  if (payment) ensure(ctx.owner);
  const books = payment && (await linked(query, payment.data.mandate, 'mandate')).condo;
  const commit = async () => {
    // All mutations for the organisation share a write conflict, including concurrent imports.
    await configs.update({ _id: query.hoa }, { $inc: { version: 1 } }, { upsert: true });
    const { activities, notices = [] } = await configuration(ctx);
    for (const { kind, data } of actions) {
      if (kind === 'settings') {
        ensure(ctx.owner && body.length === 1);
        if (activities.includes('letting') && !data.activities.includes('letting')) {
          ensure(!await records.findOne({ hoa: query.hoa, bookingToken: { $exists: true } }), 'Révoquez les liens de visite avant de désactiver la mise en location.');
          await checkWithdrawn(ctx);
          await feeds.remove({ hoa: query.hoa, provider: /rent$/ });
        }
        if (activities.includes('sales') && !data.activities.includes('sales')) {
          ensure(!await records.findOne({ hoa: query.hoa, 'advert.transaction': 'sale' }), 'Retirez les annonces de vente avant de désactiver la transaction.');
          await feeds.remove({ hoa: query.hoa, provider: { $in: ['salesexport', /sale$/] } });
        }
        if (!data.activities.includes('management')) {
          ensure(!await records.findOne({ hoa: query.hoa, kind: 'mandate' }), 'Des mandats existent encore.');
        }
        await storeSettings(query.hoa, data, notices);
      } else await save(ctx, query, activities, kind, { ...data }, books);
    }
    return { count: body.length };
  };
  const apply = () => books ? change(books, commit) : db.transaction(commit);
  return actions.some(a => a.kind === 'settings' || a.kind === 'stage') ? withListings(ctx, apply) : apply();
}

export async function exportTransfers(ctx, body) {
  ensure(ctx.owner && (await configuration(ctx)).activities.includes('management'));
  const query = scope(ctx);
  const data = transferRequest(body);
  const ids = data.lines.map(l => l.reservation);
  return db.transaction(async () => {
    const pending = await journal.find({ ...query, kind: 'reserve', _id: { $in: ids.map(k => id(k)) } });
    ensure(pending.length === ids.length && !await journal.findOne({ ...query, reservation: { $in: ids } }), 'Réservation indisponible.');
    const mandates = await records.find({ ...query, kind: 'mandate', _id: { $in: pending.map(e => id(e.mandate)) } });
    const contacts = await records.find({ ...query, kind: 'contact', _id: { $in: mandates.map(m => id(m.contact)) } });
    const index = list => new Map(list.map(r => [String(r._id), r]));
    const amounts = index(pending), contracts = index(mandates), owners = index(contacts);
    const lines = data.lines.map(line => {
      const entry = amounts.get(line.reservation);
      const mandate = contracts.get(entry.mandate);
      const owner = owners.get(mandate?.contact);
      ensure(owner && owner.condo.equals(entry.condo) && mandate.condo.equals(entry.condo));
      return { ...line, name: owner.label, label: mandate.label, amount: entry.amount };
    });
    return { type: 'application/xml', content: transferFile(ctx.hoa.name, data, lines) };
  });
}

export async function preview(ctx, body, params, file) {
  const query = scope(ctx);
  ensure(ctx.write && query.condo.$in.some(c => String(c) === body.condo) && file?.buffer?.length <= 2000000);
  const [header, ...rows] = await readRows(file.buffer);
  ensure(header && rows.length && rows.length <= 500);
  const fields = header.map(key);
  if (body.kind === 'receipt') {
    ensure(ctx.owner && (await configuration(ctx)).activities.includes('management'));
    const columns = ['mandat', 'date', 'référence', 'montant', 'charges'].map(name => fields.indexOf(name));
    ensure(columns.every(i => i >= 0) && new Set(fields).size === fields.length, 'Colonnes requises : Mandat, Date, Référence, Montant, Charges.');
    const mandates = await records.find({ hoa: query.hoa, condo: id(body.condo), kind: 'mandate' });
    const byNumber = new Map(mandates.map(m => [m.number, m]));
    const leaseColumn = fields.indexOf('bail');
    const operationColumn = fields.indexOf('opération');
    const references = rows.map(row => key(row[columns[2]] || ''));
    const used = await journal.find({ hoa: query.hoa, reference: { $in: references } }, { projection: { reference: 1 } });
    const seen = new Set(used.map(e => e.reference));
    const cents = v => /^\d+([.,]\d{1,2})?$/.test(v) ? Math.round(parseNumber(v) * 100) : null;
    return rows.map((row, i) => {
      const [number, date, label, amount, charges] = columns.map(index => row[index]?.trim() || '');
      const mandate = byNumber.get(key(number));
      const data = { mandate: mandate && String(mandate._id), date, label, amount: cents(amount), charges: cents(charges) };
      if (row[leaseColumn]?.trim()) data.lease = row[leaseColumn].trim();
      if (row[operationColumn]?.trim()) data.operation = row[operationColumn].trim();
      const error = !mandate ? 'Mandat inconnu' : schemas.receipt.validate(data, { convert: false }).error?.message ||
        (seen.has(references[i]) ? 'Doublon' : date < mandate.date || date > mandate.end || date > today() || data.charges > data.amount ? 'Date ou charges invalides' : '');
      if (!error) seen.add(references[i]);
      return { line: i + 2, data, number, error };
    });
  }
  return previewContacts(ctx, body, rows, fields);
}

export async function previewContacts(ctx, body, rows, fields = ['nom', 'email', 'téléphone']) {
  const query = scope(ctx);
  ensure(ctx.write && query.condo.$in.some(c => String(c) === body.condo) && rows.length <= 500);
  const names = ['nom', 'email', 'téléphone'].map(name => fields.indexOf(name));
  ensure(names[0] >= 0 && names[1] >= 0, 'Colonnes requises : Nom, Email, Téléphone (facultatif).');
  const seen = new Set((await records.find({ hoa: query.hoa, condo: id(body.condo), kind: 'contact' })).map(c => c.email));
  return rows.map((row, i) => {
    const [label, email, phone] = names.map(index => row[index]?.trim() || '');
    const data = { condo: body.condo, label, email: key(email), ...(phone && { phone }) };
    const error = schemas.contact.validate(data).error?.message || (seen.has(data.email) ? 'Doublon' : '');
    if (!error) seen.add(data.email);
    return { line: i + 2, data, error };
  });
}

export async function mandateDraft(ctx, body, { key }) {
  const mandate = await linked(scope(ctx), key, 'mandate');
  const local = { hoa: mandate.hoa, condo: mandate.condo };
  const owner = await linked(local, mandate.contact, 'contact');
  const property = await db.get('sciproperties').findOne({ _id: id(mandate.property), condo: mandate.condo });
  ensure(property);
  const content = await officePdf(write => {
    write('Projet de mandat de gestion locative · ' + mandate.label, 17, true);
    write('Document de travail à compléter et vérifier avant signature.');
    write('Mandataire', 13, true);
    write([ctx.hoa.name, ctx.hoa.siren].filter(Boolean).join(' · '));
    write('Mandant', 13, true);
    write(owner.label + ' · ' + owner.email);
    write('Bien et durée', 13, true);
    write(property.label + ' · du ' + mandate.date + ' au ' + mandate.end);
    write('Conditions financières', 13, true);
    write('Honoraires TTC sur les loyers encaissés hors charges : ' + mandate.basisPoints / 100 + ' %');
    if (mandate.vatRate !== undefined) write('Taux de TVA inclus : ' + mandate.vatRate / 100 + ' %');
    write('Réserve de trésorerie : ' + ((mandate.retention || 0) / 100).toFixed(2) + ' EUR');
    write('Clauses de l’agence', 13, true);
    for (const paragraph of (mandate.clauses || 'À compléter').split(/\r?\n/).filter(Boolean)) write(paragraph);
  });
  return { type: 'application/pdf', content };
}

// The file and its source reference are committed together, with manager-only access.
async function archiveFile(container, record, actor, file, signed) {
  ensure(file?.buffer);
  const { content, filetype } = await prepareFile(file.buffer, signed ? ['pdf'] : ['pdf', 'jpg']);
  const digest = createHash('sha256').update(content).digest('hex');
  const service = container.get('document');
  const document = await service.writeFile(record.condo, content, filetype);
  const name = (signed ? 'Mandat signé · ' : 'Justificatif · ') + record.label;
  const item = { document, digest, actor, at: new Date() };
  try {
    await service.create(record.condo, document, { name, filetype, category: signed ? 'contracts' : 'rentals', forusers: [] }, async () => {
      const updated = signed
        ? await records.update({ _id: record._id, 'signed.digest': { $ne: digest } }, { $push: { signed: item } })
        : await records.update({ _id: record._id, requestFile: true, upload: { $exists: false } }, { $set: { upload: item } });
      ensure(updated.matched, 'Ce fichier est déjà enregistré ou la demande est terminée.');
    });
    return { saved: true };
  } catch (error) {
    if (!await db.get('documents').findOne({ _id: document })) await service.removeFile(record.condo, document, filetype);
    throw error;
  }
}

export async function signedMandate(ctx, body, { key }, file) {
  ensure(ctx.owner && ctx.write && (await configuration(ctx)).activities.includes('management'));
  return archiveFile(ctx.container, await linked(scope(ctx), key, 'mandate'), ctx.actor, file, true);
}

export async function statement(ctx, body, { key, month }) {
  const query = scope(ctx);
  const ids = key.split(',');
  ensure(ids.length <= (ctx.reader ? 1 : 100) && ids.every(v => /^[a-f0-9]{24}$/.test(v)));
  if (month) checkMonth(month);
  const mandates = await records.find({ ...query, kind: 'mandate', _id: { $in: ids.map(k => id(k)) } });
  ensure(mandates.length === ids.length && (!ctx.reader || mandates[0].contact === ctx.reader));
  const contacts = await records.find({ ...query, kind: 'contact', _id: { $in: mandates.map(m => id(m.contact)) } });
  const history = await journal.find({ hoa: query.hoa, mandate: { $in: ids }, ...(month && { date: { $lte: monthEnd(month) } }) }, { sort: { sequence: 1 } });
  const movements = Map.groupBy(history, e => e.mandate);
  const { brand } = await configuration(ctx);
  const content = await officePdf((write, pdf, nextPage) => {
    for (const m of mandates) {
      const contact = contacts.find(c => String(c._id) === m.contact && c.condo.equals(m.condo));
      ensure(contact);
      nextPage();
      write(brand, 16, true);
      writeStatement(write, m, contact, movements.get(String(m._id)) || [], month);
    }
  });
  return { type: 'application/pdf', content };
}

function writeStatement(write, m, contact, history, month) {
  const money = n => (n / 100).toFixed(2) + ' EUR';
  const labels = { opening: 'Solde de reprise', receipt: 'Encaissement', expense: 'Dépense', settle: 'Reversement confirmé', reverse: 'Extourne', reserve: 'Réservé', cancel: 'Réservation annulée' };
  const result = totals(history);
  write('Compte rendu de gestion ' + (month || 'au ' + today()), 14, true);
  write(contact.label + ' / Mandat ' + m.label + ' / ' + m.date + ' - ' + m.end);
  const opening = totals(history.filter(e => month && e.date < month));
  if (month) write('Ouverture : disponible ' + money(opening.available) + ' / réservé ' + money(opening.pending));
  for (const e of history) {
    if ((month && !e.date.startsWith(month)) || e.lines.costs !== undefined || e.lines.collected !== undefined) continue;
    if (e.kind === 'serviceFee') write(e.date + '   Prestation · ' + e.label);
    else write(e.date + '   ' + labels[e.kind] + '   ' + money(e.lines.bank ?? e.lines.principal));
    if (e.charges) write('Dont charges : ' + money(e.charges));
    if (e.lines.fees) write('Honoraires TTC : ' + money(-e.lines.fees));
    if (e.feeNet !== undefined) write('Honoraires HT : ' + money(e.feeNet) + ' / TVA : ' + money(e.feeVat));
  }
  write('Honoraires TTC de la période : ' + money(result.fees - opening.fees));
  write('En attente de reversement : ' + money(result.pending));
  write('Disponible : ' + money(result.available), 14, true);
  if (m.retention) write('Après réserve de trésorerie : ' + money(transferable(m, result.available, month && month < today().slice(0, 7) ? monthEnd(month) : today())));
}

const digest = value => createHash('sha256').update(value).digest('hex');
export async function invite(ctx, body) {
  ensure(ctx.owner && typeof body?.contact === 'string' && /^[a-f0-9]{24}$/.test(body.contact));
  const row = await linked(scope(ctx), body.contact, 'contact');
  const token = randomBytes(24).toString('hex');
  const access = body.revoke === true ? {} : { secret: digest(token), expires: new Date(Date.now() + 86400000) };
  await records.update({ _id: row._id }, { $set: { ...access, actor: ctx.actor, at: new Date() },
    $unset: access.secret ? { reader: '' } : { reader: '', secret: '', expires: '' } });
  return access.secret ? { token } : { revoked: true };
}

// A portal user never inherits a manager's scope, even when also employed by the agency.
export async function portal(container, user, body, report, month, file) {
  const reader = String(user._id);
  if (!file && body?.token) {
    ensure(typeof body.token === 'string' && /^[a-f0-9]{48}$/.test(body.token));
    const result = await records.update({ kind: 'contact', secret: digest(body.token), expires: { $gt: new Date() } },
      { $set: { reader }, $unset: { secret: '', expires: '' } });
    ensure(result.matched);
    return { linked: true };
  }
  const cards = [];
  if (!report && !file && (!body || body.cancelBooking)) {
    const personal = await records.find({ bookedBy: reader, kind: 'viewing', date: { $gte: today() },
      stage: { $in: ['scheduled', 'confirmed'] } }, { sort: { date: 1, time: 1 } });
    for (const visit of personal) {
      if (!futureSlot(visit)) continue;
      const { hoa, condo, _id, kind, date, time, stage, duration } = visit;
      if (!await db.get('hoas').findOne({ _id: hoa, profile: 'professional' }) ||
          !await db.get('condominiums').findOne({ _id: condo, hoa, archived: { $exists: false } })) continue;
      const { brand, color, email, activities } = await configuration({ hoa: { _id: hoa } });
      if (!activities.includes('letting')) continue;
      if (body?.cancelBooking === String(_id)) {
        await transition(visit, 'cancelled', { actor: user._id, at: new Date() });
        return { stage: 'cancelled' };
      }
      const listing = await records.findOne({ _id: id(visit.listing), hoa, condo, kind: 'listing' });
      cards.push({ brand, color, email, personal: true, contact: 'visit-' + _id,
        rows: [{ _id, kind, date, time, duration, stage, label: listing?.label }] });
    }
  }
  for (const contact of await records.find({ reader, kind: 'contact' })) {
    const hoa = await db.get('hoas').findOne({ _id: contact.hoa, profile: 'professional' });
    const entity = hoa && await db.get('condominiums').findOne({ _id: contact.condo, hoa: contact.hoa, archived: { $exists: false } });
    if (!entity) continue;
    const ctx = { hoa, entities: [entity], reader: String(contact._id) };
    const link = { hoa: contact.hoa, condo: contact.condo, contact: ctx.reader };
    const { brand, color, email, activities } = await configuration(ctx);
    if (body?.contact === ctx.reader) {
      if (body.viewing && !file) {
        ensure(activities.includes('letting') && typeof body.viewing === 'string' && /^[a-f0-9]{24}$/.test(body.viewing));
        const visit = await records.findOne({ ...link, kind: 'viewing', _id: id(body.viewing), date: { $gte: today() } });
        ensure(visit && ['scheduled', 'confirmed'].includes(visit.stage));
        ensure(body.stage === 'cancelled' || (body.stage === 'confirmed' && visit.stage === 'scheduled'));
        if (body.stage === 'confirmed') ensure((await linked({ condo: entity._id, hoa: hoa._id }, visit.listing, 'listing')).stage === 'open');
        await transition(visit, body.stage, { actor: user._id, at: new Date() });
        return { stage: body.stage };
      }
      if (file) {
        ensure(typeof body.request === 'string' && /^[a-f0-9]{24}$/.test(body.request));
        const request = await records.findOne({ ...link, _id: id(body.request), kind: 'message', incoming: { $ne: true }, requestFile: true, upload: { $exists: false } });
        ensure(request);
        return archiveFile(container, request, user._id, file, false);
      }
      ensure(body.requestFile === undefined);
      const data = validate(schemas.message, { ...body, condo: String(contact.condo) });
      await records.insert({ ...data, ...link, kind: 'message', incoming: true, at: new Date(), actor: user._id });
      return { sent: true };
    }
    const rows = await records.find({ ...link, kind: { $in: ['mandate', 'message', 'candidate'] } },
      { projection: { kind: 1, label: 1, note: 1, at: 1, incoming: 1, requestFile: 1, 'upload.at': 1, report: 1, month: 1, stage: 1, date: 1, end: 1 }, sort: { at: -1 } });
    if (report && rows.some(r => r.kind === 'mandate' && String(r._id) === report)) return statement(ctx, null, { key: report, month });
    if (activities.includes('letting') && !report) {
      // Internal notes, staff names and calendar metadata never leave the agency.
      const visits = await records.find({ ...link, kind: 'viewing', date: { $gte: today() } },
        { projection: { kind: 1, date: 1, time: 1, stage: 1 }, sort: { date: 1, time: 1 } });
      rows.push(...visits, ...await sharedApplications(link, reader));
    }
    if (activities.includes('management')) {
      const mandates = rows.filter(r => r.kind === 'mandate');
      if (!report && mandates.length) {
        const { balance } = await ledger(scope(ctx), mandates, true);
        for (const m of mandates) {
          const { available, pending } = balance(m);
          Object.assign(m, { available, pending });
        }
      }
      for (const grant of await records.find({ ...link, kind: 'tenant' })) {
        const lease = await leases.getById(entity._id, id(grant.lease));
        if (!lease?.tenants.some(t => t.email && key(t.email) === contact.email)) continue;
        const { calls, remaining, depositpaid } = await container.get('rental').getAccount(lease);
        const paid = calls.filter(c => c.receipt && container.get('rental').canReceipt(c));
        const receipt = paid.find(c => String(c.receipt) === report);
        if (receipt) {
          const documents = container.get('document');
          const doc = await documents.getById(entity._id, receipt.receipt, { manager: true });
          ensure(doc?.filetype === 'pdf' && doc.category === 'rentals');
          return { type: 'application/pdf', content: await documents.readFile(entity._id, doc._id, doc.filetype) };
        }
        rows.push({ _id: grant._id, kind: 'tenant', date: lease.startdate, end: lease.enddate, remaining, depositpaid,
          receipts: paid.map(c => ({ _id: c.receipt, label: c.period })) });
      }
    }
    cards.push({ brand, color, email, contact: ctx.reader, rows });
  }
  ensure(!report && !body);
  return cards;
}
