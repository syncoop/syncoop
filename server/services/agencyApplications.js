import { authorization, authentic, dossierConfig, exchange, snapshot } from '../modules/dossierfacile/index.js';
import { encrypt, decrypt } from './mail/secrets.js';
import { createHash, randomBytes } from 'node:crypto';
import Joi from 'joi';
import db, { id } from '../db/connection.js';
import { getToday } from './scirules.js';
import { subscribed } from './subscriptions.js';
import { ensure, validate } from './agencyRules.js';
import { prepareFile, MIME } from './files.js';
import { rentalListing } from './agencyProviders.js';

const records = db.get('agencyrecords');
const files = db.get('agencyapplications');
files.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
files.createIndex({ candidate: 1, slot: 1 }, { unique: true });
records.createIndex({ applyToken: 1 }, { unique: true, sparse: true });
const day = () => getToday().toISOString().slice(0, 10);
const valid = key => typeof key === 'string' && /^[a-f0-9]{24}$/.test(key);
const states = db.get('agencyauth');
const hash = value => createHash('sha256').update(value).digest('hex');
files.createIndex({ issuer: 1, tenant: 1 }, { sparse: true });
states.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
const checklist = Joi.object({
  documents: Joi.array().items(Joi.string().trim().max(80)).unique().min(1).max(8).required(),
  days: Joi.number().integer().min(1).max(90).required()
});

async function lock(hoa) {
  ensure((await db.get('agencysettings').update({ _id: hoa, 'settings.activities': 'letting' }, { $inc: { version: 1 } })).matched);
}

export async function intake(container, user, token, body, file) {
  ensure(/^[a-f0-9]{48}$/.test(token));
  const listing = await records.findOne({ applyToken: token, stage: 'open', kind: 'listing' });
  ensure(listing && rentalListing(listing));
  const { hoa, condo, intake } = listing;
  const local = { hoa, condo };
  const settings = await db.get('agencysettings').findOne({ _id: hoa, 'settings.activities': 'letting' });
  ensure(settings && await subscribed(hoa, true) && await db.get('hoas').findOne({ _id: hoa, profile: 'professional' }) &&
    await db.get('condominiums').findOne({ _id: condo, hoa, archived: { $exists: false } }));
  const settingsDFC = await dossierConfig(container);
  const dossier = settingsDFC.mode;
  if (body === undefined) {
    const offer = { documents: intake.documents, days: intake.days, dossier, preproduction: dossier === 'connect' && !settingsDFC.production, title: listing.label, brand: settings.settings.brand };
    if (user) {
      const row = await records.findOne({ ...local, kind: 'candidate', listing: String(listing._id), applicant: String(user._id),
        'application.expires': { $gt: new Date() } });
      if (row) {
        const { documents, received, complete } = row.application;
        ensure(JSON.stringify(documents) === JSON.stringify(intake.documents));
        return { ...offer, received, dfc: row.application.dfc, complete: complete || received.includes(-1) };
      }
    }
    return offer;
  }
  const account = await container.get('user').getById(user._id);
  ensure(account?.state === 'active' && account.contact.email);
  const email = account.contact.email.trim().toLowerCase();
  const label = [account.contact.firstname, account.contact.lastname].filter(Boolean).join(' ') || email;
  const slot = /^[0-7]$/.test(body.slot) ? Number(body.slot) : -1;
  let payload;
  if (body.connect || body.state || body.code) {
    ensure(dossier === 'connect' && !file && !body.url);
    const binding = { issuer: settingsDFC.issuer, hoa, listing: listing._id, actor: user._id, invitation: hash(token) };
    if (body.connect === true) {
      const { url, hash: state, verifier } = authorization(settingsDFC);
      await states.insert({ ...binding, state, verifier, expires: new Date(Date.now() + 600000) });
      return { url };
    }
    ensure(typeof body.state === 'string' && /^[a-f0-9]{64}$/.test(body.state) &&
      typeof body.code === 'string' && body.code.length && body.code.length <= 4096);
    const grant = await states.findOne({ ...binding, state: hash(body.state), expires: { $gt: new Date() } });
    ensure(grant && (await states.remove({ _id: grant._id })).deleted === 1);
    const { url, ...details } = await exchange(settingsDFC, body.code, grant.verifier);
    ensure((await dossierConfig(container)).issuer === details.issuer);
    payload = { ...details, access: url && encrypt(url) };
  } else if (body.url) {
    ensure(dossier === 'link' && !file && typeof body.url === 'string' && body.url.length <= 1500);
    const url = new URL(body.url);
    ensure(url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      /(^|\.)dossierfacile\.logement\.gouv\.fr$/.test(url.hostname) && url.pathname.length > 1);
    payload = { url: url.href };
  } else {
    ensure(Number.isInteger(slot) && intake.documents[slot] && file?.buffer.length <= 5000000);
    const { content, filetype } = await prepareFile(file.buffer, ['pdf', 'jpg']);
    payload = { content: content.toString('base64'), filetype };
  }
  return db.transaction(async () => {
    await lock(hoa);
    ensure(await records.findOne({ _id: listing._id, applyToken: token, stage: 'open' }));
    const meta = { at: new Date(), actor: user._id };
    const contact = await inboundContact(local, email, label, meta);
    const filter = { ...local, kind: 'candidate', listing: String(listing._id), contact };
    let row = await records.findOne(filter);
    if (!row) {
      const expires = new Date(Date.now() + intake.days * 86400000);
      await records.insert({ ...filter, ...meta, stage: 'new', date: day(), applicant: String(user._id),
        application: { documents: intake.documents, expires, received: [] } });
      row = await records.findOne(filter);
    }
    const app = row.application;
    ensure(row.applicant === String(user._id) && row.stage === 'new' && app.expires > new Date() && !app.reader &&
      JSON.stringify(app.documents) === JSON.stringify(intake.documents));
    const index = payload.issuer || payload.url ? -1 : slot;
    ensure(!app.received.includes(index) && !app.received.includes(-1) && (index !== -1 || !app.received.length));
    if (payload.issuer) app.dfc = { status: payload.status, available: !!payload.access, updated: new Date(), preproduction: !settingsDFC.production };
    else delete app.dfc;
    await files.insert({ hoa, condo, candidate: row._id, slot: index, expires: app.expires, ...payload });
    app.received.push(index);
    app.complete = app.dfc ? app.dfc.available : app.documents.every((_, i) => app.received.includes(i));
    await records.update({ _id: row._id }, { $set: { application: app } });
    return { complete: app.complete || app.received.includes(-1), received: app.received };
  });
}

