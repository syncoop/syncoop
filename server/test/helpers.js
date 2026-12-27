import { context } from './setup.js';

// The same as in config.js, which needs the environment of the tests
export const config = { legal: { terms: '2026-12-26', processing: '2026-12-27' } };

export async function api(method, path, { token, body, headers: values = {} } = {}) {
  const headers = { ...values };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(context.baseUrl + path, { method, headers, body });
  const text = await response.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    // Not a JSON response
  }
  return { status: response.status, data, headers: response.headers };
}

/** The current day of the server, in Paris: for one or two hours, it is not the one of UTC. */
export const localDay = (offset = 0) => new Date(Date.now() + offset * 86400000).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

let counter = 0;

export async function createUser({ admin = false } = {}) {
  const username = 'user' + Date.now().toString(36) + (++counter);
  const email = username + '@test.com';
  const registered = await api('POST', '/auth/register', {
    body: { username, password: 'long-secret-1', contact: { firstname: 'John', lastname: 'Doe', email }, language: 'en', terms: config.legal.terms }
  });
  if (registered.status !== 200) {
    throw new Error('Not registered: ' + registered.status + ' ' + JSON.stringify(registered.data));
  }
  const { confirmcode } = await context.db.collection('users').findOne({ username });
  await api('PUT', '/auth/confirm/' + username + '/' + encodeURIComponent(confirmcode), { body: { password: 'long-secret-1' } });
  if (admin) {
    await context.db.collection('users').updateOne({ username }, { $set: { roles: ['ROLE_USER', 'ROLE_ADMIN'] } });
  }
  const { data } = await api('POST', '/auth/login', { body: { username, password: 'long-secret-1' } });
  return { username, email, token: data.accessToken, _id: data._id };
}

export async function waitFor(callback, message = 'Condition not reached', timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const result = await callback();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(message);
}

const addresses = { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };

/** Create the default accounting numbers once, then an HOA and a condominium with two estates. */
export async function createCondominium(fromdate = new Date(), language = undefined) {
  const admin = await createUser({ admin: true });
  if (await context.db.collection('accountingnumbers').countDocuments({ code: '450', region: 'fr' }) === 0) {
    await api('POST', '/accounting/number/defaults', { token: admin.token });
    await waitFor(async () => await context.db.collection('accountingnumbers').countDocuments({ region: 'fr', code: { $in: ['12', '103', '105', '131', '401', '441', '443', '450', '512', '601', '602', '603', '661', '662', '701', '702', '704', '711', '712', '713', '714', '715'] } }) === 22);
  }
  const hoa = await api('POST', '/hoa', { token: admin.token, body: { name: 'My HOA', language, address: addresses, processing: config.legal.processing } });
  const condo = await api('POST', '/hoa/' + hoa.data._id + '/condominium', {
    token: admin.token,
    body: {
      condo: { name: 'My condominium', region: 'fr', unit_surface: 'meter', unit_money: 'euro' },
      estatesets: [{ type: 'building', address: addresses }],
      nbestates: 0,
      exercise: { fromdate: fromdate.toISOString() }
    }
  });
  const base = '/condominium/' + condo.data._id;
  const estateset = (await api('GET', base + '/estatesets', { token: admin.token })).data[0];
  const estates = [];
  for (const [num, fraction] of [[1, 600], [2, 400]]) {
    estates.push((await api('POST', base + '/estate', {
      token: admin.token,
      body: { type: 'appartment', num, area: 50, fraction, resident: 1, owners: [], estateset: estateset._id }
    })).data);
  }
  return { admin, hoa: hoa.data, condo: condo.data, base, estateset, estates };
}
