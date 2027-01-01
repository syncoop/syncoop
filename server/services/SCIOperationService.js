import { id } from '../db/connection.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { runAlone } from './lock.js';
import { isVatLiable } from './ownerrules.js';
import { CATEGORIES, SCI_NUMBERS } from './scichart.js';
import { SCI_REGION, addDays, addMonths, toDay } from './scirules.js';

const STORES = { property: sci.properties, lease: sci.leases, associate: sci.associates, loan: sci.loans };
const isSame = (a, b) => String(a) === String(b);
const isBetween = (date, { fromdate, todate }) => date >= toDay(fromdate) && date <= toDay(todate);

/** What goes in and out of the bank account of an SCI. The accounting entries are written from it. */
export default class SCIOperationService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /* ---- Accounts ---- */

  /** The account of the chart, or the one of a tenant or an associate below it. */
  async getNumber(condoid, code, owner = undefined) {
    const accounting = this.container.get('accounting');
    const { nclass } = SCI_NUMBERS.find((number) => number.code === code);
    if (code === '512') {
      return accounting.findAccountingNumber(SCI_REGION, nclass, '512-01', condoid);
    }
    let number = await accounting.findAccountingNumber(SCI_REGION, nclass, code);
    if (!number) {
      // The chart was extended since the creation of the first company
      await this.container.get('sci').ensureChart();
      number = await accounting.findAccountingNumber(SCI_REGION, nclass, code);
    }
    if (!owner) {
      return number;
    }
    const child = code + '-' + owner.num;
    return runAlone('number' + condoid, async () => await accounting.findAccountingNumber(SCI_REGION, nclass, child, condoid) ||
      accounting.createAccountingNumber({ label: owner.name, region: SCI_REGION, nclass, code: child, parent: number._id }, condoid));
  }

  /** The accounting year of a day. The next one is created when it does not exist yet. */
  getExercise(condoid, date) {
    return runAlone('exercise' + condoid, async () => {
      const accounting = this.container.get('accounting');
      const day = toDay(date);
      const exercises = (await accounting.getAllExercises(condoid)).filter(({ state }) => state !== 'canceled').sort((a, b) => a.fromdate - b.fromdate);
      const found = exercises.find((exercise) => isBetween(day, exercise));
      if (found?.state === 'closed') {
        throw new RuleError('sci_closed', 'The accounting year is closed.');
      }
      if (found) {
        return found;
      }
      let last = exercises.at(-1);
      if (!last || day < last.fromdate || day > addMonths(new Date(), 24)) {
        throw new RuleError('sci_noexercise', 'There is no accounting year for this date.');
      }
      while (toDay(last.todate) < day) {
        last = await this.createNextExercise(condoid, last);
      }
      return last;
    });
  }

  createNextExercise(condoid, { _id, todate }) {
    const fromdate = addDays(todate, 1);
    const end = addDays(addMonths(fromdate, 12), -1);
    return this.container.get('accounting').createExercise(condoid, { fromdate, todate: end, label: end.getUTCFullYear().toString(), previousexercise: _id }, SCI_REGION);
  }

  /** Write an entry from codes: [{ code, owner?, debit | credit }]. The empty lines are ignored. */
  async writeEntry(condoid, exercise, { label, date, type, state = 'confirmed' }, lines) {
    const splits = [];
    for (const { code, owner, number, debit, credit } of lines) {
      const amount = roundAmount((debit || 0) - (credit || 0));
      if (amount !== 0) {
        const accountnumber = number || (await this.getNumber(condoid, code, owner))._id;
        splits.push({ accountnumber, ...(amount > 0 ? { debit: amount } : { credit: -amount }) });
      }
    }
    const total = roundAmount(splits.reduce((sum, { debit = 0, credit = 0 }) => sum + debit - credit, 0));
    if (total !== 0) {
      throw new Error('The entry `' + label + '` is not balanced: ' + total);
    }
    return splits.length === 0 ? undefined : this.container.get('accounting').createEntry(condoid, exercise._id, { label, date: toDay(date), type, state, linked: true, splits });
  }

  /* ---- Operations ---- */

  getCategories(regime) {
    return Object.entries(CATEGORIES).filter(([, { hidden, regimes }]) => !hidden && (!regimes || regimes.includes(regime))).map(([key, { sign, needs, optional, recoverable, vat }]) => ({ key, sign, needs, optional, recoverable: !!recoverable, vat: !!vat }));
  }

  getAll(condoid, { year, state, lease } = {}) {
    const from = Number(year);
    return sci.operations.getAll(condoid, {
      state: ['draft', 'confirmed'].includes(state) ? state : { $ne: 'dismissed' },
      ...(from && { date: { $gte: new Date(Date.UTC(from, 0, 1)), $lt: new Date(Date.UTC(from + 1, 0, 1)) } }),
      ...(lease && { lease: id(lease.toString()) })
    }, { date: -1, _id: -1 });
  }

  async prepare(condoid, values, previous = {}) {
    const operation = sci.operations.validate({ ...values, state: values.state || 'confirmed', source: previous.source, opening: previous.opening, online: previous.online, entry: undefined, condo: condoid });
    const category = CATEGORIES[operation.category];
    if (!category || operation.state === 'dismissed') {
      throw new InvalidRequestError('Unknown category or state.');
    }
    const { company } = await this.container.get('condominium').getById(condoid);
    if (category.regimes && !category.regimes.includes(company.regime)) {
      throw new RuleError('sci_regime', 'The category is not for this tax regime.');
    }
    operation.date = toDay(operation.date);
    operation.amount = roundAmount(operation.amount);
    if (operation.category !== 'rent') {
      delete operation.payer;
    }
    // The whole building can be bought, renovated or sold at once
    if (category.needs && !operation[category.needs] && !(category.needs === 'property' && operation.key)) {
      throw new RuleError('operation_' + category.needs, 'The operation needs its ' + category.needs + '.');
    }
    // What the category does not use would change the accounts of somebody else
    ['lease', 'associate', 'loan'].filter((key) => key !== category.needs && key !== category.optional).forEach((key) => delete operation[key]);
    if (category.needs === 'loan') {
      delete operation.key;
    }
    for (const [key, store] of Object.entries(STORES)) {
      if (operation[key]) {
        const target = await store.getById(condoid, operation[key]);
        if (!target) {
          throw new InvalidRequestError('Unknown ' + key + '.');
        }
        if (target.property) {
          operation.property = target.property;
        }
        if (target.key) {
          operation.key = target.key;
        }
      }
    }
    if (operation.paidby) {
      if (operation.opening || operation.online || isSame(operation.paidby, operation.associate) || !await sci.associates.getById(condoid, operation.paidby)) {
        throw new InvalidRequestError('This person cannot pay this operation.');
      }
    }
    if (operation.key) {
      if (!await this.container.get('sharekey').getById(condoid, operation.key)) {
        throw new InvalidRequestError('Unknown share key.');
      }
      delete operation.property;
    }
    if (!category.recoverable) {
      delete operation.recoverable;
    }
    if (operation.category !== 'purchase') {
      delete operation.land;
    }
    if (operation.category !== 'loan_payment') {
      delete operation.interest;
      delete operation.insurance;
    }
    if (operation.vat && (!category.vat || !isVatLiable(company))) {
      throw new RuleError('vat_company', 'The company does not declare the VAT, or not for this category.');
    }
    const isNew = previous.state !== 'confirmed' || operation.vat > (previous.vat || 0) || operation.category !== previous.category || operation.date.getTime() !== toDay(previous.date).getTime();
    if (operation.vat && operation.state === 'confirmed' && operation.category !== 'other_income' && isNew) {
      await this.container.get('scireport').checkDeduction(condoid, operation.date);
    }
    await this.container.get('invoice').checkDocument(condoid, operation.document);
    const parts = operation.category === 'loan_payment' ? (operation.interest || 0) + (operation.insurance || 0) : Math.max(operation.recoverable || 0, operation.land || 0) + (operation.vat || 0);
    if (roundAmount(parts) > operation.amount) {
      throw new RuleError('operation_parts', 'A part is higher than the amount.');
    }
    if (operation.state === 'confirmed' && operation.date > addDays(new Date(), 1)) {
      throw new RuleError('operation_future', 'The operation is in the future.');
    }
    return operation;
  }

  async getLines(operation) {
    const { category, amount, interest = 0, insurance = 0, land = 0, vat = 0 } = operation;
    const { sign, code, needs, optional, vat: vatcode } = CATEGORIES[category];
    // What existed before the first year: its money is already in the opening balance of the bank
    const bank = { code: operation.opening ? '110' : (operation.online ? '467' : '512'), [sign > 0 ? 'debit' : 'credit']: amount };
    if (operation.paidby) {
      const { company } = await this.container.get('condominium').getById(operation.condo);
      const { num, name } = await sci.associates.getById(operation.condo, operation.paidby);
      Object.assign(bank, { code: company.regime === 'bic' ? '108' : '455', owner: { num, name } });
    }
    if (category === 'loan_payment') {
      return [{ code: '164', debit: amount - interest - insurance }, { code: '661', debit: interest }, { code: '616', debit: insurance }, bank];
    }
    if (category === 'purchase') {
      return [{ code: '211', debit: land }, { code: '213', debit: amount - land - vat }, { code: vatcode, debit: vat }, bank];
    }
    let owner;
    const kind = needs || optional;
    if (['108', '411', '455', '457'].includes(code) && operation[kind]) {
      const target = await STORES[kind].getById(operation.condo, operation[kind]);
      owner = { num: target.num, name: target.name || this.container.get('rental').getTenantName(target) };
    }
    const side = sign > 0 ? 'credit' : 'debit';
    const others = [{ code, owner, [side]: amount - vat }, ...(vat ? [{ code: vatcode, [side]: vat }] : [])];
    return sign > 0 ? [bank, ...others] : [...others, bank];
  }

  /** The entry is written first: without it, the operation is not kept. */
  async write(operation) {
    const exercise = await this.getExercise(operation.condo, operation.date);
    if (operation.state !== 'confirmed') {
      return undefined;
    }
    const entry = await this.writeEntry(operation.condo, exercise, { label: operation.label, date: operation.date, type: operation.opening ? 'opening' : 'payment' }, await this.getLines(operation));
    return entry?._id;
  }

  async create(condoid, values, opening = undefined, source = undefined) {
    const operation = await this.prepare(condoid, values, { opening, source });
    this.logger.info('Creating new operation for SCI #' + condoid);
    operation.entry = await this.write(operation);
    await this.recordSale(operation);
    return sci.operations.create(operation);
  }

  /** Paid with a provider, which transfers the money later. */
  async createOnline(condoid, values, source = undefined) {
    const count = source ? await sci.operations.count(condoid, { source: { $regex: '^' + source } }) : 0;
    const operation = await this.prepare(condoid, values, { online: true, ...(source && { source: source + ':' + (count + 1) }) });
    operation.entry = await this.write(operation);
    return sci.operations.create(operation);
  }

  async checkSource({ _id, condo, source }) {
    if (source?.startsWith('agency:')) {
      throw new RuleError('operation_agency', 'Correct this payment in the agency journal.');
    }
    if (source?.startsWith('online:')) {
      throw new RuleError('operation_online', 'This payment is refunded with its provider.');
    }
    await this.container.get('sepa').checkOperation(condo, _id);
  }

  /** The property, or all the ones of the key, and their fixed assets leave the company with the sale. */
  async recordSale(operation, previous = {}) {
    const { condo, category, state, date } = operation;
    const getProperties = async (sale) => (await this.container.get('sharekey').getDivider(condo)).getShares(sale).map(({ item }) => item);
    if (previous.category === 'sale' && previous.state === 'confirmed') {
      for (const property of await getProperties(previous)) {
        await sci.properties.unset(condo, property, 'saledate');
        for (const { _id } of await sci.assets.getAll(condo, { property, disposaldate: previous.date })) {
          await sci.assets.unset(condo, _id, 'disposaldate');
        }
      }
    }
    if (category === 'sale' && state === 'confirmed') {
      for (const property of await getProperties(operation)) {
        await sci.properties.set(condo, property, { saledate: date });
        for (const { _id } of await sci.assets.getAll(condo, { property, disposaldate: { $exists: false } })) {
          await sci.assets.set(condo, _id, { disposaldate: date });
        }
      }
    }
  }

  /** From another part of the application: only once by source, even if it was removed since. */
  async createDraft(values) {
    if (await sci.operations.collection.count({ source: values.source }) > 0) {
      return undefined;
    }
    try {
      return await sci.operations.create({ ...values, date: toDay(values.date), state: 'draft' });
    } catch (error) {
      if (error.code === 11000) {
        return undefined;
      }
      throw error;
    }
  }

  async checkOpened(condoid, { date, state }) {
    if (state === 'confirmed') {
      await this.getExercise(condoid, date);
    }
  }

  update(condoid, operationid, values) {
    return runAlone('operation' + operationid, async () => {
      const previous = await sci.operations.getById(condoid, operationid);
      if (!previous || previous.state === 'dismissed') {
        return null;
      }
      await this.checkSource(previous);
      await this.checkOpened(condoid, previous);
      const operation = await this.prepare(condoid, { ...previous, ...values }, previous);
      operation.entry = await this.write(operation);
      await this.recordSale(operation, previous);
      this.logger.info('Updating operation #' + operationid);
      const result = await sci.operations.update(condoid, operationid, operation);
      if (previous.entry) {
        await this.container.get('accounting').removeEntries(condoid, [previous.entry]);
      }
      return result;
    });
  }

  confirm(condoid, operationid, date = undefined) {
    return this.update(condoid, operationid, { state: 'confirmed', ...(date && { date }) });
  }

  remove(condoid, operationid) {
    return runAlone('operation' + operationid, async () => {
      const previous = await sci.operations.getById(condoid, operationid);
      if (!previous) {
        return { deleted: 0 };
      }
      await this.checkSource(previous);
      await this.checkOpened(condoid, previous);
      this.logger.info('Removing operation #' + operationid);
      await this.recordSale({ condo: condoid }, previous);
      if (previous.entry) {
        await this.container.get('accounting').removeEntries(condoid, [previous.entry]);
      }
      if (previous.source) {
        // Keep it hidden, otherwise it would be created again
        await sci.operations.set(condoid, operationid, { state: 'dismissed' });
        await sci.operations.unset(condoid, operationid, 'entry');
        return { deleted: 1 };
      }
      return sci.operations.remove(condoid, { _id: operationid });
    });
  }
}
