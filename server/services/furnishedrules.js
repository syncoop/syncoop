import { divideAmount, roundAmount } from './AccountingService.js';
import { useDeficits } from './ownerrules.js';
import { addDays, addMonths, countDays, toDay } from './scirules.js';

/* ---- Leases ---- */

/**
 * Kinds of leases, with the rules of the law of July 6th, 1989 for the main home of a tenant.
 * - deposit: months of rent, without the charges. Nothing when it is free
 * - minmonths, maxmonths: length of the leases which end by themselves
 * - flat: the charges have a fixed amount, without settlement
 */
export const LEASE_KINDS = {
  empty: { dwelling: true, deposit: 1 },
  furnished: { dwelling: true, furnished: true, deposit: 2 },
  student: { dwelling: true, furnished: true, deposit: 2, maxmonths: 9 },
  mobility: { dwelling: true, furnished: true, deposit: 0, minmonths: 1, maxmonths: 10, flat: true },
  commercial: { dwelling: false },
  professional: { dwelling: false }, // Liberal professions: article 57 A of the law of December 23rd, 1986
  shortterm: { dwelling: false, maxmonths: 36 }, // Article L. 145-5 of the code de commerce
  parking: { dwelling: false },
  rural: { dwelling: false }, // Farmland and farm buildings: the contract is not written here, only its rents are followed
  other: {} // Second home, housing for a company...
};

/** The owners in their own name mostly have furnished dwellings, but not only. */
export const getDefaultKind = ({ type }, regime) => {
  if (type === 'dwelling') {
    return regime === 'bic' ? 'furnished' : 'empty';
  }
  return ['commercial', 'parking'].includes(type) ? type : 'other';
};
export const getLeaseRules = (lease, property) => LEASE_KINDS[lease.kind || getDefaultKind(property)];
/** A parking space can be rented with a furnished dwelling. */
export const isFurnished = ({ kind, furnished }) => !!LEASE_KINDS[kind]?.furnished || (['other', 'parking'].includes(kind) && !!furnished);

/** Code of the rule which is not respected, or undefined. */
export function checkLeaseRules(lease, property, isNew = true) {
  const rules = getLeaseRules(lease, property);
  const { startdate, enddate, tenants = [], index, flatcharges } = lease;
  if (rules.dwelling !== undefined && rules.dwelling !== (property.type === 'dwelling')) {
    return 'lease_kind';
  }
  // The rent of a farm is for a year, and paid after the months it is for. It follows its own index, or the one of the dwellings for a house
  const isRural = lease.kind === 'rural';
  if (isRural !== (lease.paymentmonths?.length > 0)) {
    return 'lease_paymentmonths';
  }
  if (index && ((index.type === 'INF') !== /^\d{4}$/.test(index.quarter) || (isRural ? !['INF', 'IRL'].includes(index.type) : index.type === 'INF'))) {
    return 'lease_index';
  }
  if (rules.maxmonths) {
    const end = enddate && toDay(enddate);
    if (!end || end > addDays(addMonths(toDay(startdate), rules.maxmonths), -1) || (isNew && rules.minmonths && end < addDays(addMonths(toDay(startdate), rules.minmonths), -1))) {
      return 'lease_duration';
    }
  }
  if (lease.kind === 'mobility' && index) {
    return 'lease_mobility';
  }
  if (Boolean(flatcharges) !== true && rules.flat) {
    return 'charges_flat';
  }
  // Unfurnished, only for a shared home
  return flatcharges && lease.kind === 'empty' && tenants.length < 2 ? 'charges_flat' : undefined;
}

/* ---- Furnished rentals in a company with the income tax ---- */

export const COMMERCIAL_SHARE = 0.1;

/**
 * An SCI with the income tax can have some furnished rentals: up to 10% of its receipts without VAT, in the year or on average with the three
 * previous ones (BOI-IS-CHAMP-10-30, 320 and 330). Beyond it, the corporate tax applies.
 */
export function getCommercialShare(receipts, year) {
  const pick = (count) => receipts.filter((item) => item.year <= year && item.year > year - count);
  const getShare = (list) => {
    const total = list.reduce((sum, item) => sum + item.total, 0);
    return total > 0 ? list.reduce((sum, item) => sum + item.furnished, 0) / total : 0;
  };
  const [share, average] = [getShare(pick(1)), getShare(pick(4))];
  const isOver = (value) => value > COMMERCIAL_SHARE + 1e-9;
  const getState = () => {
    if (share === 0) {
      return 'none';
    }
    return isOver(share) ? (isOver(average) ? 'exceeded' : 'average') : (share > COMMERCIAL_SHARE * 0.8 ? 'close' : 'ok');
  };
  return { share, average, state: getState() };
}

/* ---- Furnished rentals of an owner in their own name ---- */

