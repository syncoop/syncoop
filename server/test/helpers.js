import { context } from './setup.js';

export async function api(method, path, { token, body } = {}) {
  const headers = {};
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

let counter = 0;

export async function createUser({ admin = false } = {}) {
  const username = 'user' + Date.now().toString(36) + (++counter);
  const email = username + '@test.com';
  await api('POST', '/auth/register', {
    body: { username, password: 'secret', contact: { firstname: 'John', lastname: 'Doe', email }, language: 'en' }
  });
  const { confirmcode } = await context.db.collection('users').findOne({ username });
  await api('PUT', '/auth/confirm/' + username + '/' + encodeURIComponent(confirmcode));
  if (admin) {
    await context.db.collection('users').updateOne({ username }, { $set: { roles: ['ROLE_USER', 'ROLE_ADMIN'] } });
  }
  const { data } = await api('POST', '/auth/login', { body: { username, password: 'secret' } });
  return { username, email, token: data.accessToken, _id: data._id };
}

export async function waitFor(callback, message = 'Condition not reached', timeout = 5000) {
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
export async function createCondominium() {
  const admin = await createUser({ admin: true });
  if (await context.db.collection('accountingnumbers').countDocuments({ code: '450', region: 'fr' }) === 0) {
    await api('POST', '/accounting/number/defaults', { token: admin.token });
    await waitFor(async () => await context.db.collection('accountingnumbers').countDocuments({ region: 'fr', code: { $in: ['401', '450', '512', '601', '602', '603', '662', '701', '702'] } }) === 9);
  }
  const hoa = await api('POST', '/hoa', { token: admin.token, body: { name: 'My HOA', address: addresses } });
  const condo = await api('POST', '/hoa/' + hoa.data._id + '/condominium', {
    token: admin.token,
    body: {
      condo: { name: 'My condominium', region: 'fr', unit_surface: 'meter', unit_money: 'euro' },
      estatesets: [{ type: 'building', address: addresses }],
      nbestates: 0,
      exercise: { fromdate: new Date().toISOString() }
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