export async function inboundContact(local, email, label, meta) {
  const filter = { ...local, kind: 'contact', email };
  await records.insertIfMissing(filter, { ...filter, ...meta, label });
  return String((await records.findOne(filter))._id);
}

async function landlord(row) {
  const local = { hoa: row.hoa, condo: row.condo };
  const listing = await records.findOne({ ...local, _id: id(row.listing), kind: 'listing', stage: 'open' });
  if (!listing || !rentalListing(listing) || row.stage === 'declined') return;
  const mandate = await records.findOne({ ...local, kind: 'mandate', property: listing.property, date: { $lte: day() }, end: { $gte: day() } });
  if (!mandate) return;
  const contact = await records.findOne({ ...local, kind: 'contact', _id: id(mandate.contact) });
  return contact?.reader && { reader: contact.reader, contact: mandate.contact, label: listing.label };
}

export async function applications(ctx, body, { key }) {
  ensure(ctx.owner && ctx.write && valid(key) && body);
  const hoa = ctx.hoa._id;
  return db.transaction(async () => {
    await lock(hoa);
    const row = await records.findOne({ _id: id(key), hoa, condo: { $in: ctx.entities.map(c => c._id) } });
    ensure(row);
    const target = { _id: row._id };
    if (row.kind === 'listing') {
      ensure(row.stage === 'open' && rentalListing(row));
      if (body.disable === true) await records.update(target, { $unset: { intake: '', applyToken: '' } });
      else {
        const intake = validate(checklist, body);
        await records.update(target, { $set: { intake, applyToken: randomBytes(24).toString('hex') } });
      }
    } else {
      ensure(row.kind === 'candidate' && row.application);
      if (body.purge === true) {
        await files.remove({ candidate: row._id });
        await records.update(target, { $unset: { application: '', applicant: '' } });
      } else if (body.share === true) {
        const owner = await landlord(row);
        if (row.application.received.includes(-1)) {
          const doc = await files.findOne({ candidate: row._id, slot: -1, expires: { $gt: new Date() } });
          await dossierAccess(ctx.container, doc);
        }
        ensure(owner && (row.application.complete || row.application.received.includes(-1)) && row.application.expires > new Date());
        await records.update(target, { $set: { 'application.reader': owner.reader, 'application.sharedAt': new Date() } });
      } else {
        ensure(body.share === false);
        await records.update(target, { $unset: { 'application.reader': '', 'application.sharedAt': '' } });
      }
    }
    return { saved: true };
  });
}

