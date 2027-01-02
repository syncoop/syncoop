import { basicAuth } from '../oauthClient.js';
import { createHash } from 'node:crypto';
import { createHttp, refuse } from '../http.js';
import { getSettings } from '../settings.js';

const domains = ['api.laposte.fr'];
const { request } = createHttp({ id: 'digiposte', domains, operator: true });
const base = 'https://api.laposte.fr/digiposte/v3';
let token;

async function call(settings, method, path, body, expected) {
  const { key, client, secret, partner } = settings;
  const headers = { 'X-Okapi-Key': key };
  const basic = basicAuth({ client, secret });
  if (token?.basic !== basic || token.key !== key || token.until <= Date.now()) {
    const response = await request(base + '/oauth/token?grant_type=client_credentials', {
      method: 'POST', headers: { ...headers, Authorization: basic }
    });
    if (!response.ok) throw refuse(response.status);
    const data = await response.json();
    if (!data.access_token) throw refuse('OAuth');
    token = { basic, key, value: data.access_token, until: Date.now() + ((Number(data.expires_in) || 0) - 60) * 1000 };
  }
  headers.Authorization = 'Bearer ' + token.value;
  if (typeof body === 'string') headers['Content-Type'] = 'application/json';
  const response = await request(base + '/partner/' + partner + path, { method, headers, body });
  if (response.status === 401) token = undefined;
  if (response.status !== expected) {
    throw Object.assign(refuse(response.status), { httpStatus: response.status });
  }
  return response;
}

export function certified(title, type, content) {
  const bytes = Buffer.from(content);
  const form = new FormData();
  form.set('title', title.replace(/[;=]/g, ' ').trim().slice(0, 146) || 'PDF');
  form.set('type', type);
  form.set('size', String(bytes.length));
  form.set('algo', 'SHA256');
  form.set('hash', createHash('sha256').update(bytes).digest('hex'));
  form.set('file', new Blob([bytes], { type: 'application/pdf' }), 'document.pdf');
  return form;
}

export default {
  id: 'digiposte', kind: 'vault', name: 'Digiposte', company: 'La Poste',
  domains, data: ['identity', 'email', 'document'],
  isDefault: () => false,
  settings: [
    { key: 'key', secret: true }, { key: 'client' }, { key: 'secret', secret: true, boundTo: 'client' },
    { key: 'partner', pattern: /^[a-zA-Z0-9-]{1,46}$/ }, { key: 'nature' }
  ],
  checkSettings: (settings) => call(settings, 'GET', '', undefined, 200),
  account: () => getSettings('digiposte').partner,
  async enrol(user, email) {
    await call(getSettings('digiposte'), 'POST', '/memberships', JSON.stringify({
      partner_user_id: user, email, send_mail: true
    }), 201);
  },
  async active(user) {
    const response = await call(getSettings('digiposte'), 'GET', '/memberships/' + user, undefined, 200);
    const member = await response.json();
    return member.partner_user_id === user && member.status === 4 && member.is_personalized === true;
  },
  async deposit(user, title, bytes) {
    const settings = getSettings('digiposte');
    await call(settings, 'POST', '/memberships/' + user + '/documents/certified', certified(title, settings.nature, bytes), 201);
  }
};
