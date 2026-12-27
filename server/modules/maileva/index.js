import { RuleError } from '../../services/errors.js';
import { getName, toLines } from '../../services/mail/address.js';
import { createHttp, refuse } from '../http.js';

/** Maileva (La Poste), registered letters on paper: https://www.maileva.com/catalogue-api/envoi-et-suivi-de-maileva-lrel/ */
const service = { id: 'maileva', domains: ['maileva.com', 'maileva.net'] };
const { request, download } = createHttp(service);
const LINE = 38;
const COUNTRIES = ['FR', 'MC', 'RE', 'YT', 'MQ', 'GP', 'MF', 'BL', 'GF'];
const getHost = ({ test }) => (test ? 'https://api.sandbox.maileva.net' : 'https://api.maileva.com');

async function getToken(credentials) {
  const { username, password, client, secret } = credentials;
  const response = await request(getHost(credentials) + '/authentication/oauth2/token', {
    method: 'POST', body: new URLSearchParams({ grant_type: 'password', username, password, client_id: client, client_secret: secret })
  });
  const { access_token: token, error_description: reason, error } = await response.json().catch(() => ({}));
  if (!token) {
    throw refuse(reason || error || response.status);
  }
  return token;
}

async function open(credentials) {
  const headers = { Authorization: 'Bearer ' + await getToken(credentials) };
  const base = getHost(credentials) + '/registered_mail/v4';
  return {
    base, headers,
    async call(method, path, body = undefined) {
      const isForm = body instanceof FormData;
      const response = await request(base + path, { method, headers: { ...headers, Accept: 'application/json', ...(body && !isForm && { 'Content-Type': 'application/json' }) }, ...(body && { body: isForm ? body : JSON.stringify(body) }) });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) {
        const [reason = answer] = answer.errors || [];
        throw refuse(reason.message || reason.code || response.status);
      }
      return answer;
    }
  };
}

/** Lines of a French address: company, name, complement, street, place, city. */
export function getLines(person, prefix = '') {
  const { company, firstname, lastname, name, address } = person;
  const [street, place] = toLines(address.street, LINE, 2);
  const lines = { 1: company || (lastname ? '' : name), 2: company ? '' : getName({ firstname, lastname }), 4: street, 5: place, 6: address.postalcode + ' ' + address.city };
  return Object.fromEntries(Object.entries(lines).filter(([, line]) => line).map(([number, line]) => [prefix + 'address_line_' + number, toLines(line, LINE, 1)[0]]));
}

const REASONS = { N03: 'unclaimed', N05: 'refused' };

export function readRecipient(recipient) {
  const events = [];
  const add = (state, date) => date && !events.some((event) => event.state === state) && events.push({ state, date: new Date(date) });
  add('deposited', recipient.deposit_proof_date);
  for (const { category, date } of recipient.main_delivery_statuses || []) {
    if (category === 'FIRST_PRESENTATION') {
      add('presented', date);
    } else if (category === 'DELIVERED') {
      add('received', date);
    } else if (category === 'UNDELIVERED') {
      add(REASONS[recipient.undelivered_mail_reason] || 'undeliverable', date);
    }
  }
  const price = Number(recipient.postage_price);
  return {
    events, proofs: [...(recipient.deposit_proof_date ? [{ type: 'deposit' }] : []), ...(recipient.acknowledgement_of_receipt_date ? [{ type: 'reception' }] : [])],
    ...(recipient.registered_number && { number: recipient.registered_number }), ...(recipient.postage_price && Number.isFinite(price) && { price }),
    ...(['REJECTED', 'SENDING_REJECTED'].includes(recipient.status) && { failed: recipient.status_detail || recipient.status }), ...(recipient.status === 'CANCELED' && { canceled: true })
  };
}

export default {
  ...service,
  kind: 'letters',
  data: ['identity', 'address', 'letter'],
  name: 'Maileva (La Poste)',
  website: 'https://www.maileva.com',
  methods: ['registered'],
  qualified: false,
  fields: [{ key: 'username' }, { key: 'password', secret: true }, { key: 'client' }, { key: 'secret', secret: true }],
  async check(credentials) {
    await getToken(credentials);
  },
  async send(credentials, { id, sender, recipient, subject, file, filename }) {
    if (!COUNTRIES.includes(recipient.address.country)) {
      throw new RuleError('mail_country', 'This provider only sends letters to France and Monaco.');
    }
    const lines = getLines(recipient);
    const senderlines = getLines(sender, 'sender_');
    const { call } = await open(credentials);
    const { id: sending } = await call('POST', '/sendings', { name: subject.slice(0, 100), custom_id: id, acknowledgement_of_receipt: true, color_printing: false, optional_address_sheet: true, notification_email: sender.email, ...senderlines, sender_country_code: sender.address.country });
    const body = new FormData();
    body.append('document', new Blob([file], { type: 'application/pdf' }), filename);
    body.append('metadata', new Blob([JSON.stringify({ priority: 1, name: filename })], { type: 'application/json' }));
    await call('POST', '/sendings/' + sending + '/documents', body);
    const { id: person } = await call('POST', '/sendings/' + sending + '/recipients', { ...lines, custom_id: id, country_code: recipient.address.country });
    // Until then it is only a draft, which costs nothing
    await call('POST', '/sendings/' + sending + '/submit');
    return { reference: sending + '/' + person, events: [], proofs: [] };
  },
  async getStatus(credentials, reference) {
    const [sending, person] = reference.split('/').map(encodeURIComponent);
    return readRecipient(await (await open(credentials)).call('GET', '/sendings/' + sending + '/recipients/' + person));
  },
  async getProof(credentials, { type }, reference) {
    const [sending, person] = reference.split('/').map(encodeURIComponent);
    const { base, headers } = await open(credentials);
    return download(base + '/sendings/' + sending + '/recipients/' + person + (type === 'deposit' ? '/download_deposit_proof' : '/download_acknowledgement_of_receipt'), { headers: { ...headers, Accept: 'application/pdf, */*' } });
  }
};
