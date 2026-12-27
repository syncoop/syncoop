import { createHttp, refuse } from '../http.js';

/** Yousign (Youtrust), electronic signature: https://developers.youtrust.com */
const API = 'https://api.yousign.app/v3';
const SANDBOX = 'https://api-sandbox.yousign.app/v3';
const service = { id: 'yousign', domains: ['yousign.app'] };
const { request, download } = createHttp(service);

const getAddress = ({ test }) => (test ? SANDBOX : API);
const getHeaders = ({ key }) => ({ Authorization: 'Bearer ' + key });

async function call(credentials, method, path, body = undefined) {
  const isForm = body instanceof FormData;
  const response = await request(getAddress(credentials) + path, {
    method, headers: { ...getHeaders(credentials), Accept: 'application/json', ...(body && !isForm && { 'Content-Type': 'application/json' }) }, ...(body && { body: isForm ? body : JSON.stringify(body) })
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw refuse(answer.detail || answer.message || answer.title || response.status);
  }
  return answer;
}

const path = (reference, end = '') => '/signature_requests/' + encodeURIComponent(reference) + end;
const STATES = { done: 'signed', declined: 'refused', rejected: 'refused', expired: 'expired', canceled: 'canceled', deleted: 'canceled' };
const SIGNERS = { signed: 'signed', declined: 'refused' };
// The service only accepts letters, spaces and some signs in the names
const toName = (value) => String(value ?? '').replace(/[^\p{L}\p{N} .'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 255);

export default {
  ...service,
  kind: 'signature',
  data: ['identity', 'email', 'document'],
  name: 'Yousign',
  website: 'https://yousign.com',
  fields: [{ key: 'key', secret: true }],
  async check(credentials) {
    await call(credentials, 'GET', '/signature_requests?limit=1');
  },
  async send(credentials, { id, name, file, filename, deadline, language, signers }) {
    const { id: reference } = await call(credentials, 'POST', '/signature_requests', {
      name: name.slice(0, 128), delivery_mode: 'email', timezone: 'Europe/Paris', expiration_date: deadline, external_id: id, ordered_signers: false, signers_allowed_to_decline: true
    });
    try {
      const body = new FormData();
      body.append('file', new Blob([file], { type: 'application/pdf' }), filename);
      body.append('nature', 'signable_document');
      const { id: document } = await call(credentials, 'POST', path(reference, '/documents'), body);
      for (const { firstname, lastname, email, place } of signers) {
        await call(credentials, 'POST', path(reference, '/signers'), {
          info: { first_name: toName(firstname), last_name: toName(lastname), email, locale: language }, signature_level: 'electronic_signature', signature_authentication_mode: 'otp_email', fields: [{ type: 'signature', document_id: document, ...place }]
        });
      }
      await call(credentials, 'POST', path(reference, '/activate'));
    } catch (error) {
      // Nobody was told yet, unless its last answer was lost
      await this.cancel(credentials, reference).catch(() => undefined);
      throw error;
    }
    return { reference };
  },
  async getStatus(credentials, reference) {
    const { status, signers = [], decline_information: decline } = await call(credentials, 'GET', path(reference));
    const list = [];
    for (const { id } of signers) {
      const { info, status: state } = await call(credentials, 'GET', path(reference, '/signers/' + encodeURIComponent(id)));
      list.push({ email: info?.email, state: SIGNERS[state] || 'waiting', ...(decline?.signer_id === id && { reason: decline.reason }) });
    }
    return { state: STATES[status] || 'waiting', signers: list };
  },
  getFile: (credentials, reference) => download(getAddress(credentials) + path(reference, '/documents/download?version=completed&archive=false'), { headers: getHeaders(credentials) }),
  getProof: (credentials, reference) => download(getAddress(credentials) + path(reference, '/audit_trails/download'), { headers: getHeaders(credentials) }),
  async cancel(credentials, reference) {
    const { status } = await call(credentials, 'GET', path(reference));
    if (status === 'draft') {
      await request(getAddress(credentials) + path(reference), { method: 'DELETE', headers: getHeaders(credentials) });
    } else if (['ongoing', 'approval'].includes(status)) {
      await call(credentials, 'POST', path(reference, '/cancel'), { reason: 'other', custom_note: 'Canceled by the sender' });
    }
  }
};
