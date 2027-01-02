import { createHash, randomBytes } from 'node:crypto';
import { tokens, legacyReso } from '../../db/oauth.js';

const minute = 60000;
export const refreshLifetime = 90 * 24 * 60 * minute;
const lifetimes = { code: minute, access: 60 * minute, refresh: refreshLifetime };
export const digest = value => createHash('sha256').update(value).digest('hex');
export const secretValue = () => randomBytes(32).toString('hex');

/** Bind once on the server. An audience is never selected by a request parameter. */
export function tokenEngine(audience) {
  if (!['mcp', 'reso', 'external'].includes(audience)) throw new TypeError('Unknown OAuth audience');
  // Tokens created before audience tagging in this collection belonged exclusively to MCP.
  const scope = audience === 'mcp' ? { $or: [{ audience }, { audience: { $exists: false } }] } : { audience };

  async function issue(kind, grant, values = {}) {
    const value = audience === 'reso' ? secretValue() : randomBytes(32).toString('base64url');
    await tokens.insert({ ...values, audience, kind, grant, hash: digest(value), expires: new Date(Date.now() + lifetimes[kind]) });
    return value;
  }

  return {
    issue,
    async bearer(grant, scope, { refresh = false } = {}) {
      return {
        access_token: await issue('access', grant, { scope }), token_type: 'Bearer', expires_in: lifetimes.access / 1000,
        ...(refresh && { refresh_token: await issue('refresh', grant) }), scope
      };
    },
    async read(value, kind, { expired = false } = {}) {
      if (typeof value !== 'string' || !value) return;
      const hash = digest(value);
      const validity = expired ? {} : { expires: { $gt: new Date() } };
      const token = await tokens.findOne({ ...scope, hash, kind: Array.isArray(kind) ? { $in: kind } : kind, ...validity });
      if (token || audience !== 'reso' || kind !== 'access') return token;
      // Only needed during the one-hour lifetime of tokens issued before the upgrade.
      const old = await legacyReso.findOne({ _id: hash, ...validity });
      return old && { grant: old.client, expires: old.expires };
    },
    async consume(token) {
      return (await tokens.update({ ...scope, _id: token._id, spent: { $exists: false } }, { $set: { spent: new Date() } })).matched === 1;
    },
    async revoke(ids) {
      await tokens.remove({ ...scope, grant: { $in: ids } });
      if (audience === 'reso') await legacyReso.remove({ client: { $in: ids } });
    },
    async refreshable(now) {
      const active = await tokens.find({ ...scope, kind: 'refresh', spent: { $exists: false }, expires: { $gt: now } });
      return active.map(({ grant }) => grant);
    }
  };
}
