import { roundAmount } from './AccountingService.js';
import { addDays, addMonths, getLeaseTerms, getMonthStart, getMonth, toDay } from './scirules.js';

// The aid of a month is paid at the beginning of the next one
const PAYMENT_DAY = 15;
// Unpaid rent since January 1st, 2027 (decrees of February 12th, 2026): the debt, or the months without being up to date
const DEBT_LIMIT = 450;
const DEBT_MONTHS = 3;
const REPORT_MONTHS = 2;

/** Part of a rent which the office pays to the owner instead of the tenant. */
export function getAidPart({ aid }, { type, todate, total }) {
  const isPaid = aid?.direct && type === 'rent' && !(aid.fromdate && toDay(todate) < toDay(aid.fromdate));
  return isPaid ? Math.min(aid.amount || 0, Math.max(0, total)) : 0;
}

/** Last day when the aid of a rent is only expected, and not late. */
export const getAidDate = ({ fromdate }) => addDays(addMonths(getMonthStart(getMonth(fromdate)), 1), PAYMENT_DAY - 1);

/**
 * Adds to the calls `aid`, what the office paid for them, `awaiting` when it did not pay yet, and `pending`, what the tenant does not owe on this day
 * for this reason.
 */
export function addAid(lease, calls, payments, today) {
  if (!lease.aid) {
    return calls;
  }
  const list = calls.map((call) => {
    const month = getMonth(addMonths(getMonthStart(getMonth(call.fromdate)), 1));
    const received = call.type === 'rent' ? payments.filter(({ payer, date, amount }) => payer === 'aid' && amount > 0 && getMonth(date) === month).reduce((sum, { amount }) => sum + amount, 0) : 0;
    const missing = today <= getAidDate(call) ? Math.max(0, roundAmount(getAidPart(lease, call) - received)) : 0;
    return { call, missing, aid: Math.min(roundAmount(received), Math.max(0, call.total)) };
  });
  // The payments go to the oldest rents: what is missing is then in the last ones
  const isDue = ({ duedate }) => toDay(duedate) < today;
  let left = roundAmount(list.filter(({ call }) => isDue(call)).reduce((sum, { missing }) => sum + missing, 0));
  return list.reverse().map(({ call, missing, aid }) => {
    const pending = call.type === 'fee' ? 0 : Math.max(0, Math.min(call.remaining, isDue(call) ? left : missing));
    if (isDue(call)) {
      left = roundAmount(left - pending);
    }
    return { ...call, ...(aid > 0 && { aid }), ...(missing > 0 && { awaiting: true }), ...(pending > 0 && { pending }) };
  }).reverse();
}

/**
 * Since when the debt has to be reported to the office. `getDebt(day)` is the debt at the end of a day, and `days` are the ones when it can change.
 * It is over once everything is paid.
 */
export function getArrears(getDebt, days, today) {
  let [owing, since] = [];
  const list = [...new Set([...days.map((day) => toDay(day).getTime()), today.getTime()])].filter((time) => time <= today.getTime()).sort((a, b) => a - b).map((time) => new Date(time));
  for (const [index, day] of list.entries()) {
    const debt = getDebt(day);
    if (debt <= 0) {
      [owing, since] = [];
      continue;
    }
    owing ||= day;
    const limit = addMonths(owing, DEBT_MONTHS);
    if (!since && debt > DEBT_LIMIT) {
      since = day;
    } else if (!since && (limit <= day || (list[index + 1] && limit < list[index + 1]))) {
      since = limit;
    }
  }
  if (!owing) return {};
  // The first overdue day is J+1. Partial payments do not restart the clock.
  const arrears = since && { since, limit: addMonths(since, REPORT_MONTHS) };
  let reminder;
  if (since && today >= addDays(owing, 29)) reminder = 'aid_arrears';
  else if (today >= addDays(owing, 14)) reminder = 'aid_contact';
  else if (today >= addDays(owing, 6)) reminder = 'aid_friendly';
  return { arrears, reminder };
}

/** Send only the most urgent outstanding reminder, even after missed daily runs. */
export function getAidNotice(arrears, noticed, today) {
  if (!arrears || arrears.reported) return;
  const urgent = addDays(arrears.limit, -5);
  const priority = addDays(arrears.limit, -15);
  if (today >= urgent) return noticed >= urgent ? undefined : 'aidurgent';
  if (today >= priority && !(noticed >= priority)) return 'aidarrears';
}

/** The rent of July, declared from July until March. Undefined when nothing is expected for this lease. */
export function getDeclaration(lease, today, isNext = false) {
  const month = today.getUTCMonth();
  if (month >= 3 && month <= 5 && !isNext) {
    return undefined;
  }
  const year = today.getUTCFullYear() - (month < 3 ? 1 : 0);
  const [start, end] = [new Date(Date.UTC(year, 6, 1)), new Date(Date.UTC(year, 11, 31))];
  const isGone = lease.enddate && toDay(lease.enddate) <= end && toDay(lease.enddate) < today;
  if (!lease.aid || isGone || toDay(lease.startdate) > new Date(Date.UTC(year, 6, 31))) {
    return undefined;
  }
  const { rent, charges } = getLeaseTerms(lease, new Date(Math.max(start, toDay(lease.startdate))));
  return { year, rent, charges, limit: end, done: (lease.aidsteps?.rent || 0) >= year };
}
