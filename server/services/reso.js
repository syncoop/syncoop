import { createHash, randomBytes } from 'node:crypto';
import { resoCommand, ref } from '../modules/reso/commands.js';
import db, { id } from '../db/connection.js';
import { ensure } from './agencyRules.js';
import { configuration, exportListings } from './agency.js';
import { subscribed } from './subscriptions.js';
import { discovery, keyOf, tracked, relations } from '../modules/reso/schema.js';
import config from '../config.js';

const clients = db.get('resoclients');
const tokens = db.get('resotokens');
const cache = db.get('resocatalog');
const journal = db.get('resoevents');
const audit = db.get('resoaccess');
const details = db.get('resopublic');
clients.createIndex({ hoa: 1, transaction: 1 });
tokens.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
cache.createIndex({ client: 1, name: 1, key: 1 }, { unique: true });
journal.createIndex({ client: 1, 'row.EntityEventSequence': 1 }, { unique: true });
audit.createIndex({ at: 1 }, { expireAfterSeconds: 90 * 86400 });
audit.createIndex({ hoa: 1, transaction: 1, at: -1 });
details.createIndex({ hoa: 1, listing: 1 }, { unique: true });
const random = () => randomBytes(32).toString('hex');
const digest = value => createHash('sha256').update(value).digest('hex');
export const root = (process.env.RESO_ROOT || config.websiteRoot + '/api/reso').replace(/\/+$/, '');
async function log(client, resource, status) {
  await audit.insert({ client: client._id, hoa: client.hoa, transaction: client.transaction, name: client.name, resource, status, at: new Date() });
}

async function approved(ctx, transaction) {
  const result = await exportListings(ctx, null, { provider: 'reso' + transaction, format: 'json' });
  return JSON.parse(result.content.toString()).value;
}

export async function partners(ctx, body, { transaction }) {
  ensure(ctx.owner && ['rent', 'sale'].includes(transaction));
  const scope = { hoa: ctx.hoa._id, transaction };
  const accounts = await clients.find(scope, { projection: { name: 1, created: 1, sequence: 1 } });
  const access = await audit.find(scope, { sort: { at: -1 }, limit: 30, projection: { name: 1, at: 1, resource: 1, status: 1 } });
  const published = await approved(ctx, transaction).catch(() => null);
  const listings = published?.map(p => ({ listing: p.ListingKey, title: p.PublicRemarks, member: p.ListAgentFullName,
    start: p.OpenHouse[0]?.OpenHouseStartTime, end: p.OpenHouse[0]?.OpenHouseEndTime })) || [];
  return { accounts, access, listings, enabled: !!published, root, tokenEndpoint: root + '/oauth/token' };
}

export async function manage(ctx, body) {
  const parsed = resoCommand.safeParse(body);
  ensure(ctx.owner && ctx.write && parsed.success);
  const data = parsed.data;
  const hoa = ctx.hoa._id;
  if (data.action === 'revoke') {
    return db.transaction(async () => {
      const client = id(data.client);
      const item = await clients.findOne({ _id: client, hoa });
      ensure(item);
      await clients.remove({ _id: client, hoa });
      for (const collection of [tokens, cache, journal]) await collection.remove({ client });
      await log(item, 'revoke', 200);
      return { revoked: true };
    });
  }
  if (data.action === 'create') {
    await approved(ctx, data.transaction);
    const secret = random();
    const item = { _id: id(), hoa, name: data.name, transaction: data.transaction, secret: digest(secret), sequence: 0, created: new Date() };
    await db.transaction(async () => {
      await clients.insert(item);
      await log(item, 'create', 200);
    });
    return { client_id: String(item._id), client_secret: secret, scope: data.transaction, root, tokenEndpoint: root + '/oauth/token' };
  }
  const { listing, member, start, end } = data;
  ensure((!start && !end) ||
    (Date.parse(start) < Date.parse(end) && Date.parse(end) > Date.now()));
  return db.transaction(async () => {
    // A concurrent withdrawal must invalidate the public details as well.
    const published = await approved(ctx, data.transaction);
    ensure(published.some(p => p.ListingKey === listing));
    const query = { hoa, listing };
    const saved = await db.get('agencyrecords').update({ hoa, _id: id(listing) }, { $inc: { version: 1 } });
    ensure(saved.matched);
    if (!member && !start) await details.remove(query);
    else await details.update(query, { $set: { member: member || null, start: start || null, end: end || null } }, { upsert: true });
    return { saved: true };
  });
}

async function context(container, client) {
  const hoa = await db.get('hoas').findOne({ _id: client.hoa, profile: 'professional' });
  ensure(hoa && await subscribed(client.hoa, true));
  const ctx = { hoa, owner: true, container };
  const { activities } = await configuration(ctx);
  ensure(activities.includes(client.transaction === 'rent' ? 'letting' : 'sales'));
  await container.get('module').check('listingformat', 'reso');
  await container.get('module').check('listingfeed', 'listingexport');
  ctx.entities = await container.get('hoa').getAllCondominiums(client.hoa);
  return ctx;
}

