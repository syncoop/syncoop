import { refuse } from '../http.js';
import { LIFECYCLE } from '../lifecycle.js';
import { DOMAINS, FIELDS, checkCompany, createClient } from './api.js';

const service = { id: 'qonto', domains: DOMAINS };
const { call, download, readAll, getOrganisation } = createClient(service.id);
const DAYS = 60;

const toNumber = (amount) => Math.abs(Number(amount?.value));

export function readEvents(events) {
  const list = (events || []).filter(({ status_code: code }) => LIFECYCLE[code]).map(({ status_code: code, reason, reason_message: message, timestamp }) => ({
    code: String(code), date: new Date(timestamp), reason: [reason, message].filter(Boolean).join(' - ') || undefined
  })).sort((a, b) => a.date - b.date);
  const last = list.at(-1);
  return { state: last ? LIFECYCLE[last.code] : 'sending', ...(last?.reason && { reason: last.reason }), events: list };
}

export function readInvoice({ id, invoice_number: number, issue_date: date, due_date: duedate, is_credit_note: credit, supplier_name: supplier, issuer_name: issuer, tin_number: tin, vat_number: vatnumber, seller, iban, total_amount: total, total_tax_amount: vat }) {
  const siren = [seller?.tin, tin].map((value) => String(value ?? '').replace(/\s/g, '')).find((value) => /^\d{9}(\d{5})?$/.test(value))?.slice(0, 9);
  return {
    reference: id, number, date: new Date(date), ...(duedate && { duedate: new Date(duedate) }), credit: !!credit,
    partner: { name: seller?.name || supplier || issuer || '?', siren, vat: seller?.vat_number || vatnumber || undefined, iban: iban || undefined }, total: toNumber(total), vat: toNumber(vat) || 0
  };
}
/** The service reads an invoice after it arrived: until then the figures are missing. */
const isRead = ({ issue_date: date, invoice_number: number, total_amount: total }) => !!date && !!number && Number.isFinite(toNumber(total));

export default {
  ...service,
  kind: 'einvoice',
  data: ['invoice'],
  name: 'Qonto',
  website: 'https://qonto.com/fr',
  fields: FIELDS,
  shares: { kind: 'bankaccount', id: 'qontobank' },
  isTest: () => false,
  async check(credentials, siren) {
    checkCompany(await getOrganisation(credentials), siren);
    const { sending_status: sending, receiving_status: receiving } = await call(credentials, 'GET', '/einvoicing/settings');
    if (sending !== 'enabled' && !['enabled', 'pending_creation'].includes(receiving)) {
      throw refuse('turn on the electronic invoices in your Qonto account first');
    }
    return { test: false };
  },
  /**
   * The file is first added to the account, then sent. With the `reference` of a first try it is already there: adding it again would make another
   * invoice. The error of the second step has this reference.
   */
  async send(credentials, { id, createPDF, reference: known }) {
    let reference = known;
    if (!reference) {
      const { sending_status: sending } = await call(credentials, 'GET', '/einvoicing/settings');
      if (sending !== 'enabled') {
        throw refuse('the sending of electronic invoices is not turned on in the Qonto account');
      }
      const form = new FormData();
      form.append('client_invoices', new Blob([await createPDF()], { type: 'application/pdf' }), id + '.pdf');
      form.append('import_clients', 'true');
      reference = (await call(credentials, 'POST', '/client_invoices/bulk', form)).client_invoices?.[0]?.invoice_id;
      if (!reference) {
        throw refuse('the invoice was not added');
      }
    }
    await call(credentials, 'POST', '/client_invoices/' + encodeURIComponent(reference) + '/send_by_einvoice').catch((error) => {
      throw Object.assign(error, { reference });
    });
    return { reference };
  },
  getStatus: async (credentials, reference) => readEvents((await call(credentials, 'GET', '/client_invoices/' + encodeURIComponent(reference))).client_invoice.einvoicing_lifecycle_events),
  /** Only the electronic ones: the other documents of the account may be private. */
  async getReceived(credentials, known) {
    const from = new Date(Date.now() - DAYS * 86400000).toISOString().replace(/\.\d+Z/, 'Z');
    const list = await readAll(credentials, '/supplier_invoices', [['filter[source][]', 'e_invoicing'], ['filter[created_at_from]', from]], 'supplier_invoices');
    return list.filter((item) => item.is_einvoice && !known.includes(item.id) && isRead(item)).map(readInvoice);
  },
  /** Of a received invoice, or of a sent one with `isSent`. */
  async getPDF(credentials, reference, isSent = false) {
    const id = encodeURIComponent(reference);
    const invoice = isSent ? (await call(credentials, 'GET', '/client_invoices/' + id)).client_invoice : (await call(credentials, 'GET', '/supplier_invoices/' + id)).supplier_invoice;
    const { attachment } = await call(credentials, 'GET', '/attachments/' + encodeURIComponent(invoice.display_attachment_id || invoice.attachment_id));
    // This address is already signed: the key is not for it
    return download(attachment.url);
  },
  async refuse(credentials, reference, { code, text }) {
    await call(credentials, 'POST', '/supplier_invoices/' + encodeURIComponent(reference) + '/reject', { supplier_invoice: { declined_note: text || code, declined_reason_code: code } });
  },
  /** The service only knows that the whole invoice is paid. */
  async collect(credentials, reference, { date, complete }) {
    if (complete) {
      await call(credentials, 'POST', '/client_invoices/' + encodeURIComponent(reference) + '/mark_as_paid', { paid_at: date.toISOString().slice(0, 10) });
    }
  }
};
