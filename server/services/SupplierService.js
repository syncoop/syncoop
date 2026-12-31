import * as expenses from '../db/expenses.js';
import { contracts, logentries, matters, suppliers } from '../db/management.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { isIban, cleanIban } from './bankformats.js';
import { prepareBic } from './bic.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { checkReferences } from './places.js';
import { addDays, addMonths, getToday, toDay } from './scirules.js';

const ALERT_DAYS = 60;
const INSURANCE_DAYS = 30;
const isSame = (a, b) => String(a) === String(b);
const simplify = (value) => String(value ?? '').normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();

/** Same company: the SIREN number when both have it, otherwise the name. */
export const isSupplier = (supplier, { siren, supplier: name } = {}) => (supplier.siren && siren ? supplier.siren === siren : !!name && simplify(supplier.name) === simplify(name));

/** Next end of a contract, and the last day to stop it. A contract which is renewed by itself gets new periods. */
export function getContractDates({ enddate, renewal, notice, ended }, today = getToday()) {
  if (ended) {
    return { end: toDay(ended), over: toDay(ended) < today };
  }
  if (!enddate) {
    return { over: false };
  }
  let end = toDay(enddate);
  if (!renewal) {
    return { end, over: end < today };
  }
  // Too late to stop the current period: the next one counts
  for (let n = 1; addMonths(end, -notice) < today; n++) {
    end = addMonths(enddate, n * renewal);
  }
  return { end, cancelbefore: addMonths(end, -notice), over: false };
}

/** Suppliers of a condominium or an SCI, and their contracts. */
export default class SupplierService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** What was invoiced, by supplier: only what has an invoice says from whom it is. */
  async getInvoices(condo) {
    const items = condo.type === 'sci' ? await sci.operations.getAll(condo._id, { state: 'confirmed', invoice: { $exists: true } }) : (await expenses.getAll(condo._id)).filter(({ invoice }) => invoice);
    return items.map(({ invoice, amount, date, fromdate, category }) => ({ invoice, amount, date: date || fromdate, category }));
  }

  /** With the ones found in the invoices, which are not in the list yet. */
  async getAll(condo) {
    const list = await suppliers.getAll(condo._id, {}, { name: 1 });
    const invoices = await this.getInvoices(condo);
    const from = addMonths(getToday(), -12);
    const proposals = new Map();
    for (const { invoice } of invoices.filter(({ invoice }) => invoice.supplier && !list.some((supplier) => isSupplier(supplier, invoice)))) {
      proposals.set(invoice.siren || simplify(invoice.supplier), { name: invoice.supplier, ...(invoice.siren && { siren: invoice.siren }) });
    }
    return {
      suppliers: list.map((supplier) => {
        const own = invoices.filter(({ invoice, date }) => isSupplier(supplier, invoice) && date >= from);
        return { ...supplier, spent: roundAmount(own.reduce((total, { amount }) => total + amount, 0)), invoices: own.length };
      }),
      contracts: (await contracts.getAll(condo._id, {}, { label: 1 })).map((contract) => ({ ...contract, ...getContractDates(contract) })),
      proposals: [...proposals.values()]
    };
  }

  async save(condo, values, supplierid = undefined) {
    const iban = values.iban && cleanIban(values.iban);
    if (values.iban && !isIban(iban)) {
      throw new RuleError('iban', 'The IBAN is not valid.');
    }
    const supplier = { ...values, iban, bic: iban ? prepareBic(values.bic) : undefined, siren: values.siren && String(values.siren).replace(/\s/g, ''), condo: condo._id };
    return supplierid ? suppliers.update(condo._id, sci.toId(supplierid), supplier) : suppliers.create(supplier);
  }

  async remove(condo, supplierid) {
    const supplier = sci.toId(supplierid);
    for (const store of [contracts, matters, logentries]) {
      if (await store.count(condo._id, store === matters ? { $or: [{ supplier }, { 'quotes.supplier': supplier }] } : { supplier }) > 0) {
        throw new RuleError('supplier_used', 'This supplier has a contract, an intervention or a line of the maintenance log.');
      }
    }
    return suppliers.remove(condo._id, { _id: supplier });
  }

  async saveContract(condo, values, contractid = undefined) {
    await checkReferences(this.container, condo, values, { supplier: suppliers });
    const contract = contracts.validate({ renewal: 0, notice: 0, ...values, condo: condo._id });
    if (contract.enddate && contract.enddate < contract.startdate) {
      throw new InvalidRequestError('The end is before the start.');
    }
    return contractid ? contracts.update(condo._id, sci.toId(contractid), contract) : contracts.create(contract);
  }

  removeContract(condo, contractid) {
    return contracts.remove(condo._id, { _id: sci.toId(contractid) });
  }

  /** Dates to know about: the last day to stop a contract, and the end of the insurance of a supplier. */
  async getDates(condo) {
    const list = await suppliers.getAll(condo._id);
    const running = (await contracts.getAll(condo._id)).map((contract) => ({ ...contract, ...getContractDates(contract) })).filter(({ over, end }) => !over && end);
    return [
      ...running.map(({ _id, label, supplier, end, cancelbefore }) => ({ type: 'contract', target: _id, label: [list.find((item) => isSame(item._id, supplier))?.name, label].filter(Boolean).join(' - '), date: cancelbefore || end })),
      ...list.filter(({ insurance }) => insurance?.until).map(({ _id, name, insurance }) => ({ type: 'supplier_insurance', target: _id, label: name, date: toDay(insurance.until) }))
    ];
  }

  async getSuggestions(condo) {
    const today = getToday();
    return (await this.getDates(condo)).filter(({ type, date }) => date <= addDays(today, type === 'contract' ? ALERT_DAYS : INSURANCE_DAYS));
  }

  forgetDocument(condoid, docid) {
    return contracts.collection.updateAll({ condo: sci.toId(condoid), document: sci.toId(docid) }, { $unset: { document: '' } });
  }
}
