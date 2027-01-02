import db, { id } from '../../db/connection.js';
import { digest, secretValue, tokenEngine } from './tokens.js';
import { ensure } from '../agencyRules.js';
import { subscribed } from '../subscriptions.js';

/** Organisation-owned clients. A resource adapter supplies only its live eligibility checks and scope vocabulary. */
export function partnerAccess({ audience, clients, root, scopes, check, log }) {
  const tokens = tokenEngine(audience);
  const tokenEndpoint = root + '/oauth/token';
  async function context(container, client) {
    ensure(client);
    const hoa = await db.get('hoas').findOne({ _id: client.hoa, profile: 'professional' });
    ensure(hoa && await subscribed(client.hoa, true));
    return check({ hoa, owner: true, container }, client);
  }
  return {
    tokenEndpoint,
    async create(hoa, name, fields) {
      const secret = secretValue();
      const item = { ...fields, _id: id(), hoa, name, secret: digest(secret), created: new Date() };
      await db.transaction(async () => {
        await clients.insert(item);
        await log(item, 'create', 200);
      });
      return { client_id: String(item._id), client_secret: secret, scope: scopes(item).join(' '), root, tokenEndpoint };
    },
    async revoke(hoa, client, cleanup = []) {
      return db.transaction(async () => {
        const item = await clients.findOne({ _id: client, hoa });
        ensure(item);
        await clients.remove({ _id: client, hoa });
        await tokens.revoke([client]);
        for (const collection of cleanup) await collection.remove({ client });
        await log(item, 'revoke', 200);
        return { revoked: true };
      });
    },
    async exchange(container, clientId, secret, scope) {
      ensure(typeof clientId === 'string' && /^[a-f0-9]{24}$/.test(clientId) && typeof secret === 'string' && /^[a-f0-9]{64}$/.test(secret));
      const client = await clients.findOne({ _id: id(clientId), secret: digest(secret) });
      ensure(client && (scope === undefined || typeof scope === 'string'));
      const allowed = scopes(client);
      const requested = scope ? scope.split(' ') : allowed;
      ensure(requested.every(s => allowed.includes(s)));
      await context(container, client);
      const response = await tokens.bearer(client._id, [...new Set(requested)].join(' '));
      await log(client, 'oauth/token', 200);
      return response;
    },
    async authorize(container, token) {
      const access = await tokens.read(token, 'access');
      const client = access && await clients.findOne({ _id: access.grant });
      const ctx = await context(container, client);
      const allowed = scopes(client);
      const granted = access.scope?.split(' ') || (audience === 'reso' ? allowed : []);
      return { client, ctx, scopes: granted.filter(s => allowed.includes(s)), log: (resource, status) => log(client, resource, status) };
    }
  };
}
