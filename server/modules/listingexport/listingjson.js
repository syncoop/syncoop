import { createHash } from 'node:crypto';
import { requestOutside } from '../outside.js';
import { refuse } from '../http.js';

const fields = [{ key: 'url', type: 'url' }, { key: 'key', secret: true, boundTo: 'url' }];

function endpoint(value) {
  if (!URL.canParse(value)) throw refuse('HTTPS URL required');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw refuse('Invalid listing endpoint');
  return url.href.replace(/\/+$/, '');
}

// PUT replaces the same listing, DELETE removes it. No user-supplied redirect is followed.
export function listingGateway(request = requestOutside) {
  async function send({ url, key }, method, suffix, payload) {
    const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
    const body = payload && Buffer.from(JSON.stringify(payload));
    const { status } = await request(endpoint(url) + '/' + suffix, { method, headers, body });
    if (method === 'DELETE' && status === 404) return;
    if (![200, 201, 204].includes(status)) throw refuse(status);
  }
  return {
    id: 'listingjson', name: 'JSON · HTTPS', kind: 'listingfeed', data: ['listingData'],
    domains: () => [], isDefault: () => false, isTest: () => false, fields,
    settings: fields.map(field => ({ ...field, optional: true })),
    globalAccount: ({ url, key }) => url && key ? { url, key } : undefined,
    async checkSettings(values) {
      if (values.url || values.key) {
        if (!values.key) throw refuse('Missing key');
        await send(values, 'GET', 'account');
      }
    },
    check: credentials => send(credentials, 'GET', 'account'),
    destination: credentials => createHash('sha256').update(endpoint(credentials.url)).digest('hex'),
    publish(credentials, payload) {
      if (payload.transaction !== 'rent' || !Number.isSafeInteger(payload.rent) || payload.rent <= 0) throw refuse('Rental required');
      return send(credentials, 'PUT', 'listings/' + encodeURIComponent(payload.key), payload);
    },
    withdraw: (credentials, { key }) => send(credentials, 'DELETE', 'listings/' + encodeURIComponent(key))
  };
}

export default listingGateway();
