import config from '../config.js';
import { divideAmount, roundAmount } from './AccountingService.js';

/** The rules and accounts of the SCI, instead of the ones of the condominiums of the country. */
export const SCI_REGION = 'fr-sci';

const DAY = 24 * 3600 * 1000;

/** The dates are stored by day, at midnight UTC. */
export const toDay = (date) => {
  const day = new Date(date);
  day.setUTCHours(0, 0, 0, 0);
  return day;
};
/** The current day where the users are: between midnight and two o'clock in France, it is not the one of UTC. */
export const getToday = (now = new Date()) => new Date(new Date(now).toLocaleDateString('en-CA', { timeZone: config.timeZone }) + 'T00:00:00.000Z');
export const formatDay = (day, language) => new Date(day).toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' });
/** Parts of the properties of a building: the given ones, or else their areas when all of them are known, or else the same for each one. */
export function getBuildingShares(properties) {
  const get = (read) => properties.map((property) => ({ item: property._id, value: Number(read(property)) || 0 })).filter(({ value }) => value > 0);
  const given = get(({ share }) => share);
  const areas = get(({ area }) => area);
  return given.length > 0 ? given : (areas.length === properties.length ? areas : get(() => 1));
}
export const addDays = (date, count) => new Date(toDay(date).getTime() + count * DAY);
/** The accounting year of today, as long as it can still change. */
export const isRunning = ({ state, fromdate, todate }, today = getToday()) => state !== 'closed' && toDay(fromdate) <= today && toDay(todate) >= today;
export const countDays = (from, to) => Math.max(0, Math.round((toDay(to) - toDay(from)) / DAY) + 1);
export const getMonth = (date) => new Date(date).toISOString().slice(0, 7);
export const getMonthStart = (month) => new Date(month + '-01T00:00:00.000Z');
export const getMonthEnd = (month) => {
  const date = getMonthStart(month);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return addDays(date, -1);
};
/** Same day of another month, or the last day of a shorter one. */
export const addMonths = (date, count) => {
  const first = getMonthStart(getMonth(date));
  first.setUTCMonth(first.getUTCMonth() + count);
  const day = Math.min(new Date(date).getUTCDate(), getMonthEnd(getMonth(first)).getUTCDate());
  return addDays(first, day - 1);
};

/* ---- Shares ---- */

const RIGHTS = { full: ['usufruct', 'bare'], usufruct: ['usufruct'], bare: ['bare'] };

const sortMoves = (moves) => [...moves].sort((a, b) => new Date(a.date) - new Date(b.date) || a._id.toString().localeCompare(b._id.toString()));

/**
 * Shares of each associate at the end of the given day, as { usufruct, bare }: both for the full ownership.
 * Throws a RangeError when an associate gives shares they do not have.
 */
export function getHoldings(moves, date = undefined) {
  const holdings = new Map();
  const add = (associate, right, count) => {
    const key = associate.toString();
    const holding = holdings.get(key) || { usufruct: 0, bare: 0 };
    RIGHTS[right].forEach((part) => {
      holding[part] += count;
      if (holding[part] < 0) {
        throw new RangeError('Not enough shares.');
      }
    });
    holdings.set(key, holding);
  };
  sortMoves(moves).filter((move) => date === undefined || toDay(move.date) <= toDay(date)).forEach(({ from, to, right, count }) => {
    if (from) {
      add(from, right, -count);
    }
    if (to) {
      add(to, right, count);
    }
  });
  return holdings;
}

export const getShareTotal = (holdings) => [...holdings.values()].reduce((sum, { bare }) => sum + bare, 0);

/** Days multiplied by shares over a period, for a result divided according to the time. */
export function getShareDays(moves, fromdate, todate) {
  const days = new Map();
  const changes = sortMoves(moves).map(({ date }) => toDay(date)).filter((date) => date > toDay(fromdate) && date <= toDay(todate));
  const starts = [toDay(fromdate), ...changes];
  starts.forEach((start, index) => {
    const end = (index + 1 < starts.length) ? addDays(starts[index + 1], -1) : toDay(todate);
    const count = countDays(start, end);
    getHoldings(moves, start).forEach(({ usufruct, bare }, key) => {
      const sum = days.get(key) || { usufruct: 0, bare: 0 };
      days.set(key, { usufruct: sum.usufruct + usufruct * count, bare: sum.bare + bare * count });
    });
  });
  return days;
}

/* ---- Loans ---- */