export async function sharedApplications(link, reader) {
  const rows = await records.find({ hoa: link.hoa, condo: link.condo, kind: 'candidate', 'application.reader': reader, 'application.expires': { $gt: new Date() } });
  const result = [];
  for (const row of rows) {
    const owner = await landlord(row);
    if (owner?.reader === reader && owner.contact === link.contact) result.push({ _id: row._id, kind: 'candidate', label: owner.label,
      date: row.date, application: { dfc: row.application.dfc, documents: row.application.documents, received: row.application.received } });
  }
  return result;
}

export async function applicationFile(ctx, body, { key, slot }) {
  ensure(valid(key) && /^(?:-1|[0-7])$/.test(slot));
  const row = await records.findOne({ _id: id(key), kind: 'candidate', 'application.expires': { $gt: new Date() } });
  ensure(row && await db.get('agencysettings').findOne({ _id: row.hoa, 'settings.activities': 'letting' }));
  if (ctx.reader) {
    ensure(row.application.reader === ctx.reader && (await landlord(row))?.reader === ctx.reader &&
      await db.get('hoas').findOne({ _id: row.hoa, profile: 'professional' }) &&
      await db.get('condominiums').findOne({ _id: row.condo, hoa: row.hoa, archived: { $exists: false } }));
  } else ensure(ctx.owner && row.hoa.equals(ctx.hoa._id) && ctx.entities.some(e => e._id.equals(row.condo)));
  const doc = await files.findOne({ candidate: row._id, slot: Number(slot), expires: { $gt: new Date() } });
  ensure(doc);
  return doc.slot === -1 ? { url: await dossierAccess(ctx.container, doc) } : { type: MIME[doc.filetype], content: Buffer.from(doc.content, 'base64') };
}

async function dossierAccess(container, doc) {
  const settings = await dossierConfig(container);
  ensure(doc && settings.mode !== 'off');
  if (doc.url) return doc.url;
  ensure(settings.mode === 'connect' && doc.issuer === settings.issuer && doc.status === 'VALIDATED');
  const url = decrypt(doc.access);
  ensure(url);
  return url;
}

export async function dossierWebhook(container, key, body) {
  const settings = await dossierConfig(container);
  if (!authentic(settings, key)) return false;
  const { partnerCallBackType: event, onTenantId: tenant, id: apartment } = body || {};
  const revoked = ['ACCESS_REVOKED', 'DELETED_ACCOUNT', 'MERGED_ACCOUNT'].includes(event);
  const knownTenant = Number.isSafeInteger(tenant) && tenant > 0;
  ensure(knownTenant || (Number.isSafeInteger(apartment) && apartment > 0));
  const query = { issuer: settings.issuer, slot: -1, expires: { $gt: new Date() },
    ...(knownTenant ? { tenant } : { apartment }) };
  ensure(typeof event === 'string' && event.length);
  const disconnect = revoked || event === 'APPLICATION_TYPE_CHANGED';
  const archived = event === 'ARCHIVED_ACCOUNT';
  await db.transaction(async () => {
    for (const doc of await files.find(query)) {
      const target = { _id: doc.candidate, hoa: doc.hoa, condo: doc.condo, kind: 'candidate', 'application.dfc': { $exists: true } };
      const unset = { 'application.sharedAt': '', 'application.reader': '' };
      if (!disconnect && apartment !== doc.apartment && event !== 'ARCHIVED_ACCOUNT') continue;
      if (disconnect) {
        await files.remove({ _id: doc._id });
        await records.update(target, { $unset: unset, $set: { 'application.received': [], 'application.complete': false,
          'application.dfc': { status: 'REVOKED', updated: new Date(), available: false } } });
        continue;
      }
      const { status, url } = archived ? { status: 'ARCHIVED' } : snapshot(settings, body);
      const available = !!url;
      await files.update({ _id: doc._id }, { $set: { status, access: url ? encrypt(url) : null } });
      await records.update(target, { $set: { 'application.complete': available, 'application.dfc': {
        status, available, updated: new Date(), preproduction: !settings.production
      } }, ...(!available && { $unset: unset }) });
    }
  });
  return true;
}
