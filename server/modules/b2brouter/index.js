import { createHttp, refuse } from '../http.js';

const service = { id: 'b2brouter', domains: ['b2brouter.net'] };
const { request } = createHttp(service);

/** B2Brouter, registered platform: https://developer.b2brouter.net */
const getApi = ({ test }) => (test ? 'https://api-staging.b2brouter.net' : 'https://api.b2brouter.net');
const VERSION = '2026-06-26';
const PAGE = 100;
const PAGES = 10;
const DAYS = 60;
const STATES = {
  new: 'sending', sending: 'sending', issued: 'sent', sent: 'sent', downloaded: 'delivered', registered: 'delivered', read: 'delivered', received: 'delivered', accepted: 'accepted', allegedly_paid: 'accepted', paid: 'accepted', closed: 'accepted',
  annotated: 'disputed', refused: 'refused', rejected: 'rejected', error: 'rejected', invalid: 'rejected'
};

async function call(credentials, method, path, body = undefined, type = 'application/json') {
  const response = await request(getApi(credentials) + path, {
    method, headers: { 'X-B2B-API-Key': credentials.key, 'X-B2B-API-Version': VERSION, Accept: type === 'application/json' || method !== 'GET' ? 'application/json' : type, ...(body && { 'Content-Type': type }) },
    ...(body && { body: type === 'application/json' ? JSON.stringify(body) : body })
  });
  if (!response.ok) {
    const answer = await response.json().catch(() => ({}));
    const errors = [answer.errors, answer.error, answer.invoice?.errors, answer.message].flat().filter(Boolean).map((error) => (typeof error === 'string' ? error : error.message || error.code || JSON.stringify(error)));
    throw refuse(errors.join(' - ') || response.status);
  }
  return response;
}

const read = async (response) => (await response).json();
const toText = (value) => (typeof value === 'string' ? value : value?.description || value?.message || value?.text || value?.code);

export function readState({ state, state_reasons: reasons, refuse_reason: refusal, error_message: message, errors, state_updated_at: date, updated_at: updated }) {
  const reason = [refusal, ...(reasons || []).map(toText), message, ...(errors || []).map(toText)].filter(Boolean).join(' - ');
  return { state: STATES[state] || 'sending', ...(reason && { reason }), events: [{ code: state, date: new Date(date || updated || Date.now()), ...(reason && { reason }) }] };
}

export function readInvoice({ id, number, series_code: series, date, due_date: duedate, is_credit_note: credit, contact, contact_iban: iban, total, subtotal }) {
  return {
    reference: String(id), number: [series, number].filter(Boolean).join(''), date: new Date(date), ...(duedate && { duedate: new Date(duedate) }), credit: !!credit,
    partner: { name: contact?.name || '?', siren: contact?.cin_value, vat: contact?.tin_value, iban }, total: Math.abs(Number(total)), vat: Math.abs(Math.round((Number(total) - Number(subtotal)) * 100) / 100)
  };
}

export default {
  ...service,
  kind: 'einvoice',
  data: ['invoice'],
  name: 'B2Brouter',
  website: 'https://www.b2brouter.net/fr/',
  fields: [{ key: 'key', secret: true }, { key: 'account' }],
  async check(credentials) {
    await call(credentials, 'GET', '/accounts/' + encodeURIComponent(credentials.account));
  },
  async send(credentials, { xml }) {
    const { invoice } = await read(call(credentials, 'POST', '/accounts/' + encodeURIComponent(credentials.account) + '/invoices/import?issued=true&send_after_import=true', xml, 'application/octet-stream'));
    return { reference: String(invoice.id), ...readState(invoice) };
  },
  getStatus: async (credentials, reference) => readState((await read(call(credentials, 'GET', '/invoices/' + encodeURIComponent(reference)))).invoice),
  async getReceived(credentials, known) {
    const from = new Date(Date.now() - DAYS * 86400000).toISOString().slice(0, 10);
    const list = [];
    for (let page = 0; page < PAGES; ++page) {
      const { invoices = [], meta, total_count: total = meta?.total_count } = await read(call(credentials, 'GET', '/accounts/' + encodeURIComponent(credentials.account) + '/invoices?type=ReceivedInvoice&updated_at_from=' + from + '&limit=' + PAGE + '&offset=' + page * PAGE));
      for (const { id } of invoices.filter((item) => !known.includes(String(item.id)))) {
        list.push(readInvoice((await read(call(credentials, 'GET', '/invoices/' + id))).invoice));
      }
      if (invoices.length < PAGE || (page + 1) * PAGE >= total) {
        break;
      }
    }
    return list;
  },
  getPDF: async (credentials, reference) => Buffer.from(await (await call(credentials, 'GET', '/invoices/' + encodeURIComponent(reference) + '/as/pdf.invoice', undefined, 'application/pdf')).arrayBuffer()),
  async refuse(credentials, reference, { code, text }) {
    await call(credentials, 'POST', '/invoices/' + encodeURIComponent(reference) + '/mark_as', { state: 'refused', reason_code: code, reason: text || code });
  },
  async collect(credentials, reference, { amount, date }) {
    await call(credentials, 'POST', '/accounts/' + encodeURIComponent(credentials.account) + '/payments', { payment: { invoice_id: Number(reference), amount, date: date.toISOString().slice(0, 10) } });
  }
};
