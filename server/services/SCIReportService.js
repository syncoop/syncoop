import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change } from './lock.js';
import { addDays, addMonths, countDays, getMonth, getMonthEnd, getMonthStart, getToday, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const EXPENSES = ['management', 'insurance', 'repairs', 'utilities', 'property_tax', 'condo_provisions', 'other_expense', 'bank_fees'];
const NOTICE_DAYS = 30;
const INSTALMENT_FLOOR = 3000; // Under this corporate tax, there are no instalments

/**
 * Boxes of the simplified tax forms 2033-A and 2033-B, in whole euros. The codes are the beginning of the accounts, the amounts are positive
 * on the side of the box.
 */
export function getTaxForms({ expenses, income, assets, liabilities, result }) {
  const find = (list, codes) => sum(list.filter(({ code, result: isResult }) => !isResult && codes.some((start) => code.startsWith(start))).map(({ amount }) => amount));
  const round = (boxes) => Object.fromEntries(Object.entries(boxes).map(([key, value]) => [key, Math.round(value)]));
  const add = (boxes, keys) => keys.reduce((total, key) => total + boxes[key], 0);
  const known = ['21', '2813', '411', '512'];
  // The depreciation is a negative asset
  const a = round({
    '028': find(assets, ['211', '213']), '030': -find(assets, ['2813']), '068': find(assets, ['411']), '084': find(assets, ['512']),
    '072': sum(assets.filter(({ code }) => !known.some((start) => code.startsWith(start))).map(({ amount }) => amount)),
    120: find(liabilities, ['101']), 132: find(liabilities, ['106']), 134: find(liabilities, ['11']), 136: result, 156: find(liabilities, ['164', '165', '512']), 166: find(liabilities, ['401']),
    169: find(liabilities, ['455']), 172: find(liabilities, ['411', '44', '455', '457', '467'])
  });
  Object.assign(a, { '044': a['028'], '048': a['030'], '096': add(a, ['068', '072', '084']) });
  Object.assign(a, { 110: a['044'] + a['096'], 112: a['048'], 142: add(a, [120, 132, 134, 136]), 176: add(a, [156, 166, 172]) });
  a[180] = a[142] + a[176];
  const b = round({
    218: find(income, ['70']), 230: find(income, ['75']), 242: find(expenses, ['60', '61', '62']), 244: find(expenses, ['63']), 254: find(expenses, ['68']), 262: find(expenses, ['65']), 294: find(expenses, ['66']), 306: find(expenses, ['69'])
  });
  Object.assign(b, { 232: b[218] + b[230], 264: add(b, [242, 244, 254, 262]) });
  b[270] = b[232] - b[264];
  b[310] = b[270] - b[294] - b[306];
  return { a, b };
}

/** VAT, deadlines and profitability of an SCI. */
export default class SCIReportService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async getForms(condo, exerciseid) {
    if (condo.company.regime !== 'is') {
      throw new RuleError('sci_regime', 'The company does not pay the corporate tax.');
    }
    const statements = await this.container.get('sciresult').getStatements(condo, exerciseid);
    return statements && { exercise: statements.exercise, closed: statements.closed, tax: statements.tax, ...getTaxForms(statements) };
  }

  /* ---- VAT ---- */

  getPeriod(condo, date) {
    const months = condo.company.vat === 'quarter' ? 3 : 1;
    const day = toDay(date);
    const start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() - day.getUTCMonth() % months, 1));
    return { period: getMonth(start), fromdate: start, todate: getMonthEnd(getMonth(addMonths(start, months - 1))), months };
  }

  checkVat(condo) {
    if (!condo.company.vat) {
      throw new RuleError('vat_company', 'The company does not declare the VAT.');
    }
  }

  /** The periods since the first year, the last ones first. */
  async getVatReturns(condo) {
    this.checkVat(condo);
    const known = await sci.vatreturns.getAll(condo._id);
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state }) => state !== 'canceled');
    const result = [];
    let current = this.getPeriod(condo, Math.min(...exercises.map(({ fromdate }) => fromdate)));
    while (current.fromdate <= getToday()) {
      const { period, fromdate, todate } = current;
      const saved = known.find((item) => item.period === period);
      result.unshift({ period, fromdate, todate, done: !!saved, over: todate < getToday(), ...(saved && { _id: saved._id, lines: saved.lines }) });
      current = this.getPeriod(condo, addDays(todate, 1));
    }
    return result;
  }

  /** Lines of the form 3310-CA3. The rents are declared when they are paid. */
  async getVatReturn(condo, value) {
    this.checkVat(condo);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
      throw new InvalidRequestError('The period is not valid.');
    }
    const { period, fromdate, todate } = this.getPeriod(condo, getMonthStart(value));
    const [saved] = await sci.vatreturns.getAll(condo._id, { period });
    if (saved) {
      return { period, fromdate, todate, done: true, _id: saved._id, lines: saved.lines };
    }
    const isIn = (date) => toDay(date) >= fromdate && toDay(date) <= todate;
    const bases = {};
    const exact = { base: 0, vat: 0, goods: 0, assets: 0 };
    const add = (rate, base, vat) => {
      bases[rate] ??= { base: 0, vat: 0 };
      bases[rate].base = roundAmount(bases[rate].base + base);
      bases[rate].vat = roundAmount(bases[rate].vat + vat);
      exact.vat = roundAmount(exact.vat + vat);
    };
    for (const lease of (await sci.leases.getAll(condo._id)).filter(({ vat }) => vat)) {
      const { payments } = await this.container.get('rental').getAccount(lease);
      const addFree = (amount) => {
        const free = roundAmount(amount / (1 + lease.vat / 100));
        add(lease.vat, free, roundAmount(amount - free));
      };
      for (const { date, rent, charges, vat, advance, credit, refunds, returned } of payments) {
        // A credit only moves what was already declared, until the money is given back
        if (!credit && isIn(date)) {
          add(lease.vat, rent + charges, vat);
          addFree(sum([advance, ...refunds.map(({ amount }) => amount)]));
        }
        refunds.filter((refund) => isIn(refund.date)).forEach(({ amount }) => addFree(-amount));
        returned.filter((refund) => isIn(refund.date)).forEach((refund) => add(lease.vat, -roundAmount(refund.rent + refund.charges), -refund.vat));
      }
    }
    for (const { category, amount, vat } of await sci.operations.getAll(condo._id, { state: 'confirmed', vat: { $gt: 0 }, date: { $gte: fromdate, $lte: todate }, opening: { $exists: false } })) {
      if (category === 'other_income') {
        const rate = [5.5, 10, 20].reduce((best, item) => (Math.abs((amount - vat) * item / 100 - vat) < Math.abs((amount - vat) * best / 100 - vat) ? item : best), 20);
        add(rate, amount - vat, vat);
      } else {
        const key = ['purchase', 'works'].includes(category) ? 'assets' : 'goods';
        exact[key] = roundAmount(exact[key] + vat);
      }
    }
    const previous = (await sci.vatreturns.getAll(condo._id, { period: { $lt: period } }, { period: -1 }))[0];
    // The credit which was paid back since is not carried forward again
    const refunded = previous ? sum((await sci.operations.getAll(condo._id, { category: 'vat_refund', state: 'confirmed', date: { $gt: previous.todate, $lte: todate } })).map(({ amount }) => amount)) : 0;
    const get = (rate, key) => Math.round(bases[rate]?.[key] || 0);
    const lines = {
      A1: Math.round(sum(Object.values(bases).map(({ base }) => base))), '08': get(20, 'base'), '08t': get(20, 'vat'), '09': get(5.5, 'base'), '09t': get(5.5, 'vat'), '9B': get(10, 'base'), '9Bt': get(10, 'vat'),
      19: Math.round(exact.assets), 20: Math.round(exact.goods), 22: Math.max(0, Math.round((previous?.lines[27] || 0) - refunded))
    };
    lines[16] = lines['08t'] + lines['09t'] + lines['9Bt'];
    lines[23] = lines[19] + lines[20] + lines[22];
    lines[27] = Math.max(0, lines[23] - lines[16]);
    lines[28] = Math.max(0, lines[16] - lines[23]);
    return { period, fromdate, todate, done: false, over: todate < getToday(), lines, exact };
  }

  /** The returns of a year are in its books, so before its closing. The ones without any amount are not required. */
  async checkYear(condo, { fromdate, todate }) {
    if (!condo.company.vat) {
      return;
    }
    const isIn = (item) => toDay(item.todate) >= toDay(fromdate) && toDay(item.todate) <= toDay(todate);
    const returns = await this.getVatReturns(condo);
    const last = returns.find(({ done }) => done);
    for (const { period } of returns.filter((item) => isIn(item) && !item.done && !(last && item.period < last.period))) {
      const { exact } = await this.getVatReturn(condo, period);
      if (exact.vat !== 0 || exact.goods !== 0 || exact.assets !== 0) {
        throw new RuleError('close_vat', 'The VAT of the year is not entirely declared.');
      }
    }
  }

  /** In the books once it is sent: the VAT to pay, or the credit for the next periods. */
  recordVatReturn(condo, value) {
    return change(condo._id, async () => {
      const { period, fromdate, todate, done, over, lines, exact } = await this.getVatReturn(condo, value);
      const later = await sci.vatreturns.count(condo._id, { period: { $gt: period } }) > 0;
      if (done || !over || later) {
        throw new RuleError('vat_period', 'The period is not over, or was already declared.');
      }
      const operations = this.container.get('scioperation');
      const exercise = await operations.getExercise(condo._id, todate);
      const due = lines[28] - lines[27];
      const rest = roundAmount(exact.vat - exact.goods - exact.assets - lines[22] - due); // The form is in whole euros
      const entry = await operations.writeEntry(condo._id, exercise, { label: 'TVA ' + period, date: todate, type: 'closing' }, [
        { code: '44571', debit: exact.vat }, { code: '44566', credit: exact.goods }, { code: '44562', credit: exact.assets }, { code: '44567', credit: lines[22], debit: lines[27] }, { code: '44551', credit: lines[28] },
        { code: rest > 0 ? '758' : '658', credit: rest }
      ]);
      const saved = await sci.vatreturns.create({ condo: condo._id, period, fromdate, todate, lines, ...(entry && { entry: entry._id }) });
      if (lines[28] > 0) {
        await operations.createDraft({ condo: condo._id, date: new Date(), category: 'vat_payment', label: 'TVA ' + period, amount: lines[28], source: 'vat:' + saved._id });
      }
      return saved;
    });
  }

  removeVatReturn(condo, returnid) {
    return change(condo._id, async () => {
      const saved = await sci.vatreturns.getById(condo._id, returnid);
      if (!saved) {
        return null;
      }
      const payment = await sci.operations.count(condo._id, { source: 'vat:' + saved._id, state: 'confirmed' });
      if (payment > 0 || await sci.vatreturns.count(condo._id, { period: { $gt: saved.period } }) > 0) {
        throw new RuleError('vat_used', 'The VAT is paid, or the next period is already declared.');
      }
      if (saved.entry) {
        await this.container.get('accounting').removeEntries(condo._id, [saved.entry]);
      }
      await sci.operations.remove(condo._id, { source: 'vat:' + saved._id });
      return sci.vatreturns.remove(condo._id, { _id: saved._id });
    });
  }

  /* ---- Deadlines ---- */

  /** Usual dates of the next months. The administration can move them a little every year. */
  async getDeadlines(condo, from = new Date(), months = 12) {
    const today = toDay(from);
    const end = addMonths(today, months);
    const result = [];
    const add = (type, date, values = {}) => toDay(date) >= today && toDay(date) <= end && result.push({ type, date: toDay(date), ...values });
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state }) => state !== 'canceled').sort((a, b) => a.fromdate - b.fromdate);
    const { regime, vat } = condo.company;
    /** Second working day after May 1st. */
    const getMayDay = (year) => {
      const day = new Date(Date.UTC(year, 4, 1));
      for (let count = 0; count < 2;) {
        day.setUTCDate(day.getUTCDate() + 1);
        count += [0, 6].includes(day.getUTCDay()) ? 0 : 1;
      }
      return day;
    };
    for (let year = today.getUTCFullYear(); year <= end.getUTCFullYear(); ++year) {
      add('property_tax', new Date(Date.UTC(year, 9, 15)));
      add('occupation', new Date(Date.UTC(year, 6, 1)));
      if (regime === 'ir' && exercises.some(({ fromdate }) => fromdate.getUTCFullYear() < year)) {
        add('return_2072', getMayDay(year), { label: String(year - 1) });
        add('return_2044', new Date(Date.UTC(year, 4, 20)), { label: String(year - 1) });
      }
    }
    const dates = exercises.map(({ todate, label }) => ({ todate, label }));
    // The next year may not exist yet
    while (dates.length > 0 && dates.at(-1).todate < end) {
      const todate = addDays(addMonths(addDays(dates.at(-1).todate, 1), 12), -1);
      dates.push({ todate, label: String(todate.getUTCFullYear()) });
    }
    let tax = 0;
    for (const { todate, label } of dates) {
      add('assembly', addMonths(todate, 6), { label });
      if (regime === 'is') {
        const isYear = todate.getUTCMonth() === 11 && todate.getUTCDate() === 31;
        add('return_2065', isYear ? getMayDay(todate.getUTCFullYear() + 1) : addMonths(todate, 3), { label });
        add('tax_balance', isYear ? new Date(Date.UTC(todate.getUTCFullYear() + 1, 4, 15)) : new Date(Date.UTC(todate.getUTCFullYear(), todate.getUTCMonth() + 4, 15)), { label });
      }
    }
    if (regime === 'is') {
      tax = (await sci.closings.getAll(condo._id, {}, { created: -1 }))[0]?.tax || 0;
      for (let month = getMonthStart(getMonth(today)); tax > INSTALMENT_FLOOR && month <= end; month = addMonths(month, 1)) {
        if (month.getUTCMonth() % 3 === 2) {
          add('tax_instalment', addDays(month, 14), { amount: Math.round(tax / 4) });
        }
      }
    }
    if (vat) {
      for (const { period, todate, done } of await this.getVatReturns(condo)) {
        if (!done) {
          result.push({ type: 'vat_return', date: addDays(todate, 19), label: period });
        }
      }
    }
    for (const lease of await this.container.get('rental').getAll(condo._id)) {
      const values = { label: this.container.get('rental').getTenantName(lease), target: lease._id };
      if (lease.enddate) {
        add('lease_end', lease.enddate, values);
      } else if (lease.active) {
        // The tenant has to be insured during the whole lease
        const anniversary = addMonths(lease.startdate, 12 * (today.getUTCFullYear() - lease.startdate.getUTCFullYear()));
        add('insurance', anniversary < today ? addMonths(anniversary, 12) : anniversary, values);
      }
    }
    return result.sort((a, b) => a.date - b.date);
  }

  /** Only the ones which are close, and which have no other suggestion. */
  async getSuggestions(condo) {
    const types = ['return_2065', 'tax_balance', 'tax_instalment', 'vat_return', 'occupation'];
    return (await this.getDeadlines(condo, new Date(), 1)).filter(({ type, date }) => types.includes(type) && date <= addDays(new Date(), NOTICE_DAYS)).map(({ type, date, label }) => ({ type: 'sci_' + type, date, label }));
  }

  /* ---- Profitability ---- */

  /** What each property brings: the rents received, without the VAT, and what was paid during a year. */
  async getProfitability(condo, value) {
    const year = this.container.get('sciresult').getYear(value);
    const from = new Date(Date.UTC(year, 0, 1));
    const to = new Date(Date.UTC(year, 11, 31));
    const isIn = (date) => toDay(date) >= from && toDay(date) <= to;
    const properties = await sci.properties.getAll(condo._id, {}, { label: 1 });
    const leases = await sci.leases.getAll(condo._id);
    const operations = await sci.operations.getAll(condo._id, { state: 'confirmed' });
    const loans = await sci.loans.getAll(condo._id);
    const list = [];
    for (const { _id, label, purchasedate, saledate } of properties) {
      const own = leases.filter(({ property }) => isSame(property, _id));
      let [rents, late] = [0, 0];
      const occupied = new Set();
      for (const lease of own) {
        const { payments, late: due } = await this.container.get('rental').getAccount(lease);
        const rate = 1 + (lease.vat || 0) / 100;
        for (const { date, rent, charges, advance, credit, refunds, returned } of payments) {
          rents += !credit && isIn(date) ? rent + charges + sum([advance, ...refunds.map(({ amount }) => amount)]) / rate : 0;
          rents -= sum(returned.filter((refund) => isIn(refund.date)).map((refund) => refund.rent + refund.charges));
          rents -= sum(refunds.filter((refund) => isIn(refund.date)).map(({ amount }) => amount)) / rate;
        }
        late += due;
        for (let day = new Date(Math.max(from, toDay(lease.startdate))); day <= Math.min(to, lease.enddate ? toDay(lease.enddate) : to); day = addDays(day, 1)) {
          occupied.add(day.getTime());
        }
      }
      let expenses = 0;
      let invested = 0;
      for (const operation of operations) {
        const part = await this.container.get('rental').getPropertyPart(operation, _id);
        if (part) {
          const ratio = operation.amount > 0 ? part.amount / operation.amount : 0;
          const amount = roundAmount(part.amount - (operation.vat || 0) * ratio);
          if (EXPENSES.includes(operation.category) && isIn(operation.date)) {
            expenses += amount;
          } else if (['purchase', 'works', 'acquisition_fees'].includes(operation.category) && toDay(operation.date) <= to) {
            invested += amount;
          }
        }
      }
      const loanids = loans.filter(({ property }) => isSame(property, _id)).map((loan) => loan._id.toString());
      const payments = operations.filter(({ category, loan, date }) => category === 'loan_payment' && loanids.includes(String(loan)) && isIn(date));
      const interests = sum(payments.map(({ interest = 0, insurance = 0 }) => interest + insurance));
      const first = new Date(Math.max(from, purchasedate ? toDay(purchasedate) : from));
      const last = new Date(Math.min(to, saledate ? toDay(saledate) : to, getToday()));
      const days = first <= last ? countDays(first, last) : 0;
      const present = [...occupied].filter((day) => day >= first.getTime() && day <= last.getTime()).length;
      const net = roundAmount(rents - expenses);
      const percent = (amount) => (invested > 0 && days > 0 ? Math.round(amount / invested * (countDays(from, to) / days) * 10000) / 100 : undefined);
      list.push({
        property: _id, label, rents: roundAmount(rents), expenses: roundAmount(expenses), net, interests, cash: roundAmount(net - sum(payments.map(({ amount }) => amount))), late: roundAmount(late), invested: roundAmount(invested),
        grossyield: percent(rents), netyield: percent(net), occupancy: days > 0 ? Math.round(present / days * 100) : undefined
      });
    }
    return { year, properties: list, total: Object.fromEntries(['rents', 'expenses', 'net', 'interests', 'cash', 'late', 'invested'].map((key) => [key, sum(list.map((item) => item[key]))])) };
  }
}
