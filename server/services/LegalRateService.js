import config from '../config.js';
import db, { id } from '../db/connection.js';
import * as legalrates from '../db/legalrates.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { KNOWN_RATES, getHalfYear, getHalfYearStart, getNextHalfYear, isPeriod, isRate, readRates } from './legalrates.js';
import { runAlone } from './lock.js';
import { addDays, getToday } from './scirules.js';

export const SOURCE = 'https://www.service-public.gouv.fr/particuliers/vosdroits/F783';
const TIMEOUT = 30000;
const MAX_LENGTH = 5000000;
const EARLY_DAYS = 15; // The order comes some days before the half-year
const LATE_DAYS = 21; // Then the administrators are told that nothing was found
const CHECKS = 3; // Known rates which have to be the same on the page

const formatPeriod = (period) => period.split('-').reverse().join('/');

/**
 * Legal interest rates. The next one is read on service-public.fr, only when it is missing, and can be used at once with
 * the mark `not confirmed`, until an administrator confirms it.
 */
export default class LegalRateService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** The confirmed rates, by half-year. */
  async getRates() {
    const confirmed = (await legalrates.getAll()).filter(({ state }) => state === 'confirmed');
    return { ...KNOWN_RATES, ...Object.fromEntries(confirmed.map(({ period, rate }) => [period, rate])) };
  }

  /** Found but not confirmed yet: the managers can already use them, marked as not confirmed. */
  async getProposed() {
    return Object.fromEntries((await legalrates.getAll()).filter(({ state }) => state === 'proposed').map(({ period, rate }) => [period, rate]));
  }

  /** The half-years whose rate should exist now: every one after the known rates, and the next one just before it. */
  getExpected(today = getToday()) {
    const periods = [];
    let start = getNextHalfYear(getHalfYearStart(Object.keys(KNOWN_RATES).sort().at(-1)));
    for (; start <= addDays(today, EARLY_DAYS); start = getNextHalfYear(start)) {
      periods.push(getHalfYear(start));
    }
    return periods;
  }

  async getAll() {
    const stored = await legalrates.getAll();
    const known = Object.entries(KNOWN_RATES).map(([period, rate]) => ({ period, rate, state: 'confirmed' }));
    const missing = this.getExpected().map((period) => ({ period, state: 'missing' }));
    const rates = new Map([...missing, ...known, ...stored.map(({ _id, user, ...values }) => values)].map((item) => [item.period, item]));
    return { rates: [...rates.values()].sort((a, b) => b.period.localeCompare(a.period)), search: config.legalRatesSearch, source: SOURCE };
  }

  /** By an administrator, for a rate which was found or not. */
  async confirm(period, { rate }, user) {
    const value = rate === undefined || rate === null || rate === '' ? NaN : Number(rate);
    if (!isPeriod(period) || !isRate(value)) {
      throw new InvalidRequestError('The half-year or the rate is not valid.');
    }
    if (getHalfYearStart(period) > getNextHalfYear(getToday())) {
      throw new InvalidRequestError('This half-year is too far.');
    }
    return runAlone('legalrates', async () => {
      const previous = await legalrates.getByPeriod(period);
      this.logger.info('Confirming the legal rate of ' + period + ': ' + value);
      await legalrates.save({ period, state: 'confirmed', rate: value, confirmed: new Date(), user: id(user._id.toString()), ...(previous?.found && { found: previous.found }) });
      return { period, rate: value };
    });
  }

  async fetchPage() {
    const response = await fetch(SOURCE, { headers: { accept: 'text/html' }, signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) {
      throw new Error('The page answered ' + response.status);
    }
    return (await response.text()).slice(0, MAX_LENGTH);
  }

  /** The page may change: its other rates have to be the ones which are already known. */
  async readPage() {
    let found;
    try {
      found = readRates(await this.fetchPage());
    } catch (error) {
      this.logger.error(error);
      throw new RuleError('rate_unreachable', 'The page of the rates cannot be read.');
    }
    const compared = Object.entries(await this.getRates()).filter(([period]) => found[period] !== undefined);
    if (compared.length < CHECKS || compared.some(([period, rate]) => rate !== found[period])) {
      throw new RuleError('rate_page', 'The page of the rates does not have the known rates anymore.');
    }
    return found;
  }

  /** Read the missing rates, asked by an administrator or every day. Returns the half-years which were found. */
  async search(today = getToday()) {
    if (!config.legalRatesSearch) {
      throw new RuleError('rate_search', 'The search is off on this server.');
    }
    const getWanted = async () => {
      const known = await this.getRates();
      return this.getExpected(today).filter((period) => known[period] === undefined);
    };
    if ((await getWanted()).length === 0) {
      return { found: [] };
    }
    const page = await this.readPage();
    return runAlone('legalrates', async () => {
      // One may have been confirmed meanwhile
      const found = (await getWanted()).filter((period) => isRate(page[period]));
      for (const period of found) {
        const previous = await legalrates.getByPeriod(period);
        await legalrates.save({ period, state: 'proposed', rate: page[period], found: new Date() });
        if (previous?.state !== 'proposed' || previous.rate !== page[period]) {
          await this.notify('legalrate', formatPeriod(period) + ' : ' + String(page[period]).replace('.', ',') + ' %');
        }
      }
      return { found };
    });
  }

  /** Every day. Nothing is asked while no rate is missing, or while one waits for its confirmation. */
  async runDaily(today = getToday()) {
    const known = { ...await this.getRates(), ...await this.getProposed() };
    if (config.legalRatesSearch && this.getExpected(today).some((period) => known[period] === undefined)) {
      await this.search(today).catch((error) => this.logger.warn('The legal rate was not found: ' + error.message));
    }
    const period = getHalfYear(today);
    if (addDays(getHalfYearStart(period), LATE_DAYS) <= today && known[period] === undefined && !await legalrates.getByPeriod(period)) {
      await legalrates.save({ period, state: 'missing' });
      await this.notify('legalrate_missing', formatPeriod(period));
    }
  }

  async notify(type, label) {
    const admins = await db.get('users').find({ roles: 'ROLE_ADMIN' });
    await this.container.get('notification').pushNotificationToUsers(admins.map(({ _id }) => _id), {
      title: 'notif.' + type, description: 'notif.' + type + '_descr', icon: 'percent', category: 'other', label, route: '/admin/legalrates'
    }).catch((error) => this.logger.error(error));
  }
}
