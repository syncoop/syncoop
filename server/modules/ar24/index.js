import { createCipheriv, createDecipheriv, createHash } from 'node:crypto';
import { RuleError } from '../../services/errors.js';
import { createHttp, isHost, refuse } from '../http.js';

/** AR24, qualified electronic registered letters: https://developers.ar24.fr/doc/ */
const SANDBOX = 'https://sandbox.ar24.fr/api';
const service = { id: 'ar24', domains: ['ar24.fr'] };
const { request, download } = createHttp(service);

const hex = (text) => createHash('sha256').update(text).digest('hex');
const getVector = (key) => hex(hex(key)).slice(0, 16);

/** Current time in France, as the API expects it. */
export const getDate = (date = new Date()) => date.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' });

export function getSignature(key, date) {
  const cipher = createCipheriv('aes-256-cbc', hex(key).slice(0, 32), getVector(key));
  return cipher.update(date, 'utf8', 'base64') + cipher.final('base64');
}

/** The answers are encrypted with the date of the request, except the errors. */
export function readAnswer(key, date, text) {
  let content = text.trim();
  try {
    const plain = JSON.parse(content);
    if (typeof plain !== 'string') {
      return plain;
    }
    content = plain;
  } catch {
    // Encrypted
  }
  try {
    const decipher = createDecipheriv('aes-256-cbc', hex(date + key).slice(0, 32), getVector(key));
    return JSON.parse(decipher.update(content, 'base64', 'utf8') + decipher.final('utf8'));
  } catch {
    throw refuse('unknown answer');
  }
}

const getAddress = ({ test, address }) => (test ? SANDBOX : String(address).replace(/\/+$/, ''));

async function call(credentials, method, path, values = {}, file = undefined) {
  const date = getDate();
  const fields = { ...values, token: credentials.token, date };
  const body = new FormData();
  Object.entries(fields).forEach(([key, value]) => body.append(key, String(value)));
  if (file) {
    body.append('file', new Blob([file], { type: 'application/pdf' }), values.file_name);
  }
  const url = getAddress(credentials) + path + (method === 'GET' ? '?' + new URLSearchParams(fields) : '');
  const response = await request(url, { method, headers: { signature: getSignature(credentials.key, date) }, ...(method !== 'GET' && { body }) });
  const answer = readAnswer(credentials.key, date, await response.text());
  if (answer?.status !== 'SUCCESS') {
    throw refuse(answer?.slug || answer?.message || answer?.status || response.status);
  }
  return answer.result ?? {};
}

/** The dates are given in the time of France. */
export function toDate(value) {
  const time = value ? Date.parse(String(value).replace(' ', 'T') + 'Z') : NaN;
  if (Number.isNaN(time)) {
    return undefined;
  }
  const offset = Date.parse(getDate(new Date(time)).replace(' ', 'T') + 'Z') - time;
  return new Date(time - offset);
}

/** What happened, from the dates rather than from the state, whose values are not all documented. */
export function readMail(mail) {
  const events = [
    ['presented', toDate(mail.ts_ev_date)], ['received', toDate(mail.view_date)], ['refused', toDate(mail.refused_date)], ['unclaimed', toDate(mail.negligence_date)], ['undeliverable', toDate(mail.ts_bc_date)]
  ].filter(([, date]) => date).map(([state, date]) => ({ state, date }));
  const proofs = [['deposit', mail.proof_ev_url], ['reception', mail.proof_ar_url], ['refusal', mail.proof_rf_url], ['unclaimed', mail.proof_ng_url], ['undeliverable', mail.proof_bc_url]]
    .filter(([type, url]) => url && (type === 'deposit' || events.some(({ state }) => ({ received: 'reception', refused: 'refusal' })[state] === type || state === type))).map(([type, url]) => ({ type, url }));
  const price = Number(mail.price_ht);
  return { events, proofs, ...(mail.price_ht !== undefined && Number.isFinite(price) && { price }), ...(mail.status === 'to_valid' && { waiting: true }) };
}

export default {
  ...service,
  kind: 'letters',
  data: ['identity', 'email', 'letter'],
  name: 'AR24',
  website: 'https://www.ar24.fr',
  methods: ['electronic'],
  qualified: true,
  code: true, // One-time code of the sender, for each group of letters
  fields: [{ key: 'token', secret: true }, { key: 'key', secret: true }, { key: 'user' }, { key: 'address', live: true }],
  checkFields({ test, address }) {
    if (!test && !isHost(address, service.domains)) {
      throw new RuleError('mail_address_provider', 'The address is not the one of this provider.');
    }
  },
  async check(credentials) {
    await call(credentials, 'GET', '/user', { id_user: credentials.user });
  },
  async authorize(credentials, code) {
    const { hash } = await call(credentials, 'POST', '/user/auth_otp', { id_user: credentials.user, otp: code });
    if (!hash) {
      throw refuse('authentication');
    }
    return hash;
  },
  async send(credentials, { recipient, subject, id, file, filename, auth }) {
    const { file_id: attachment } = await call(credentials, 'POST', '/attachment', { id_user: credentials.user, file_name: filename }, file);
    const mail = await call(credentials, 'POST', '/mail', {
      id_user: credentials.user, to_email: recipient.email, dest_statut: recipient.company ? 'professionnel' : 'particulier', eidas: 1, content: subject, ref_dossier: id, 'attachment[0]': attachment, auth_otp_hash: auth,
      ...(recipient.company ? { to_company: recipient.company } : { to_firstname: recipient.firstname, to_lastname: recipient.lastname })
    });
    return { reference: String(mail.id), number: String(mail.id), ...readMail(mail) };
  },
  getStatus: async (credentials, reference) => readMail(await call(credentials, 'GET', '/mail', { id: reference })),
  getProof: (credentials, { url }) => download(url)
};
