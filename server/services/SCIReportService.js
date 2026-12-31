import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { COMMISSION_VAT, STAY_VAT } from './ownerrules.js';
import { getSeasonCommission, getSeasonReceipts } from './SeasonalService.js';
import { change } from './lock.js';
import { addDays, addMonths, countDays, getMonth, getMonthEnd, getMonthStart, getToday, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const EXPENSES = ['management', 'insurance', 'repairs', 'utilities', 'property_tax', 'condo_provisions', 'other_expense', 'bank_fees', 'fees', 'platform_fees', 'services'];
const NOTICE_DAYS = 30;
const VAT_LINES = { 20: '08', 5.5: '09', 10: '9B' }; // Base of each rate in the form 3310-CA3, its tax has a "t" more
const INSTALMENT_FLOOR = 3000; // Under this corporate tax, there are no instalments

/**
 * Boxes of the simplified tax forms 2033-A and 2033-B, in whole euros. The codes are the beginning of the accounts, the amounts are positive
 * on the side of the box.
 */
export function getTaxForms({ expenses, income, assets, liabilities, result }) {
  const find = (list, codes) => sum(list.filter(({ code, result: isResult }) => !isResult && codes.some((start) => code.startsWith(start))).map(({ amount }) => amount));
  const round = (boxes) => Object.fromEntries(Object.entries(boxes).map(([key, value]) => [key, Math.round(value)]));
  const add = (boxes, keys) => keys.reduce((total, key) => total + boxes[key], 0);
  const known = ['21', '28', '411', '512'];
  // Pending 120/129 balances belong to equity, without presuming an allocation to 110/119.
  const pendingResult = find(liabilities, ['120', '129']);
  // The depreciation is a negative asset
  const a = round({
    '028': find(assets, ['21']), '030': -find(assets, ['28']), '068': find(assets, ['411']), '084': find(assets, ['512']),
    '072': sum(assets.filter(({ code }) => !known.some((start) => code.startsWith(start))).map(({ amount }) => amount)),
    120: find(liabilities, ['101', '108']), 132: find(liabilities, ['106']), 134: find(liabilities, ['11']), 136: result, 156: find(liabilities, ['164', '165', '512']), 166: find(liabilities, ['401']),
    169: find(liabilities, ['445']), 172: find(liabilities, ['44']),
    173: find(liabilities, ['455']), 175: find(liabilities, ['411', '457', '467'])
  });
  Object.assign(a, { '044': a['028'], '048': a['030'], '096': add(a, ['068', '072', '084']) });
  Object.assign(a, { 110: a['044'] + a['096'], 112: a['048'], 142: add(a, [120, 132, 134, 136]) + Math.round(pendingResult), 176: add(a, [156, 166, 172, 173, 175]) });
  a[180] = a[142] + a[176];
  const b = round({
    218: find(income, ['70']), 230: find(income, ['75']), 242: find(expenses, ['60', '61', '62']), 244: find(expenses, ['63']), 252: find(expenses, ['64']), 254: find(expenses, ['68']), 262: find(expenses, ['65']), 294: find(expenses, ['66']), 306: find(expenses, ['69'])
  });
  Object.assign(b, { 232: b[218] + b[230], 264: add(b, [242, 244, 252, 254, 262]) });
  b[270] = b[232] - b[264];
  b[310] = b[270] - b[294] - b[306];
  return { a, b, pendingResult };
}

/** Income, expenses and both sides of the balance sheet, from the balance of each account: positive for a credit. */
export function divideStatements(lines) {
  const all = lines.filter(({ amount }) => amount !== 0).sort((a, b) => a.code.localeCompare(b.code));
  const expenses = all.filter(({ code }) => code[0] === '6').map((line) => ({ ...line, amount: -line.amount }));
  const income = all.filter(({ code }) => code[0] === '7');
  const result = roundAmount(sum(income.map(({ amount }) => amount)) - sum(expenses.map(({ amount }) => amount)));
  const sheet = all.filter(({ code }) => !['6', '7'].includes(code[0]));
  // The fixed assets with their depreciation, then the other accounts on the side of their balance
  const isAsset = ({ code, amount }) => code[0] === '2' || (amount < 0 && code[0] !== '1');
  const assets = sheet.filter(isAsset).map((line) => ({ ...line, amount: -line.amount }));
  const liabilities = [...sheet.filter((line) => !isAsset(line)), { code: '12', result: true, amount: result }];
  return { all, expenses, income, result, assets, liabilities };
}

/** Exact amounts between two days: base and tax of each rate, and deductible VAT. */
function getVatTotals(movements, from, to) {
  const totals = { goods: 0, assets: 0, A3: 0, ...Object.fromEntries(Object.values(VAT_LINES).flatMap((code) => [[code, 0], [code + 't', 0]])) };
  for (const { date, key, amount } of movements) {
    if (toDay(date) >= from && toDay(date) <= to) {
      totals[key] = roundAmount(totals[key] + amount);
    }
  }
  return totals;
}

/** VAT, deadlines and profitability of an SCI. */
export default class SCIReportService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async getForms(condo, exerciseid) {
    if (condo.company.regime === 'ir') {
      throw new RuleError('sci_regime', 'The company does not have these forms.');
    }
    const statements = await this.container.get('sciresult').getStatements(condo, exerciseid);
    if (!statements) return statements;
    const { exercise, closed, tax, fiscal } = statements;
    const forms = getTaxForms(await this.getBusiness(condo, statements));
    if (condo.company.regime === 'is') {
      // 2033-B uses separate positive columns for profits and losses. Reuse the 2065 tax calculation.
      const loss = Math.round(Math.max(0, -tax.taxable));
      Object.assign(forms.b, { 352: Math.round(Math.max(0, tax.taxable)), 354: loss });
      if (tax.base != null && tax.usedlosses != null) {
        Object.assign(forms.b, { 360: Math.round(tax.usedlosses), 370: tax.base, 372: loss });
      }
    }
    return { exercise, closed, tax, fiscal, ...forms };
  }

  /** The forms of an owner are only about their furnished rentals: the rest of the accounts goes to the account of the owner. */
  async getBusiness(condo, statements) {
    if (condo.company.regime !== 'bic') {
      return statements;
    }
    const kinds = this.container.get('rentalkind');
    const { exercise, income, expenses, assets, liabilities } = statements;
    const split = await kinds.getSplit(condo, toDay(exercise.todate).getUTCFullYear());
    if (!split.unfurnished) {
      return statements;
    }
    const { current, sheet } = await kinds.addAssets(condo, exercise, split, await kinds.getUnfurnished(condo, exercise, split));
    const rest = new Map();
    const add = (code, amount) => rest.set(code, roundAmount((rest.get(code) || 0) + amount));
    [...income, ...liabilities.filter(({ result }) => !result)].forEach(({ code, amount }) => add(code, amount));
    [...expenses, ...assets].forEach(({ code, amount }) => add(code, -amount));
    const removed = Object.entries({ ...current, ...sheet });
    removed.forEach(([code, amount]) => add(code, -amount));
    add('108', sum(removed.map(([, amount]) => amount)));
    return divideStatements([...rest].map(([code, amount]) => ({ code, amount })));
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

  async getFirstPeriod(condo) {
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state }) => state !== 'canceled');
    return this.getPeriod(condo, Math.min(...exercises.map(({ fromdate }) => fromdate)));
  }

  /** The periods since the first year, the last ones first. */
  async getVatReturns(condo) {
    this.checkVat(condo);
    const known = await sci.vatreturns.getAll(condo._id);
    const result = [];
    let current = await this.getFirstPeriod(condo);
    while (current.fromdate <= getToday()) {
      const { period, fromdate, todate } = current;
      const saved = known.find((item) => item.period === period);
      result.unshift({ period, fromdate, todate, done: !!saved, over: todate < getToday(), ...(saved && { _id: saved._id, lines: saved.lines }) });
      current = this.getPeriod(condo, addDays(todate, 1));
    }
    return result;
  }

  /** Everything with VAT, at any date. The rents are declared when they are paid. */
  async getVatMovements(condo) {
    const result = [];
    const add = (date, rate, base, vat) => result.push({ date, key: VAT_LINES[rate], amount: base }, { date, key: VAT_LINES[rate] + 't', amount: vat });
    for (const lease of (await sci.leases.getAll(condo._id)).filter(({ vat }) => vat)) {
      const { payments } = await this.container.get('rental').getAccount(lease);
      const addFree = (date, amount) => {
        const free = roundAmount(amount / (1 + lease.vat / 100));
        add(date, lease.vat, free, roundAmount(amount - free));
      };
      for (const { date, rent, charges, vat, fees, advance, credit, refunds, returned } of payments) {
        // A credit only moves what was already declared, until the money is given back
        if (!credit) {
          add(date, lease.vat, rent + charges, vat);
          addFree(date, sum([advance, ...refunds.map(({ amount }) => amount)]));
        } else if (fees > 0) {
          // Declared with the charges, and now used for a fee which has no VAT
          addFree(date, -fees);
        }
        refunds.forEach((refund) => addFree(refund.date, -refund.amount));
        returned.forEach((refund) => add(refund.date, lease.vat, -roundAmount(refund.rent + refund.charges), -refund.vat));
      }
    }
    for (const { date, category, amount, vat } of await sci.operations.getAll(condo._id, { state: 'confirmed', vat: { $gt: 0 }, opening: { $exists: false } })) {
      if (category === 'other_income') {
        const rate = [5.5, 10, 20].reduce((best, item) => (Math.abs((amount - vat) * item / 100 - vat) < Math.abs((amount - vat) * best / 100 - vat) ? item : best), 20);
        add(date, rate, amount - vat, vat);
      } else {
        result.push({ date, key: ['purchase', 'works', 'furniture'].includes(category) ? 'assets' : 'goods', amount: vat });
      }
    }
    for (const season of await sci.seasons.getAll(condo._id)) {
      const { vat, commission, commissionvat, commissiondeducted, paydate, todate } = season;
      if (vat) {
        add(paydate || todate, STAY_VAT, getSeasonReceipts(season), vat);
      }
      if (commissionvat) {
        // The customer declares the services of a supplier established in another country (article 283-2 of the CGI)
        add(todate, COMMISSION_VAT, commission, commissionvat);
        result.push({ date: todate, key: 'A3', amount: commission }, ...(commissiondeducted ? [{ date: todate, key: 'goods', amount: commissionvat }] : []));
      }
    }
    return result;
  }

  /** Lines of the form 3310-CA3. */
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
    const movements = await this.getVatMovements(condo);
    const known = await sci.vatreturns.getAll(condo._id, { period: { $lt: period } }, { period: -1 });
    const own = getVatTotals(movements, fromdate, todate);
    // What was added to the declared periods, or removed from them, since their returns
    const late = getVatTotals([]);
    if (known.length > 0) {
      const now = getVatTotals(movements, (await this.getFirstPeriod(condo)).fromdate, known[0].todate);
      for (const key of Object.keys(late)) {
        late[key] = roundAmount(now[key] - sum(known.map(({ declared }) => declared[key] || 0)));
      }
    }
    const declared = Object.fromEntries(Object.keys(own).map((key) => [key, roundAmount(own[key] + late[key])]));
    // The credit which was paid back since is not carried forward again
    const refunds = await sci.operations.getAll(condo._id, { category: 'vat_refund', state: 'confirmed', date: { $lte: todate } });
    const refunded = roundAmount(sum(refunds.map(({ amount }) => amount)) - sum(known.map((item) => item.declared.refunded)));
    // What is given back has its own lines: the late amounts never make a box negative
    const codes = Object.values(VAT_LINES);
    const isLess = (code) => late[code + 't'] < 0;
    const getLine = (code, key) => (isLess(code) ? own : declared)[key];
    const getTax = (totals) => sum(codes.map((code) => totals[code + 't']));
    const deductible = roundAmount(late.goods + late.assets);
    const less = -sum(codes.filter(isLess).map((code) => late[code + 't']));
    const abroad = getLine(VAT_LINES[COMMISSION_VAT], 'A3');
    const lines = {
      A1: Math.round(roundAmount(sum(codes.map((code) => getLine(code, code))) - abroad)), A3: Math.round(abroad),
      ...Object.fromEntries(codes.flatMap((code) => [code, code + 't'].map((key) => [key, Math.round(getLine(code, key))]))),
      15: Math.round(Math.max(0, -deductible)), 19: Math.round(own.assets), 20: Math.round(own.goods), 21: Math.round(Math.max(0, deductible) + less), 22: Math.max(0, Math.round((known[0]?.lines[27] || 0) - refunded))
    };
    lines[16] = lines['08t'] + lines['09t'] + lines['9Bt'] + lines[15];
    lines[23] = lines[19] + lines[20] + lines[21] + lines[22];
    lines[27] = Math.max(0, lines[23] - lines[16]);
    lines[28] = Math.max(0, lines[16] - lines[23]);
    return {
      period, fromdate, todate, done: false, over: todate < getToday(), lines, declared: { ...declared, refunded }, late: { collected: getTax(late), deductible },
      exact: { vat: getTax(declared), goods: declared.goods, assets: declared.assets },
      // Some cents, from a rounding, do not require a return
      empty: Object.values(own).every((amount) => amount === 0) && Object.values(late).every((amount) => Math.abs(amount) < 0.5)
    };
  }

  /** The VAT left out of a return can only be deducted until the end of the second year after it (article 208 of the annex II of the CGI). */
  async checkDeduction(condoid, date) {
    if (getToday().getUTCFullYear() > date.getUTCFullYear() + 2 && await sci.vatreturns.count(condoid, { todate: { $gte: toDay(date) } }) > 0) {
      throw new RuleError('vat_expired', 'It is too late to deduct this VAT.');
    }
  }

  /** The periods without a return since the last one, in their order. The ones without any amount are not required. */
  async getMissingPeriods(condo, isWanted) {
    const returns = await this.getVatReturns(condo);
    const last = returns.find(({ done }) => done);
    const missing = [];
    for (const item of returns.filter((other) => !other.done && !(last && other.period < last.period) && isWanted(other)).reverse()) {
      if (!(await this.getVatReturn(condo, item.period)).empty) {
        missing.push(item.period);
      }
    }
    return missing;
  }

  /** The returns of a year are in its books, so before its closing. */
  async checkYear(condo, { fromdate, todate }) {
    if (!condo.company.vat) {
      return;
    }
    if ((await this.getMissingPeriods(condo, (item) => toDay(item.todate) >= toDay(fromdate) && toDay(item.todate) <= toDay(todate))).length > 0) {
      throw new RuleError('close_vat', 'The VAT of the year is not entirely declared.');
    }
  }

  /** In the books once it is sent: the VAT to pay, or the credit for the next periods. */
  recordVatReturn(condo, value) {
    return change(condo._id, async () => {
      const { period, fromdate, todate, done, over, lines, exact, declared } = await this.getVatReturn(condo, value);
      const later = await sci.vatreturns.count(condo._id, { period: { $gt: period } }) > 0;
      if (done || !over || later) {
        throw new RuleError('vat_period', 'The period is not over, or was already declared.');
      }
      // It could not be declared anymore after this one
      const [missing] = await this.getMissingPeriods(condo, (item) => item.period < period);
      if (missing) {
        throw new RuleError('vat_order', 'The VAT of ' + missing + ' must be declared before.');
      }
      const operations = this.container.get('scioperation');
      const exercise = await operations.getExercise(condo._id, todate);
      const due = lines[28] - lines[27];
      const rest = roundAmount(exact.vat - exact.goods - exact.assets - lines[22] - due); // The form is in whole euros
      const entry = await operations.writeEntry(condo._id, exercise, { label: 'TVA ' + period, date: todate, type: 'closing' }, [
        { code: '44571', debit: exact.vat }, { code: '44566', credit: exact.goods }, { code: '44562', credit: exact.assets }, { code: '44567', credit: lines[22], debit: lines[27] }, { code: '44551', credit: lines[28] },
        { code: rest > 0 ? '758' : '658', credit: rest }
      ]);
      const saved = await sci.vatreturns.create({ condo: condo._id, period, fromdate, todate, lines, declared, ...(entry && { entry: entry._id }) });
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
    const { regime, vat, micro } = condo.company;
    const kinds = await this.container.get('rentalkind').getKinds(condo);
    const isFurnishing = kinds.furnished;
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
      if (isFurnishing) {
        add('cfe', new Date(Date.UTC(year, 11, 15)));
      }
      if (regime === 'bic' && exercises.some(({ fromdate }) => fromdate.getUTCFullYear() < year)) {
        if (!micro && isFurnishing) {
          add('return_2031', getMayDay(year), { label: String(year - 1) });
        }
        if (isFurnishing) {
          add('return_2042', new Date(Date.UTC(year, 4, 20)), { label: String(year - 1) });
        }
        if (kinds.bare) {
          add('return_2044', new Date(Date.UTC(year, 4, 20)), { label: String(year - 1) });
        }
      }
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
      if (regime !== 'bic') {
        add('assembly', addMonths(todate, 6), { label });
      }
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
        // An exempted activity only has something to declare with a commission
        if (!done && (condo.company.vatscope !== 'commissions' || !(await this.getVatReturn(condo, period)).empty)) {
          result.push({ type: 'vat_return', date: addDays(todate, 19), label: period });
        }
      }
    }
    for (const lease of await this.container.get('rental').getAll(condo._id)) {
      const values = { label: this.container.get('rental').getTenantName(lease), target: lease._id };
      const declaration = [lease.aidstate?.rent, lease.aidstate?.next].find((item) => item && !item.done);
      if (declaration && declaration.limit <= end) {
        result.push({ type: 'aid_rent', date: declaration.limit, ...values });
      }
      if (lease.renewal && lease.active) {
        add('rural_notice', lease.renewal.notice, values);
      }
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
    const types = ['return_2065', 'return_2031', 'cfe', 'tax_balance', 'tax_instalment', 'vat_return', 'occupation'];
    return (await this.getDeadlines(condo, new Date(), 1)).filter(({ type, date }) => types.includes(type) && date <= addDays(new Date(), NOTICE_DAYS)).map(({ type, date, label }) => ({ type: 'sci_' + type, date, label }));
  }

  /* ---- Profitability ---- */

  /** Annual report or dashboard over an inclusive date range. */
  async getProfitability(condo, value, range) {
    const year = range ? undefined : this.container.get('sciresult').getYear(value);
    const parse = (day) => {
      if (typeof day !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) || toDay(day).toISOString().slice(0, 10) !== day) {
        throw new InvalidRequestError('Invalid day.');
      }
      return toDay(day);
    };
    const from = range ? parse(range.from) : new Date(Date.UTC(year, 0, 1));
    const to = range ? parse(range.to) : new Date(Date.UTC(year, 11, 31));
    if (from > to) throw new InvalidRequestError('Invalid period.');
    const previousFrom = addDays(from, -countDays(from, to));
    const previous = { rents: 0, expenses: 0, loans: 0 };
    const months = {};
    const categories = {};
    if (range) {
      for (let date = getMonthStart(getMonth(from)); date <= to; date = addMonths(date, 1)) {
        months[date.toISOString().slice(0, 7)] = { rents: 0, expenses: 0, loans: 0 };
      }
    }
    const isIn = (date) => toDay(date) >= from && toDay(date) <= to;
    // Return the current period's share while collecting the comparison in the same pass.
    const record = (date, key, amount, category) => {
      if (!range) return isIn(date) ? amount : 0;
      const day = toDay(date);
      if (day < previousFrom || day > to) return 0;
      const bucket = day < from ? previous : months[day.toISOString().slice(0, 7)];
      bucket[key] += amount;
      if (day < from) return 0;
      if (category && amount) categories[category] = (categories[category] || 0) + amount;
      return amount;
    };
    const properties = (await sci.properties.getAll(condo._id, {}, { label: 1 }))
      .filter(property => !range?.building || (property.building && isSame(property.building, range.building)));
    const leases = await sci.leases.getAll(condo._id);
    const operations = await sci.operations.getAll(condo._id, { state: 'confirmed' });
    const loans = await sci.loans.getAll(condo._id);
    const divider = await this.container.get('sharekey').getDivider(condo._id);
    const seasons = (await sci.seasons.getAll(condo._id)).filter(({ todate }) => range || isIn(todate));
    const list = [];
    for (const { _id, label, purchasedate, saledate } of properties) {
      const own = leases.filter(({ property }) => isSame(property, _id));
      let [rents, late] = [0, 0];
      const occupied = new Set();
      for (const lease of own) {
        const { payments, late: due } = await this.container.get('rental').getAccount(lease);
        const rate = 1 + (lease.vat || 0) / 100;
        for (const { date, rent, charges, fees, advance, credit, refunds, returned } of payments) {
          if (!credit) rents += record(date, 'rents', rent + charges + fees + sum([advance, ...refunds.map(({ amount }) => amount)]) / rate);
          for (const refund of returned) rents += record(refund.date, 'rents', -(refund.rent + refund.charges + refund.fees));
          for (const refund of refunds) rents += record(refund.date, 'rents', -refund.amount / rate);
        }
        late += due;
        for (let day = new Date(Math.max(from, toDay(lease.startdate))); day <= Math.min(to, lease.enddate ? toDay(lease.enddate) : to); day = addDays(day, 1)) {
          occupied.add(day.getTime());
        }
      }
      const stays = seasons.filter(({ property }) => isSame(property, _id));
      let expenses = 0;
      if (!range) {
        rents += sum(stays.map(getSeasonReceipts));
        expenses = sum(stays.map(getSeasonCommission));
      }
      stays.forEach(({ fromdate, nights }) => Array.from({ length: nights }, (_, index) => occupied.add(addDays(fromdate, index).getTime())));
      let invested = 0;
      for (const operation of operations) {
        const amount = divider.getPart(operation, _id, roundAmount(operation.amount - (operation.vat || 0)));
        if (amount !== undefined) {
          if (range && operation.category === 'seasonal_payout') {
            // A scheduled payout is a draft. Only its confirmation establishes the receipt date.
            const stay = stays.find(item => operation.source === 'season:' + item._id);
            rents += record(operation.date, 'rents', stay ? getSeasonReceipts(stay) : amount);
            if (stay) expenses += record(operation.date, 'expenses', getSeasonCommission(stay), 'platform_fees');
          } else if (range && operation.category === 'seasonal_refund') {
            rents += record(operation.date, 'rents', -amount);
          } else if (EXPENSES.includes(operation.category)) {
            expenses += record(operation.date, 'expenses', amount, operation.category);
          } else if (['purchase', 'works', 'furniture', 'acquisition_fees'].includes(operation.category) && toDay(operation.date) <= to) {
            invested += amount;
          }
        }
      }
      const payments = operations.filter(({ category }) => category === 'loan_payment').map((operation) => {
        const { key, property } = loans.find((loan) => isSame(loan._id, operation.loan)) || {};
        const get = (amount) => (key || property ? divider.getPart({ key, property, date: operation.date }, _id, amount) : 0) || 0;
        return { amount: record(operation.date, 'loans', get(operation.amount)), interests: isIn(operation.date) ? get(roundAmount((operation.interest || 0) + (operation.insurance || 0))) : 0 };
      });
      const interests = sum(payments.map((payment) => payment.interests));
      const first = new Date(Math.max(from, purchasedate ? toDay(purchasedate) : from));
      const last = new Date(Math.min(to, saledate ? toDay(saledate) : to, getToday()));
      const days = first <= last ? countDays(first, last) : 0;
      const present = [...occupied].filter((day) => day >= first.getTime() && day <= last.getTime()).length;
      const net = roundAmount(rents - expenses);
      const annualDays = range ? countDays(from, addMonths(from, 12)) - 1 : countDays(from, to);
      const percent = (amount) => (invested > 0 && days > 0 ? Math.round(amount / invested * (annualDays / days) * 10000) / 100 : undefined);
      list.push({
        property: _id, label, rents: roundAmount(rents), expenses: roundAmount(expenses), net, interests, cash: roundAmount(net - sum(payments.map(({ amount }) => amount))), late: roundAmount(late), invested: roundAmount(invested),
        grossyield: percent(rents), netyield: percent(net), occupancy: days > 0 ? Math.round(present / days * 100) : undefined
      });
    }
    const total = Object.fromEntries(['rents', 'expenses', 'net', 'interests', 'cash', 'late', 'invested'].map((key) => [key, sum(list.map((item) => item[key]))]));
    if (!range) return { year, properties: list, total };
    // Include structure-wide charges and loans without a property allocation.
    for (const op of range.building ? [] : operations) {
      if (EXPENSES.includes(op.category) && !op.key && !op.property) {
        total.expenses += record(op.date, 'expenses', roundAmount(op.amount - (op.vat || 0)), op.category);
      }
      if (op.category === 'loan_payment') {
        const loan = loans.find(item => isSame(item._id, op.loan));
        if (!loan?.key && !loan?.property) total.cash -= record(op.date, 'loans', op.amount);
      }
    }
    const net = roundAmount(total.rents - total.expenses);
    total.cash = roundAmount(total.cash + net - total.net);
    total.net = net;
    previous.net = roundAmount(previous.rents - previous.expenses);
    previous.cash = roundAmount(previous.net - previous.loans);
    return { properties: list, total, months, categories, previous, previousFrom, previousTo: addDays(from, -1) };
  }
}
