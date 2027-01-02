import { resources, apiCommand, scopes } from '../modules/externalapi/contract.js';
import { getSettings } from '../modules/settings.js';
import config from '../config.js';
import db, { id } from '../db/connection.js';
import { partnerAccess } from './oauth/partners.js';
import { addressContacts } from './agency.js';
import { publishedListings } from './agencySite.js';
import { ensure } from './agencyRules.js';

export const root = config.websiteRoot + '/api/v1';
const clients = db.get('externalclients');
const audit = db.get('externalaccess');
clients.createIndex({ hoa: 1 });
audit.createIndex({ at: 1 }, { expireAfterSeconds: 90 * 86400 });
audit.createIndex({ hoa: 1, at: -1 });

const named = row => ({ id: String(row._id), name: row.name });
const entities = ctx => ctx.container.get('hoa').getAllCondominiums(ctx.hoa._id);

const readers = {
  organisation: async ctx => named(ctx.hoa),
  entities: async ctx => (await entities(ctx)).map(named),
  contacts: async ctx => (await addressContacts({ ...ctx, entities: await entities(ctx) }))
      .map(row => ({ id: String(row._id), name: row.label, email: row.email, ...(row.phone && { phone: row.phone }) })),
  listings: (ctx, query) => publishedListings(ctx.container, ctx.hoa._id, query.transaction)
};

export const access = partnerAccess({
  audience: 'external', clients, root, scopes: client => client.scopes,
  async check(ctx, client) {
    ensure(String(ctx.hoa.owner) === String(client.owner));
    await ctx.container.get('module').check('externalapi', 'externalapi');
    return ctx;
  },
  log: (client, resource, status) => audit.insert({ hoa: client.hoa, client: client._id, name: client.name, at: new Date(), resource, status })
});

export async function documentation(container) {
  const enabled = !!await container.get('module').getFirst('externalapi');
  return { enabled, swagger: enabled && getSettings('externalapi').swagger === true };
}

export async function accounts(ctx) {
  ensure(ctx.owner);
  const hoa = ctx.hoa._id;
  const { enabled, swagger } = await documentation(ctx.container);
  const accounts = await clients.find({ hoa }, { projection: { name: 1, scopes: 1, created: 1 } });
  if (!enabled && !accounts.length) return { enabled };
  const history = await audit.find({ hoa }, { sort: { at: -1 }, limit: 30, projection: { name: 1, at: 1, resource: 1, status: 1 } });
  return { root, enabled, swagger, accounts, history, scopes: Object.keys(scopes) };
}

export async function manage(ctx, input) {
  const parsed = apiCommand.safeParse(input);
  ensure(ctx.owner && ctx.write && parsed.success);
  const data = parsed.data;
  if (data.action === 'revoke') return access.revoke(ctx.hoa._id, id(data.client));
  await ctx.container.get('module').check('externalapi', 'externalapi');
  return access.create(ctx.hoa._id, data.name, { owner: ctx.hoa.owner, scopes: [...new Set(data.scopes)] });
}

export async function read(name, ctx, query) {
  const resource = resources[name];
  const result = await readers[name](ctx, query);
  if (!resource.query) return resource.output.parse(result);
  const size = Number(query.limit || 50);
  const rows = result.filter(row => !query.after || row.id > query.after).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const items = rows.slice(0, size);
  return resource.output.parse({ items, next: rows.length > size ? items.at(-1).id : null });
}