export async function issueToken(container, clientId, secret, scope) {
  ensure(ref.safeParse(clientId).success && typeof secret === 'string' && /^[a-f0-9]{64}$/.test(secret));
  const client = await clients.findOne({ _id: id(clientId), secret: digest(secret) });
  ensure(client && (!scope || scope === client.transaction));
  await context(container, client);
  const token = random();
  await tokens.insert({ _id: digest(token), client: client._id, expires: new Date(Date.now() + 3600000) });
  await log(client, 'oauth/token', 200);
  return { access_token: token, token_type: 'Bearer', expires_in: 3600, scope: client.transaction };
}

export async function authorize(container, token) {
  ensure(/^[a-f0-9]{64}$/.test(token));
  const access = await tokens.findOne({ _id: digest(token), expires: { $gt: new Date() } });
  const client = access && await clients.findOne({ _id: access.client });
  ensure(client);
  return { client, ctx: await context(container, client), log: (resource, status) => log(client, resource, status) };
}

// Reconcile public snapshots only. No private records in the replica or event log.
function flatten(properties) {
  const rows = new Map(tracked.map(name => [name, new Map()]));
  const add = (name, row) => rows.get(name).set(row[keyOf(name)], row);
  for (const { Media, OpenHouse, ListOffice, ListAgent, ...property } of properties) {
    add('Office', ListOffice);
    if (ListAgent) add('Member', ListAgent);
    add('Property', property);
    for (const photo of Media) add('Media', photo);
    for (const visit of OpenHouse) add('OpenHouse', visit);
  }
  return rows;
}

async function sync(ctx, grant) {
  const client = grant._id;
  const previous = await clients.findOne({ _id: client });
  ensure(previous);
  const current = flatten(await approved(ctx, grant.transaction));
  const old = await cache.find({ client }, { projection: { name: 1, key: 1, hash: 1 } });
  const index = new Map(old.map(item => [item.name + ':' + item.key, item]));
  const changes = [];
  let sequence = previous.sequence;
  const now = new Date().toISOString();
  function event(name, key, action) {
    changes.push({ client, row: { ResourceName: name, ResourceRecordKey: key,
      EntityEventSequence: ++sequence, SyncoopAction: action } });
  }
  const inserted = [];
  for (const [name, rows] of current) {
    for (const [key, row] of rows) {
      const prior = index.get(name + ':' + key);
      const hash = digest(JSON.stringify(row));
      if (hash === prior?.hash) continue;
      row.ModificationTimestamp = now;
      if (prior) await cache.update({ _id: prior._id }, { $set: { hash, row } });
      else inserted.push({ client, name, key, hash, row });
      event(name, key, prior ? 'update' : 'create');
    }
  }
  const removed = old.filter(item => !current.get(item.name).has(item.key))
    .sort((a, b) => tracked.indexOf(b.name) - tracked.indexOf(a.name));
  for (const item of removed) event(item.name, item.key, 'delete');
  if (changes.length) {
    await clients.update({ _id: client }, { $set: { sequence } });
    if (removed.length) await cache.remove({ client, _id: { $in: removed.map(item => item._id) } });
    await cache.insert(inserted);
    await journal.insert(changes);
  }
  return sequence;
}

export function readCatalog({ client, ctx }, query) {
  return db.transaction(async () => {
    const cursor = await sync(ctx, client);
    const { name, where, sort, skip, limit, expand } = query;
    const events = name === 'EntityEvent';
    const collection = events ? journal : cache;
    const scope = { client: client._id };
    const match = { ...scope, ...(!events && { name }), ...where };
    const pipeline = Object.hasOwn(discovery, name) ? [
      { $match: { _id: client._id } }, { $project: { row: { $literal: discovery[name] } } },
      { $unwind: '$row' }, { $match: where }
    ] : [{ $match: match }];
    const source = Object.hasOwn(discovery, name) ? clients : collection;
    const result = await source.aggregate([...pipeline, { $sort: sort }, { $skip: skip }, { $limit: limit }]);
    const rows = result.map(item => item.row);
    for (const relation of expand) {
      const [target, many] = relations[relation];
      const field = relation === 'Media' ? 'ResourceRecordKey' : 'ListingKey';
      const key = many ? 'ListingKey' : relation + 'Key';
      const values = rows.map(r => r[key]).filter(Boolean);
      const linked = await cache.find({ ...scope, name: target, [many ? 'row.' + field : 'key']: { $in: values } }, { sort: { 'row.Order': 1 } });
      for (const row of rows) row[relation] = many ? linked.filter(i => i.row[field] === row[key]).map(i => i.row)
        : linked.find(i => i.key === row[key])?.row || null;
    }
    const count = query.count ? (await source.aggregate([...pipeline, { $count: 'total' }]))[0]?.total || 0 : undefined;
    return { cursor, data: query.format(rows, count) };
  });
}