/** Constant payments: the last one takes the difference due to the rounding. */
export function getLoanSchedule({ amount, rate, months, firstdate, insurance = 0, every = 1 }) {
  // `months` is the number of payments, one each `every` months
  const monthly = Number(rate) / 100 / 12 * every;
  const payment = monthly > 0 ? roundAmount(amount * monthly / (1 - Math.pow(1 + monthly, -months))) : roundAmount(amount / months);
  const schedule = [];
  let remaining = Number(amount);
  for (let n = 1; n <= months; ++n) {
    const interest = roundAmount(remaining * monthly);
    const capital = (n === Number(months)) ? remaining : Math.min(remaining, roundAmount(payment - interest));
    remaining = roundAmount(remaining - capital);
    schedule.push({ n, date: addMonths(firstdate, (n - 1) * every), interest, capital, insurance: roundAmount(insurance), total: roundAmount(interest + capital + insurance), remaining });
  }
  return schedule;
}

/* ---- Rents ---- */

/** The rent and the charges of a day: the last ones which started. */
export function getLeaseTerms(lease, date) {
  return [...lease.terms].sort((a, b) => new Date(a.date) - new Date(b.date)).findLast((term) => toDay(term.date) <= toDay(date)) || lease.terms[0];
}

/**
 * Part of a yearly rent paid after the months it is for, such as a farm: undefined when nothing is due this month. The first and the last ones
 * are reduced when the lease starts or ends in between.
 */
function getInstalment(lease, month) {
  const months = [...lease.paymentmonths].sort((a, b) => a - b);
  const position = months.indexOf(Number(month.slice(5)));
  if (position < 0) {
    return undefined;
  }
  const duedate = addDays(getMonthStart(month), lease.paymentday - 1);
  const start = addMonths(duedate, position > 0 ? months[position - 1] - months[position] : months.at(-1) - months[position] - 12);
  const end = addDays(duedate, -1);
  const from = new Date(Math.max(start, toDay(lease.startdate)));
  const to = new Date(Math.min(end, lease.enddate ? toDay(lease.enddate) : end));
  if (from > to) {
    return undefined;
  }
  const terms = getLeaseTerms(lease, duedate);
  const ratio = countDays(from, to) / countDays(start, end);
  // The last one of the year has the cents which are left
  const getPart = (total) => {
    const part = roundAmount(total / months.length);
    return roundAmount((position === months.length - 1 ? total - part * position : part) * ratio);
  };
  return { period: month, fromdate: duedate, todate: duedate, covers: { fromdate: from, todate: to }, rent: getPart(terms.rent), charges: getPart(terms.charges) };
}

/** Usual payment of a tenant, without the VAT. */
export const getUsualCall = ({ paymentmonths }, { rent, charges }) => roundAmount((rent + charges) / (paymentmonths?.length || 1));

/** Rent and charges of a month, according to the number of days when the lease starts or ends during it. */
export function getMonthlyCall(lease, month) {
  if (lease.paymentmonths) {
    return getInstalment(lease, month);
  }
  const start = getMonthStart(month);
  const end = getMonthEnd(month);
  const from = new Date(Math.max(start, toDay(lease.startdate)));
  const to = new Date(Math.min(end, lease.enddate ? toDay(lease.enddate) : end));
  if (from > to) {
    return undefined;
  }
  const { rent, charges } = getLeaseTerms(lease, from);
  const ratio = countDays(from, to) / countDays(start, end);
  return { period: month, fromdate: from, todate: to, rent: roundAmount(rent * ratio), charges: roundAmount(charges * ratio) };
}

/** The settlements are for a year and the rents for a month, also when they are corrected. */
export const isSettlement = ({ period }) => period.length === 4;

/**
 * Give the payments of a lease to its calls, the oldest ones first, and to the rent before the charges. A call in favour of the tenant
 * (after a settlement of the charges) is used as a payment, without money received. A credit note first reduces what is still due on the invoices
 * it corrects: only the rest is used as a payment.
 * Returns the paid amount by call, and what each payment was used for. What remains is an advance.
 */
