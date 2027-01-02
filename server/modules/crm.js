import { createHttp, refuse } from './http.js';

const tenant = { key: 'domain' };
const token = { key: 'token', secret: true };
function host(prefix, domain) {
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/i.test(prefix)) throw refuse('Invalid tenant');
  return 'https://' + prefix + '.' + domain;
}

// Look up an exact email before creating. Never update a pre-existing CRM contact.
function crm(id, name, domain, fields, session, search, create) {
  const service = { id, name, domains: [domain] };
  const { request } = createHttp(service);
  async function json(url, options) {
    const response = await request(url, { max: 1024 * 1024, ...options });
    if (!response.ok) throw refuse(response.status);
    return response.json();
  }
  async function client(credentials) {
    const { base, headers } = await session(credentials, json);
    return (path, body) => json(base + path, {
      headers: { ...headers, 'Content-Type': 'application/json' },
      ...(body && { method: 'POST', body: JSON.stringify(body) })
    });
  }
  async function exists(call, email) {
    const rows = await search(call, email);
    if (!Array.isArray(rows)) throw refuse('Unexpected search response');
    return rows.length > 0;
  }
  return {
    ...service, kind: 'crmprovider', website: 'https://www.' + id + '.com', company: name,
    data: ['identity', 'email', 'phone'], fields, isDefault: () => false, isTest: () => false,
    async check(credentials) {
      await exists(await client(credentials), 'check@example.invalid');
      return { test: false };
    },
    async sendContact(credentials, contact) {
      const call = await client(credentials);
      if (await exists(call, contact.email)) return { created: false };
      if (!await create(call, contact)) throw refuse('Missing contact ID');
      return { created: true };
    }
  };
}

export { crm, host, tenant, token, refuse };