/** Receipts of the household above which the activity can be professional. */
export const PROFESSIONAL_LIMIT = 23000;
const MIN_ALLOWANCE = 305;
/** Limits of the flat rate regime, from the income of the given year. `tourism` is for the tourist rentals without classification. */
const MICRO = [
  { from: 2026, limit: 83600, tourism: 15000 },
  { from: 2025, limit: 77700, tourism: 15000 }
];
const ALLOWANCES = { long: 0.5, classified: 0.5, tourism: 0.3 };

export const getMicroLimits = (year) => {
  const { limit, tourism } = MICRO.find(({ from }) => year >= from) || MICRO.at(-1);
  return { limit, tourism };
};

/** Flat rate regime. `receipts` is { long, classified, tourism }. It is lost once the receipts of the two previous years are both too high. */
export function getMicroResult({ receipts, previous = [], year }) {
  const limits = getMicroLimits(year);
  const getTotal = (item) => roundAmount(Object.keys(ALLOWANCES).reduce((sum, key) => sum + (item[key] || 0), 0));
  const isOver = (item) => !!item && (getTotal(item) > limits.limit || item.tourism > limits.tourism);
  const total = getTotal(receipts);
  const flat = Object.entries(ALLOWANCES).reduce((sum, [key, rate]) => sum + (receipts[key] || 0) * rate, 0);
  const allowance = roundAmount(Math.min(Math.max(0, total), Math.max(MIN_ALLOWANCE, flat)));
  return { limits, allowed: !(isOver(previous[0]) && isOver(previous[1])), over: isOver(receipts), allowance, taxable: roundAmount(total - allowance) };
}

/**
 * Real regime. The depreciation never makes a deficit: it is limited to the rents less the charges of the property (article 39 C of the CGI),
 * and the rest is kept without limit of time. A deficit is used on the same income during ten years, or on the whole income of a
 * professional owner.
 * - rents: rents and charges of the tenants, charges: the ones of the properties, others: other income less other charges
 */
export function getFurnishedResult({ rents, charges, others = 0, depreciation, deferred = 0, deficits = [], year, professional = false }) {
  const limit = roundAmount(Math.max(0, rents - charges));
  const available = roundAmount(depreciation + deferred);
  const deducted = roundAmount(Math.min(limit, available));
  const profit = roundAmount(rents - charges + others - deducted);
  return {
    depreciation: roundAmount(depreciation), previousdeferred: roundAmount(deferred), limit, deducted, deferred: roundAmount(available - deducted), profit,
    ...useLosses({ profit, deficits, year, professional })
  };
}

/** What is left of a profit after the deficits of the previous years, and the deficits for the next ones. */
function useLosses({ profit, deficits, year, professional }) {
  const { rest, used: usedlosses } = useDeficits(deficits, professional ? 0 : profit, year);
  if (profit < 0 && !professional) {
    rest.push({ year, amount: -profit });
  }
  return { usedlosses, taxable: roundAmount(profit - usedlosses), deficits: rest, losses: sum(rest) };
}

const sum = (list) => roundAmount(list.reduce((total, { amount }) => total + amount, 0));

/**
 * The same result for each owner, in joint ownership: their part of the profit, less their own deficits, unless they are professional.
 * With the flat rate the deficits only wait.
 */
export function divideFurnishedResult({ micro, profit, taxable, year }, people) {
  const parts = divideAmount(micro ? taxable : profit, people.map(({ quota }) => quota));
  const owners = people.map(({ deficits = [], professional = false, ...person }, index) => ({
    ...person, professional, profit: parts[index],
    ...(micro ? { usedlosses: 0, taxable: parts[index], deficits, losses: sum(deficits) } : useLosses({ profit: parts[index], deficits, year, professional }))
  }));
  const years = Map.groupBy(owners.flatMap(({ deficits }) => deficits), (item) => item.year);
  const add = (key) => roundAmount(owners.reduce((total, owner) => total + owner[key], 0));
  return { owners, usedlosses: add('usedlosses'), taxable: add('taxable'), losses: add('losses'), deficits: [...years].sort(([a], [b]) => a - b).map(([key, list]) => ({ year: key, amount: sum(list) })) };
}

/* ---- Tourist rentals ---- */

/** Nights that a main home can be rented by year, unless the city chose less. */
export const NIGHTS_LIMIT = 120;

/** Part of the nights of a period in a calendar year. The last day is the one of the departure, or the last night. */
export function getYearNights({ fromdate, todate, nights }, year) {
  const [start, end] = [new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 11, 31))];
  const from = new Date(Math.max(start, toDay(fromdate)));
  const to = new Date(Math.min(end, toDay(todate)));
  if (from > to) {
    return 0;
  }
  if (toDay(fromdate) >= start && toDay(todate) <= end) {
    return nights;
  }
  // The nights before the end of the year are counted by its own year, the others are the rest
  const before = (day) => (toDay(fromdate) > day ? 0 : Math.min(nights, Math.round(nights * countDays(fromdate, Math.min(day, toDay(todate))) / countDays(fromdate, todate))));
  return before(end) - before(addDays(start, -1));
}