export function allocatePayments(calls, payments) {
  const byDate = (a, b) => new Date(a.date) - new Date(b.date) || a._id.toString().localeCompare(b._id.toString());
  const getTotal = ({ rent, charges, vat = 0, fees = 0 }) => roundAmount(rent + charges + vat + fees);
  const dues = calls.filter((call) => getTotal(call) > 0)
    .map((call) => ({ ...call, date: call.duedate, left: { rent: roundAmount(call.rent), charges: roundAmount(call.charges), vat: roundAmount(call.vat || 0), fees: roundAmount(call.fees || 0) }, credited: { rent: 0, charges: 0, vat: 0 } }))
    .sort(byDate);
  const credits = calls.filter((call) => getTotal(call) < 0)
    .map((call) => ({ _id: call._id, date: call.duedate, amount: -getTotal(call), credit: true, corrects: call.corrects, rentshare: call.rent / (call.rent + call.charges), parts: { rent: -call.rent, charges: -call.charges, vat: -(call.vat || 0) } }));
  const reduce = ({ corrects, amount, parts }) => {
    const own = dues.filter((due) => [due._id, due.corrects].some((item) => item && item.toString() === corrects.toString()));
    let left = amount;
    // The same part of the invoice first, then the others
    for (const limits of [{ ...parts }, undefined]) {
      for (const due of own) {
        for (const part of ['vat', 'rent', 'charges']) {
          const credited = Math.max(0, Math.min(left, due.left[part], limits ? limits[part] : Infinity));
          due.left[part] = roundAmount(due.left[part] - credited);
          due.credited[part] = roundAmount(due.credited[part] + credited);
          left = roundAmount(left - credited);
          if (limits) {
            limits[part] = roundAmount(limits[part] - credited);
          }
        }
      }
    }
    return left;
  };
  const allocations = [];
  const use = ({ corrects, parts, ...values }) => {
    const source = corrects ? { ...values, amount: reduce({ corrects, parts, amount: values.amount }) } : values;
    const uses = [];
    let left = source.amount;
    for (const due of dues) {
      // Each payment has its part of the VAT
      const rest = getTotal(due.left);
      const share = left >= rest ? due.left.vat : Math.max(roundAmount(Math.min(due.left.vat, left * (due.vat || 0) / getTotal(due))), roundAmount(left - due.left.rent - due.left.charges - due.left.fees));
      const used = { rent: 0, charges: 0, vat: 0, fees: 0 };
      for (const part of ['vat', 'rent', 'charges', 'fees']) {
        const amount = Math.max(0, Math.min(left, due.left[part], part === 'vat' ? share : Infinity));
        due.left[part] = roundAmount(due.left[part] - amount);
        used[part] = amount;
        left = roundAmount(left - amount);
        if (amount > 0) {
          due.lastpayment = source.date;
        }
      }
      if (getTotal(used) > 0) {
        uses.push({ due, used });
      }
    }
    const total = (part) => roundAmount(uses.reduce((sum, { used }) => sum + used[part], 0));
    if (source.amount > 0) {
      allocations.push({ ...source, rent: total('rent'), charges: total('charges'), vat: total('vat'), fees: total('fees'), advance: left, refunds: [], returned: [], uses });
    }
  };
  /** Money given back to the tenant, or never received at the end: from the advances, then from the last payments, whose calls are due again. */
  const giveBack = ({ date, amount: wanted }) => {
    let left = wanted;
    for (const allocation of [...allocations].reverse()) {
      const amount = Math.min(left, allocation.advance);
      if (amount > 0) {
        allocation.advance = roundAmount(allocation.advance - amount);
        allocation.refunds.push({ date, amount });
        left = roundAmount(left - amount);
      }
    }
    // The payment of the same amount is probably the one which was refused by the bank
    const rank = ({ amount, credit }) => (credit ? 2 : Number(amount !== wanted));
    for (const { returned, uses } of [...allocations].reverse().sort((a, b) => rank(a) - rank(b))) {
      for (const { due, used } of [...uses].reverse()) {
        const taken = Math.min(left, getTotal(used));
        if (taken > 0) {
          const back = { rent: 0, charges: 0, vat: 0, fees: 0 };
          const share = roundAmount(used.vat * taken / getTotal(used));
          let rest = taken;
          for (const [part, limit] of [['vat', share], ['fees', Infinity], ['charges', Infinity], ['rent', Infinity], ['vat', Infinity]]) {
            const amount = Math.min(rest, used[part], limit);
            used[part] = roundAmount(used[part] - amount);
            due.left[part] = roundAmount(due.left[part] + amount);
            back[part] = roundAmount(back[part] + amount);
            rest = roundAmount(rest - amount);
          }
          returned.push({ date, amount: taken, ...back });
          left = roundAmount(left - taken);
        }
      }
    }
    return left;
  };
  // In the order of the dates, a refund after what was received the same day
  const refunds = payments.filter(({ amount }) => amount < 0).map(({ _id, date, amount }) => ({ _id, date, amount: -amount, refund: true }));
  const events = [...payments.filter(({ amount }) => amount > 0), ...credits, ...refunds].sort((a, b) => toDay(a.date) - toDay(b.date) || Number(!!a.refund) - Number(!!b.refund) || byDate(a, b));
  const early = [];
  for (const { refund, ...event } of events) {
    if (refund) {
      const amount = giveBack(event);
      early.push(...(amount > 0 ? [{ ...event, amount }] : []));
    } else {
      use(event);
    }
  }
  // Given back before the payments
  const missing = early.map(giveBack);
  return {
    calls: new Map(dues.map(({ _id, left, lastpayment, credited, ...due }) => {
      const remaining = getTotal(left);
      return [_id.toString(), { remaining, paid: roundAmount(getTotal(due) - getTotal(credited) - remaining), lastpayment, ...(getTotal(credited) > 0 && { credited }) }];
    })),
    payments: allocations.map(({ uses, ...allocation }) => allocation),
    advance: roundAmount([...allocations.map(({ advance }) => advance), ...missing.map((amount) => -amount)].reduce((sum, amount) => sum + amount, 0))
  };
}

