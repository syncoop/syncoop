import { roundAmount } from './AccountingService.js';
import { addMonths, toDay } from './scirules.js';

const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));

/* ---- Deficits ---- */

/** Use the oldest deficits first: { rest, used }. The ones which are too old are lost. */
export function useDeficits(deficits, profit, year, years = 10) {
  let left = Math.max(0, profit);
  const rest = deficits.filter((item) => item.year >= year - years && item.amount > 0).sort((a, b) => a.year - b.year).map((item) => {
    const used = Math.min(left, item.amount);
    left = roundAmount(left - used);
    return { year: item.year, amount: roundAmount(item.amount - used) };
  }).filter(({ amount }) => amount > 0);
  return { rest, used: roundAmount(Math.max(0, profit) - left) };
}

/* ---- Unfurnished rentals ---- */

/** Flat rate for the property income (micro-foncier): limit of the yearly receipts, and allowance. */
export const PROPERTY_MICRO = { limit: 15000, allowance: 0.3 };
const GLOBAL_LIMIT = 10700;
const ENERGY_LIMIT = 21400;
const ENERGY_YEARS = [2023, 2027];

/** Part of a deficit used on the whole income of the household: it can be higher with energy renovation works. */
export const getGlobalLimit = (year, energyworks = 0) => (year >= ENERGY_YEARS[0] && year <= ENERGY_YEARS[1] ? Math.min(ENERGY_LIMIT, GLOBAL_LIMIT + energyworks) : GLOBAL_LIMIT);

/**
 * Result of the unfurnished rentals of one owner. The receipts first cover the interests: the rest of the interests is only used on the next
 * property incomes, during ten years, like what is above the limit of the other expenses.
 */
export function getPropertyResult({ gross, expenses, interests, deficits = [], year, energyworks = 0, micro = false }) {
  const allowance = micro ? roundAmount(Math.max(0, gross) * PROPERTY_MICRO.allowance) : 0;
  const profit = micro ? roundAmount(gross - allowance) : roundAmount(gross - expenses - interests);
  const { rest, used } = useDeficits(deficits, profit, year);
  const deficit = Math.max(0, -profit);
  const global = Math.min(roundAmount(deficit - Math.min(deficit, Math.max(0, roundAmount(interests - gross)))), getGlobalLimit(year, energyworks));
  const kept = roundAmount(deficit - global);
  if (kept > 0) {
    rest.push({ year, amount: kept });
  }
  return { micro, gross, expenses, interests, allowance, profit, useddeficits: used, global: roundAmount(global), taxable: roundAmount(Math.max(0, profit) - used), deficits: rest };
}

/* ---- Social levies ---- */

const SOCIAL_RATE = 17.2;
/** Property income and gains: 17.2%. Furnished rentals of an owner who is not professional: 18.6% (law 2025-1403, article 12). */
export const getSocialRate = (kind, year) => (kind === 'furnished' && year >= 2025 ? 18.6 : SOCIAL_RATE);
export const getSocialLevies = (kind, taxable, year) => {
  const rate = getSocialRate(kind, year);
  return { rate, amount: roundAmount(Math.max(0, taxable) * rate / 100) };
};

/* ---- Capital gains ---- */

const GAIN_RATE = 19;
const EXEMPT_PRICE = 15000;
const FLAT_COSTS = 0.075;
const FLAT_WORKS = 0.15;
/** Tax on the high gains (article 1609 nonies G of the CGI): up to each amount, a rate, less a part of what is missing to reach it. */
const SURTAX = [
  [60000, 0.02, 1 / 20], [100000, 0.02], [110000, 0.03, 1 / 10], [150000, 0.03], [160000, 0.04, 0.15], [200000, 0.04], [210000, 0.05, 0.2], [250000, 0.05], [260000, 0.06, 0.25], [Infinity, 0.06]
];

export function getSurtax(gain) {
  if (!(gain > 50000)) {
    return 0;
  }
  const [limit, rate, smoothing = 0] = SURTAX.find(([max]) => gain <= max);
  return roundAmount(gain * rate - (smoothing ? (limit - gain) * smoothing : 0));
}

/** Whole years between two days. */
export function getOwnedYears(from, to) {
  let years = toDay(to).getUTCFullYear() - toDay(from).getUTCFullYear();
  if (addMonths(from, 12 * years) > toDay(to)) {
    --years;
  }
  return Math.max(0, years);
}

/** Parts of the gain which are exempted for the years of ownership, in percents: income tax, and social levies. */
export function getGainAllowances(years) {
  const middle = Math.min(Math.max(years - 5, 0), 16); // From the 6th to the 21st year
  const income = years >= 22 ? 100 : middle * 6;
  const social = years >= 30 ? 100 : middle * 1.65 + (years >= 22 ? 1.6 : 0) + Math.max(0, years - 22) * 9;
  return { income, social: Math.round(Math.min(100, social) * 100) / 100 };
}

/**
 * Estimate of the taxes on the sale of a property by a person, or by a company with the income tax.
 * - salecosts: paid by the seller
 * - purchasecosts, works: actual amounts. The flat ones are used when they are better
 * - depreciation: deducted before from the furnished rental income
 * - exempted: part of the gain without any tax, in percents, such as the one of a main home
 */
export function getCapitalGain({ price, salecosts = 0, purchase, purchasecosts = 0, works = 0, depreciation = 0, years, exempted = 0 }) {
  const costs = Math.max(purchasecosts, roundAmount(purchase * FLAT_COSTS));
  const improvement = years > 5 ? Math.max(works, roundAmount(purchase * FLAT_WORKS)) : works;
  const netprice = roundAmount(price - salecosts);
  const cost = roundAmount(purchase + costs + improvement - depreciation);
  const gain = roundAmount(netprice - cost);
  const allowances = getGainAllowances(years);
  const exempt = price <= EXEMPT_PRICE;
  const getTaxable = (allowance) => (exempt ? 0 : roundAmount(Math.max(0, gain) * (100 - exempted) / 100 * (100 - allowance) / 100));
  const [taxable, socialbase] = [getTaxable(allowances.income), getTaxable(allowances.social)];
  const taxes = { income: roundAmount(taxable * GAIN_RATE / 100), social: roundAmount(socialbase * SOCIAL_RATE / 100), surtax: getSurtax(taxable) };
  return {
    years, price, netprice, purchase, costs, flatcosts: costs > purchasecosts, works: improvement, flatworks: improvement > works, depreciation, cost, gain, exempt, exempted: exempt ? 0 : roundAmount(Math.max(0, gain) * exempted / 100), allowances, taxable, socialbase, taxes, total: sum(Object.values(taxes))
  };
}

/* ---- VAT of the tourist rentals ---- */

/** With hotel services: 10% on the stays, unless the receipts are under the limits of the exemption for the small businesses. */
export const STAY_VAT = 10;
export const COMMISSION_VAT = 20;
export const VAT_LIMITS = { limit: 85000, higher: 93500 };
/** The whole activity is declared, and not only the commissions of the foreign platforms. */
export const isVatLiable = ({ vat, vatscope } = {}) => !!vat && vatscope !== 'commissions';
export const getIncludedVat = (amount, rate) => roundAmount(amount - amount / (1 + rate / 100));
