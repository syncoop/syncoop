import config from '../config.js';
import db from '../db/connection.js';
import { bankaccounts } from '../db/bank.js';
import { einvoices } from '../db/connectors.js';
import * as expenses from '../db/expenses.js';
import * as sci from '../db/sci.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { readElectronic } from './invoice/electronic.js';
import { checkImage, getType } from './invoice/image.js';
import { usePDF } from './invoice/pdf.js';
import { readers } from './invoice/readers.js';

const DUPLICATE_KEY = 11000;
const MAX_PAGES = 20; // Sent to an external reader, which is paid by page
const DAY = 86400000;
const MIME = { png: 'image/png', jpeg: 'image/jpeg' };

/** Documents sent to the external reader: one count for each month and entity, and one for everybody. */
const reads = db.get('invoicereads');
reads.createIndex({ date: 1 }, { expireAfterSeconds: 100 * DAY / 1000 });

const simplify = (value) => String(value ?? '').normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase().replace(/^0+/, '');
const toDay = (value) => value && new Date(value).toISOString().slice(0, 10);

/**
 * Invoices of the suppliers, as PDF files or photos. What is read is only a proposal: nothing is saved before a manager checked it.
 */
export default class InvoiceService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    const { name, key } = config.invoiceReader;
    if (!Object.hasOwn(readers, name) || (readers[name].external && !key)) {
      throw new Error('INVOICE_READER is one of: ' + Object.keys(readers).join(', ') + '. An external one needs INVOICE_READER_KEY, see .env.example.');
    }
  }

  /* ---- Reading ---- */

  /** The external reader that this condominium or SCI can use, if there is one. */
  async getExternal(condo) {
    const reader = readers[config.invoiceReader.name];
    return reader.external && (!config.invoiceReader.plan || await this.container.get('plan').isActive(condo)) ? reader : undefined;
  }

  getCounters({ _id }) {
    const { limit, total } = config.invoiceReader;
    const month = new Date().toISOString().slice(0, 7);
    return [[month + ' ' + _id, limit], [month, total]];
  }

  async getSettings(condo) {
    const external = await this.getExternal(condo);
    if (!external) {
      return {};
    }
    const left = await Promise.all(this.getCounters(condo).map(async ([_id, max]) => max - ((await reads.findOne({ _id }))?.count || 0)));
    return { external: { name: external.name, company: external.company, left: Math.max(0, Math.min(...left)) } };
  }

  /** Count a document before it is sent, only when the limits of the month allow it. */
  async reserve(condo) {
    const done = [];
    for (const [_id, max] of this.getCounters(condo)) {
      try {
        if (max <= 0) {
          throw Object.assign(new Error('No document is allowed.'), { code: DUPLICATE_KEY });
        }
        // Over the limit, nothing is found and the same identifier cannot be added again
        await reads.update({ _id, count: { $lt: max } }, { $inc: { count: 1 }, $setOnInsert: { date: new Date() } }, { upsert: true });
        done.push(_id);
      } catch (error) {
        await Promise.all(done.map((counter) => reads.update({ _id: counter }, { $inc: { count: -1 } })));
        if (error.code !== DUPLICATE_KEY) {
          throw error;
        }
        return false;
      }
    }
    return true;
  }

  async getOwn(condo) {
    return {
      names: [condo.name], siren: (condo.type === 'sci' ? condo.company?.siren : condo.siren) || undefined, ibans: (await bankaccounts.getAll(condo._id)).map(({ iban }) => iban).filter(Boolean)
    };
  }

  checkType(content) {
    const type = getType(content);
    if (!type) {
      throw new RuleError('invoice_type', 'Only the PDF files and the JPEG or PNG photos are accepted.');
    }
    if (type !== 'pdf') {
      checkImage(content);
    }
    return type;
  }

  /**
   * Fields of an invoice: from its electronic data, then with the external reader when there is one, otherwise on this server.
   * @param {boolean} local never use the external reader
   */
  async read(condo, content, { local = false } = {}) {
    const type = this.checkType(content);
    const document = { content, type };
    const own = await this.getOwn(condo);
    let result;
    let notice;
    let pages = 1;
    if (type === 'pdf') {
      const fields = await usePDF(content, (pdf) => {
        pages = pdf.numPages;
        return readElectronic(pdf, own);
      });
      result = fields && { source: 'electronic', fields };
    }
    const external = result || local ? undefined : await this.getExternal(condo);
    if (external) {
      if (pages > MAX_PAGES) {
        notice = 'pages';
      } else if (!await this.reserve(condo)) {
        notice = 'limit';
      } else {
        try {
          result = await external.read(document, own, config.invoiceReader);
        } catch (error) {
          this.logger.warn('The external reader of invoices failed: ' + error.message);
          notice = 'failed';
        }
      }
    }
    result ??= await readers.local.read(document, own);
    const { missing, ...fields } = result.fields;
    return { source: result.source, ...(notice && { notice }), fields, missing, ...await this.compare(condo, fields) };
  }

  /* ---- What is already known ---- */

  /** The invoices which look like this one, and the category used the last time for this supplier. */
  async compare(condo, { supplier, siren, number, date, duedate, total }) {
    const isCompany = condo.type === 'sci';
    const items = isCompany
      ? (await sci.operations.getAll(condo._id, { state: { $ne: 'dismissed' } })).map((item) => ({ ...item, type: 'operation' }))
      : (await expenses.getAll(condo._id)).map((item) => ({ ...item, type: 'expense', date: item.fromdate }));
    const waiting = (await einvoices.getAll(condo._id, { direction: 'in', state: 'received', test: false }))
      .map(({ _id, number: reference, partner, date: day, total: amount }) => ({ _id, type: 'einvoice', label: partner.name + ' - ' + reference, date: day, amount, invoice: { number: reference, siren: partner.siren, supplier: partner.name } }));
    const isSupplier = (other) => (siren && other?.siren ? other.siren === siren : !!supplier && simplify(other?.supplier) === simplify(supplier));
    const days = [date, duedate].filter(Boolean).map(toDay);
    const isSame = ({ invoice, date: day, amount }) => {
      if (number && invoice?.number) {
        return simplify(invoice.number) === simplify(number) && isSupplier(invoice);
      }
      return total !== undefined && amount === total && days.some((value) => value === toDay(day) || value === toDay(invoice?.date));
    };
    const last = items.filter(({ invoice }) => isSupplier(invoice)).sort((a, b) => a.date - b.date).at(-1);
    return {
      duplicates: [...items, ...waiting].filter(isSame).slice(0, 5).map(({ _id, type, label, date: day, amount }) => ({ _id, type, label, date: day, amount })),
      ...(last && { category: last.category })
    };
  }

  /* ---- Document ---- */

  /** Keep the file of an invoice, only for the managers. A photo becomes a PDF, like the other documents. */
  async save(condo, content, name) {
    const type = this.checkType(content);
    const documents = this.container.get('document');
    const pdf = type === 'pdf' ? content : await documents.renderPDF('<body style="margin:0"><img style="display:block;max-width:100%;max-height:265mm;margin:auto" src="data:' + MIME[type] + ';base64,' + content.toString('base64') + '"></body>');
    const file = await documents.writeFile(condo._id, pdf);
    try {
      return await documents.create(condo._id, file, { name: String(name ?? '').trim().slice(0, 200) || 'Facture', filetype: 'pdf', category: 'invoices', forusers: [] });
    } catch (error) {
      await documents.removeFile(condo._id, file);
      throw error;
    }
  }

  async checkDocument(condoid, document) {
    if (document && !await this.container.get('document').getById(condoid, document, { manager: true })) {
      throw new InvalidRequestError('Unknown document.');
    }
  }

  async forgetDocument(condoid, docid) {
    const query = { condo: sci.toId(condoid), document: sci.toId(docid) };
    await expenses.forgetDocument(query);
    await sci.operations.collection.updateAll(query, { $unset: { document: '' } });
  }
}
