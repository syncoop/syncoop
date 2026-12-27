import { createHash, createPrivateKey, createSign } from 'node:crypto';
import config from '../../config.js';
import { RuleError } from '../../services/errors.js';
import { createHttp, refuse } from '../http.js';

/** DocuSign, electronic signature: https://developers.docusign.com/docs/esign-rest-api/ */
const service = { id: 'docusign', domains: ['docusign.com', 'docusign.net'] };
const { request, download } = createHttp(service);

const DAY = 86400000;
const TOKEN_TIME = 45 * 60000; // It lasts an hour
const SCOPE = 'signature impersonation';
const STATES = { completed: 'signed', declined: 'refused', voided: 'canceled' };
const SIGNERS = { completed: 'signed', declined: 'refused' };
const DOCUMENT = '1';
const sessions = new Map();

const getHost = ({ test }) => (test ? 'account-d.docusign.com' : 'account.docusign.com');
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function readKey(pem) {
  try {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType === 'rsa') {
      return key;
    }
  } catch {
    // Told below
  }
  throw new RuleError('signature_key', 'The private RSA key cannot be read.');
}

async function read(response) {
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw refuse(answer.message || answer.error_description || answer.error || answer.errorCode || response.status);
  }
  return answer;
}

/** The access of the user of the account, who agreed once on the site of the service. */
async function connect(credentials) {
  const { client, user, pem } = credentials;
  const host = getHost(credentials);
  const now = Math.floor(Date.now() / 1000);
  const content = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({ iss: client, sub: user, aud: host, iat: now, exp: now + 3600, scope: SCOPE });
  const assertion = content + '.' + createSign('RSA-SHA256').update(content).sign(readKey(pem), 'base64url');
  const response = await request('https://' + host + '/oauth/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (response.status === 400) {
    const { error, error_description: description } = await response.json().catch(() => ({}));
    if (error === 'consent_required') {
      const reason = 'https://' + host + '/oauth/auth?response_type=code&scope=' + encodeURIComponent(SCOPE) + '&client_id=' + encodeURIComponent(client) + '&redirect_uri=' + encodeURIComponent(config.websiteRoot + '/');
      throw Object.assign(new RuleError('signature_consent', 'The user has to agree first.'), { details: { reason } });
    }
    throw refuse(description || error || 400);
  }
  const headers = { Authorization: 'Bearer ' + (await read(response)).access_token, Accept: 'application/json' };
  const { accounts = [] } = await read(await request('https://' + host + '/oauth/userinfo', { headers }));
  const account = accounts.find(({ is_default: isDefault }) => isDefault) || accounts[0];
  if (!account) {
    throw refuse('no account');
  }
  return { headers, address: account.base_uri + '/restapi/v2.1/accounts/' + encodeURIComponent(account.account_id) };
}

/** The service limits the connections: one is used again while it is valid. */
async function getSession(credentials) {
  const { client, user, pem, test } = credentials;
  const key = createHash('sha256').update(JSON.stringify([client, user, pem, !!test])).digest('hex');
  const known = sessions.get(key);
  if (known?.end > Date.now()) {
    return known;
  }
  for (const [name, { end }] of sessions) {
    if (end <= Date.now()) {
      sessions.delete(name);
    }
  }
  const session = { ...await connect(credentials), end: Date.now() + TOKEN_TIME };
  sessions.set(key, session);
  return session;
}

async function call(credentials, method, path, body = undefined) {
  const { headers, address } = await getSession(credentials);
  return read(await request(address + path, { method, headers: { ...headers, ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) }));
}

const getPath = (reference, end = '') => '/envelopes/' + encodeURIComponent(reference) + end;

async function getDocument(credentials, reference, name) {
  const { headers, address } = await getSession(credentials);
  return download(address + getPath(reference, '/documents/' + name), { headers: { ...headers, Accept: 'application/pdf' } });
}

export default {
  ...service,
  kind: 'signature',
  data: ['identity', 'email', 'document'],
  name: 'DocuSign',
  website: 'https://www.docusign.com',
  fields: [{ key: 'client' }, { key: 'user' }, { key: 'pem', secret: true, max: 10000 }],
  /** Minutes between two checks of the same request: its rule, and it can close the access of who does not follow it. */
  interval: 16,
  checkFields({ pem }) {
    readKey(pem);
  },
  async check(credentials) {
    await connect(credentials);
  },
  async send(credentials, { name, file, filename, deadline, language, signers }) {
    const days = Math.max(1, Math.round((Date.parse(deadline) - Date.parse(new Date().toISOString().slice(0, 10))) / DAY));
    const { envelopeId: reference } = await call(credentials, 'POST', '/envelopes', {
      status: 'sent', emailSubject: name.slice(0, 100), allowReassign: 'false',
      documents: [{ documentId: DOCUMENT, name: filename, fileExtension: 'pdf', documentBase64: file.toString('base64') }],
      notification: { useAccountDefaults: 'false', expirations: { expireEnabled: 'true', expireAfter: String(days), expireWarn: '2' } },
      recipients: {
        signers: signers.map(({ firstname, lastname, email, place }, index) => ({
          recipientId: String(index + 1), routingOrder: '1', name: [firstname, lastname].join(' ').trim().slice(0, 100), email,
          emailNotification: { supportedLanguage: language === 'fr' ? 'fr' : 'en', emailSubject: name.slice(0, 100) },
          // The service advises this small move
          tabs: { signHereTabs: [{ documentId: DOCUMENT, pageNumber: String(place.page), xPosition: String(Math.round(place.x) + 1), yPosition: String(Math.max(0, Math.round(place.y) - 7)) }] }
        }))
      }
    });
    return { reference };
  },
  async getStatus(credentials, reference) {
    const { status, voidedReason, recipients } = await call(credentials, 'GET', getPath(reference, '?include=recipients'));
    return {
      state: status === 'voided' && /expired/i.test(voidedReason || '') ? 'expired' : STATES[status] || 'waiting',
      signers: (recipients?.signers || []).map(({ email, status: state, declinedReason: reason }) => ({ email, state: SIGNERS[state] || 'waiting', ...(reason && { reason }) }))
    };
  },
  getFile: (credentials, reference) => getDocument(credentials, reference, 'combined?certificate=false'),
  getProof: (credentials, reference) => getDocument(credentials, reference, 'certificate'),
  async cancel(credentials, reference) {
    try {
      await call(credentials, 'PUT', getPath(reference), { status: 'voided', voidedReason: 'Canceled by the sender' });
    } catch (error) {
      // It may have ended in the meantime
      const { state } = error.uncertain ? {} : await this.getStatus(credentials, reference);
      if (!state || state === 'waiting') {
        throw error;
      }
    }
  }
};
