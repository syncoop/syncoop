import { createHttp, refuse } from '../http.js';

const service = { id: 'superpdp', domains: ['superpdp.tech'] };
const { request } = createHttp(service);

/** SUPER PDP, registered platform: https://www.superpdp.tech/openapi/ */
const API = 'https://api.superpdp.tech';
const PAGE = 100;
const PAGES = 10;
const STATES = {
  'api:uploaded': 'sending', 'api:validated': 'sending', 'fr:200': 'sent', 'fr:201': 'sent', 'api:sent': 'sent', 'fr:202': 'delivered', 'fr:203': 'delivered', 'fr:204': 'delivered', 'api:received': 'delivered', 'api:acknowledged': 'delivered',
  'api:accepted': 'accepted', 'fr:205': 'accepted', 'fr:209': 'accepted', 'fr:211': 'accepted', 'fr:212': 'accepted', 'fr:206': 'disputed', 'fr:207': 'disputed', 'fr:208': 'disputed', 'fr:210': 'refused',
  'fr:213': 'rejected', 'fr:501': 'rejected', 'api:invalid': 'rejected', 'api:rejected': 'rejected'
};

async function getToken({ client, secret }) {
  const response = await request(API + '/oauth2/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'client_credentials', client_id: client, client_secret: secret }) });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || !answer.access_token) {
    throw refuse(answer.error_description || answer.message || response.status);
  }
  return answer.access_token;
}

async function call(credentials, method, path, body = undefined, type = 'application/json') {
  const response = await request(API + '/v1.beta' + path, {
    method, headers: { Authorization: 'Bearer ' + await getToken(credentials), ...(body && { 'Content-Type': type }) }, ...(body && { body: type === 'application/json' ? JSON.stringify(body) : body })
  });
  if (!response.ok) {
    const answer = await response.json().catch(() => ({}));
    throw refuse(answer.message || response.status);
  }
  return response;
}

const read = async (response) => (await response).json();

export function readEvents(events) {
  const list = [...(events || [])].sort((a, b) => a.id - b.id).filter(({ status_code: code }) => STATES[code]);
  const getReason = ({ status_text: text, data, details }) => [data?.reason, ...(details || []).flatMap(({ reason, notes }) => [reason, ...(notes || []).flatMap(({ contents }) => (contents || []).map(({ content }) => content))])].filter((item) => typeof item === 'string' && item).join(' - ') || text;
  const last = list.at(-1);
  return {
    state: last ? STATES[last.status_code] : 'sending', ...(last && { reason: getReason(last) }),
    events: list.map((event) => ({ code: event.status_code, date: new Date(event.created_at), reason: getReason(event) }))
  };
}

export function readInvoice({ id, en_invoice: { number, issue_date: date, payment_due_date: duedate, type_code: type, seller, totals, payment_instructions: payment } }) {
  return {
    reference: String(id), number, date: new Date(date), ...(duedate && { duedate: new Date(duedate) }), credit: ['381', '396', '261', '502', '503'].includes(String(type)),
    partner: {
      name: seller?.name || '?', siren: seller?.legal_registration_identifier?.value, vat: seller?.vat_identifier, iban: payment?.credit_transfers?.[0]?.payment_account_identifier?.value
    },
    total: Number(totals.total_with_vat), vat: Number(totals.total_vat_amount?.value || 0)
  };
}

export default {
  ...service,
  kind: 'einvoice',
  data: ['invoice'],
  name: 'SUPER PDP',
  website: 'https://www.superpdp.tech',
  fields: [{ key: 'client' }, { key: 'secret', secret: true }],
  isTest: ({ test }) => test,
  async check(credentials, siren) {
    const company = await read(call(credentials, 'GET', '/companies/me'));
    const test = company.env !== 'production';
    if (!test && siren && String(company.number).slice(0, 9) !== siren) {
      throw refuse('SIREN ' + company.number);
    }
    return { test };
  },
  async send(credentials, { id, xml }) {
    const { id: reference } = await read(call(credentials, 'POST', '/invoices?external_id=' + encodeURIComponent(id), xml, 'application/xml'));
    return { reference: String(reference) };
  },
  getStatus: async (credentials, reference) => readEvents((await read(call(credentials, 'GET', '/invoices/' + encodeURIComponent(reference)))).events),
  /** The received ones, after the last known one. */
  async getReceived(credentials, known) {
    const list = [];
    let last = Math.max(0, ...known.map(Number));
    for (let page = 0; page < PAGES; ++page) {
      const { data = [], has_after: more } = await read(call(credentials, 'GET', '/invoices?direction=in&order=asc&limit=' + PAGE + (last ? '&starting_after_id=' + last : '') + '&expand[]=en_invoice&expand[]=en_invoice.seller&expand[]=en_invoice.payment_instructions'));
      list.push(...data.filter((item) => item.en_invoice).map(readInvoice));
      last = data.at(-1)?.id;
      if (!more || !last) {
        break;
      }
    }
    return list;
  },
  getPDF: async (credentials, reference) => Buffer.from(await (await call(credentials, 'GET', '/invoices/' + encodeURIComponent(reference) + '?format=factur-x')).arrayBuffer()),
  async refuse(credentials, reference, { code, text }) {
    await call(credentials, 'POST', '/invoice_events', { invoice_id: Number(reference), status_code: 'fr:210', details: [{ reason: code, notes: [{ contents: [{ content: text || code }] }] }] });
  },
  /** The VAT of a rent is due when it is paid: the platform tells the administration. */
  async collect(credentials, reference, { amount, date, rate }) {
    await call(credentials, 'POST', '/invoice_events', {
      invoice_id: Number(reference), status_code: 'fr:212', details: [{ reported_data: [{ type_code: 'MEN', amount: amount.toFixed(2), currency_code: 'EUR', date: date.toISOString().slice(0, 10), value_percent: rate.toFixed(2) }] }]
    });
  }
};
