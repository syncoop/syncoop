import config from '../config.js';

/**
 * Legal interest rate of each half-year, in percents by year. This is the one of the creditors which are not private people: a condominium
 * or an SCI. An order gives it every half-year; the next ones can be added with the environment, or given by the manager.
 */
const RATES = { '2023-1': 2.06, '2023-2': 4.22, '2024-1': 5.07, '2024-2': 4.92, '2025-1': 3.71, '2025-2': 2.76, '2026-1': 2.62, '2026-2': 2.75 };

export const getLegalRates = () => ({ ...RATES, ...config.legalRates });

export const isRate = (value) => typeof value === 'number' && value >= 0 && value <= 30;

export const getHalfYear = (date) => date.getUTCFullYear() + (date.getUTCMonth() < 6 ? '-1' : '-2');

/** First day of the next half-year. */
export const getNextHalfYear = (date) => new Date(date.getUTCMonth() < 6 ? Date.UTC(date.getUTCFullYear(), 6, 1) : Date.UTC(date.getUTCFullYear() + 1, 0, 1));
