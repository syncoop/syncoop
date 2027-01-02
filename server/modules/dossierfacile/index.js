import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createHttp, refuse } from '../http.js';
import { getSettings } from '../settings.js';
import config from '../../config.js';

const id = 'dossierfacile';
const domains = ['dossierfacile.fr', 'dossierfacile.logement.gouv.fr'];
const http = createHttp({ id, domains });
const digest = value => createHash('sha256').update(value).digest('hex');
const redirect = config.websiteRoot + '/dossierfacile-return';
const check = ok => { if (!ok) throw refuse('DossierFacile Connect'); };
const endpoints = settings => settings.production
  ? [settings.sso, settings.api]
  : ['https://sso-preprod.dossierfacile.fr', 'https://api-preprod.dossierfacile.fr'];

export default {
  id, redirect, name: 'DossierFacile', kind: 'application', data: [], domains, isDefault: () => false,
  website: 'https://www.dossierfacile.logement.gouv.fr/',
  settings: [
    { key: 'connect', type: 'checkbox', optional: true },
    { key: 'production', type: 'checkbox', optional: true },
    { key: 'client', optional: true },
    { key: 'secret', optional: true, secret: true, boundTo: 'client', only: 'client' },
    { key: 'webhook', optional: true, secret: true, boundTo: 'client', only: 'client', pattern: /^[!-~]{24,256}$/ },
    ...['sso', 'api'].map(key => ({ key, type: 'url', optional: true,
      pattern: new RegExp('^https://' + key + '[.]dossierfacile[.](logement[.]gouv[.])?fr/?$') }))
  ],
  checkSettings(settings) {
    if (settings.connect) check(settings.client && settings.secret && settings.webhook && endpoints(settings).every(Boolean));
  }
};

export async function dossierConfig(container) {
  const active = (await container.get('module').getStates('application')).some(s => !s.off && s.module.id === id);
  if (!active) return { mode: 'off' };
  const settings = getSettings(id);
  if (!settings.connect) return { mode: 'link' };
  const [sso, api] = endpoints(settings);
  check(sso && api && settings.client && settings.secret && settings.webhook);
  return { ...settings, mode: 'connect', issuer: digest(JSON.stringify([sso, api, settings.client])),
    base: new URL('/auth/realms/dossier-facile/protocol/openid-connect/', sso).href, api };
}

export function authorization(settings) {
  const state = randomBytes(32).toString('hex');
  const verifier = randomBytes(48).toString('base64url');
  const params = new URLSearchParams({ client_id: settings.client, redirect_uri: redirect, state,
    response_type: 'code', scope: 'openid', code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url') });
  return { url: settings.base + 'auth?' + params, verifier, hash: digest(state) };
}

const number = value => Number.isSafeInteger(value) && value > 0;
export function snapshot(settings, profile) {
  const { id: apartment, status, dossierUrl } = profile;
  check(number(apartment) && ['INCOMPLETE', 'TO_PROCESS', 'VALIDATED', 'DECLINED'].includes(status));
  let url;
  if (status === 'VALIDATED' && dossierUrl) {
    const link = new URL(dossierUrl);
    const allowed = settings.production ? ['locataire.dossierfacile.logement.gouv.fr', 'locataire.dossierfacile.fr'] : ['locataire-preprod.dossierfacile.fr'];
    check(link.protocol === 'https:' && allowed.includes(link.hostname) && !link.port && !link.username && !link.password && link.pathname.length > 1);
    url = link.href;
  }
  return { apartment, status, url };
}

export async function exchange(settings, code, verifier) {
  const request = async (url, options) => {
    const response = await http.request(url, { ...options, max: 2000000, timeout: 15000 });
    check(response.ok);
    return response.json();
  };
  const basic = Buffer.from(settings.client + ':' + settings.secret).toString('base64');
  const { access_token: token } = await request(settings.base + 'token', { method: 'POST',
    headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', redirect_uri: redirect, code, code_verifier: verifier }).toString() });
  check(typeof token === 'string' && token);
  const profile = await request(new URL('/dfc/tenant/profile', settings.api).href, { headers: { Authorization: 'Bearer ' + token } });
  const result = snapshot(settings, profile);
  const tenant = profile.onTenantId ?? profile.tenantId ?? (profile.tenants?.length === 1 ? profile.tenants[0].id : undefined);
  check(number(tenant));
  return { ...result, tenant, issuer: settings.issuer };
}

export function authentic(settings, key) {
  return settings.mode === 'connect' && typeof key === 'string' && timingSafeEqual(Buffer.from(digest(key)), Buffer.from(digest(settings.webhook)));
}