/** New rent with a reference index, rounded to the cent. */
export const reviseRent = (rent, previous, index) => roundAmount(Number(rent) * Number(index) / Number(previous));

/* ---- Fixed assets ---- */

/** Number of days with months of 30 days, as usual for the depreciation. Both days are included. */
function countCommercialDays(from, to) {
  const last = addDays(to, 1);
  const start = toDay(from);
  const day = (date) => Math.min(30, date.getUTCDate());
  return Math.max(0, (last.getUTCFullYear() - start.getUTCFullYear()) * 360 + (last.getUTCMonth() - start.getUTCMonth()) * 30 + day(last) - day(start));
}

/** Linear depreciation since the start of use, at the end of the given day. The land is never depreciated. */
export function getDepreciation({ value, years, startdate, disposaldate }, date) {
  if (!(years > 0)) {
    return 0;
  }
  const end = disposaldate && toDay(disposaldate) < toDay(date) ? disposaldate : date;
  return Math.min(roundAmount(value), roundAmount(value / years * countCommercialDays(startdate, end) / 360));
}

/* ---- Corporate tax ---- */

export const TAX = { normal: 0.25, reduced: 0.15, threshold: 42500, lossfloor: 1000000 };

/**
 * Estimate of the corporate tax. The previous losses are used first, up to 1 000 000 € and half of the profit above it.
 * The reduced rate only applies to a part of the profit, which depends on the length of the year.
 */
export function getCorporateTax({ profit, previouslosses = 0, months = 12, reduced = false }) {
  if (profit <= 0) {
    return { usedlosses: 0, base: 0, reducedbase: 0, tax: 0, losses: roundAmount(previouslosses - profit) };
  }
  const limit = profit <= TAX.lossfloor ? profit : TAX.lossfloor + (profit - TAX.lossfloor) / 2;
  const usedlosses = roundAmount(Math.min(previouslosses, limit));
  const base = Math.round(profit - usedlosses);
  const low = reduced ? Math.min(base, Math.round(TAX.threshold * months / 12)) : 0;
  return {
    usedlosses, base, reducedbase: low,
    tax: Math.round(low * TAX.reduced + (base - low) * TAX.normal),
    losses: roundAmount(previouslosses - usedlosses)
  };
}

/* ---- Income tax of the associates ---- */

/**
 * Share of the income of a year for each associate. A profit is for those who have the usufruct, a deficit for the bare owners.
 * By default only the shares at the end of the year count, even for the ones bought during it.
 */
export function shareIncome({ gross, expenses, interests }, moves, fromdate, todate, prorata = false) {
  const result = roundAmount(gross - expenses - interests);
  const right = result < 0 ? 'bare' : 'usufruct';
  const holdings = prorata ? getShareDays(moves, fromdate, todate) : getHoldings(moves, todate);
  const associates = [...getShareDays(moves, fromdate, todate).keys()];
  const weights = associates.map((key) => holdings.get(key)?.[right] || 0);
  const parts = [gross, expenses, interests].map((amount) => divideAmount(amount, weights));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return associates.map((associate, index) => ({
    associate,
    quota: total > 0 ? weights[index] / total : 0,
    gross: parts[0][index],
    expenses: parts[1][index],
    interests: parts[2][index],
    result: roundAmount(parts[0][index] - parts[1][index] - parts[2][index])
  }));
}
