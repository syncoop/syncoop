import { randomUUID } from 'node:crypto';
import { createHttp, refuse } from '../http.js';
import { getSettings } from '../settings.js';

// https://app.cecurity.com/demat/v2/public-api/services-api.html
const domains = ['app.cecurity.com', 'appsandbox.cecurity.com'];
const { request, download } = createHttp({ id: 'cecurity', domains });
const endpoint = ({ test }) => 'https://' + domains[test ? 1 : 0] + '/services.api/services';

async function authenticate({ login, password, test }) {
  const response = await request(endpoint({ test }) + '/accounts/authenticate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, password })
  });
  if (!response.ok) throw refuse(response.status);
  const { token } = await response.json();
  if (typeof token !== 'string' || !token) throw refuse('token');
  return token;
}

export default {
  id: 'cecurity', name: 'Cecurity', kind: 'pdfsign', website: 'https://www.cecurity.com',
  alsoListedIn: ['vault'],
  description: {
    en: 'Direct PDF signing and manual vault import share one switch and configuration.',
    fr: 'La signature directe de PDF et l’import manuel dans le coffre partagent la même activation et les mêmes réglages.'
  },
  domains, data: ['document'], isDefault: () => false,
  settings: [{ key: 'portal', type: 'url', optional: true, pattern: /^https:\/\/(?:[a-z0-9-]+\.)*cecurity\.com(?:\/[a-z0-9_./-]*)?$/i }],
  portal: () => getSettings('cecurity').portal,
  fields: [{ key: 'login' }, { key: 'password', secret: true }],
  async check(credentials) {
    await authenticate(credentials);
  },
  // Direct PDF signing. There is no invitation, signer status or audit trail in this API.
  async sign(credentials, file) {
    const token = await authenticate(credentials);
    const body = new FormData();
    body.set('identifier', randomUUID());
    body.set('pdfFile', new Blob([file], { type: 'application/pdf' }), 'document.pdf');
    return download(endpoint(credentials) + '/signing/pdf', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, Accept: 'application/pdf' }, body
    });
  }
};
