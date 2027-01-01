import { Connectors } from './connectors.js';
import config from '../config.js';
import { getSettings } from '../modules/settings.js';
import { bankaccounts } from '../db/bank.js';
import { einvoices } from '../db/connectors.js';
import * as expenses from '../db/expenses.js';
import * as sci from '../db/sci.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { readElectronic } from './invoice/electronic.js';
import { checkImage, getType } from './invoice/image.js';
import { usePDF } from './invoice/pdf.js';
import localReader from './invoice/local.js';
import { getLeft, reserve } from './quota.js';

const MAX_PAGES = 20; // Sent to an external reader, which is paid by page
const MIME = { png: 'image/png', jpeg: 'image/jpeg' };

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
    const modules = this.container.get('module');
    const external = modules.getNames('invoice');
    if (name !== 'local' && (!external.includes(name) || (!key && !modules.find('invoice', name).private))) {
      throw new Error('INVOICE_READER is one of: ' + ['local', ...external].join(', ') + '. An external one needs INVOICE_READER_KEY, see .env.example.');
    }
  }

  /* ---- Reading ---- */

  /** The external reader that this condominium or SCI can use, if there is one. */
  async getExternal(condo) {
    const reader = await this.container.get('module').getFirst('invoice');
    if (!reader) return;
    const settings = getSettings(reader.id);
    if (settings.plan && !await this.container.get('plan').isActive(condo)) return;
    if (!reader.aiProvider || settings.key) return reader;
    const accounts = await new Connectors('aiprovider', this.container).availableAccounts(condo.hoa);
    const account = accounts.find(item => item.module.id === reader.aiProvider);
    if (account) return { ...reader, credentials: account.credentials };
  }

  /** Documents sent to the external reader: one count for each entity, and one for everybody. */
  getCounters({ _id }, reader) {
    const { limit, total } = getSettings(reader.id);
    return [['invoices ' + _id, limit], ['invoices', total]];
  }

  async getSettings(condo) {
    const external = await this.getExternal(condo);
    if (!external) {
      return {};
    }
    return { external: { name: external.name, company: external.company, left: await getLeft(this.getCounters(condo, external)) } };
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
      } else if (!await reserve(this.getCounters(condo, external))) {
        notice = 'limit';
      } else {
        try {
          result = await external.read(document, own, external.credentials ? await external.credentials() : getSettings(external.id));
        } catch (error) {
          this.logger.warn('The external reader of invoices failed: ' + error.message);
          notice = 'failed';
        }
      }
    }
    result ??= await localReader.read(document, own);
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
    await sci.buildings.collection.updateAll({ condo: query.condo, documents: query.document }, { $pull: { documents: query.document } });
  }
}
