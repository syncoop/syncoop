import * as sci from '../db/sci.js';
import { divideAmount, roundAmount } from './AccountingService.js';
import { RuleError } from './errors.js';
import { getCommercialShare, getFurnishedResult, getMicroResult, isFurnished, PROFESSIONAL_LIMIT } from './furnishedrules.js';
import { toDay } from './scirules.js';
import { getSeasonReceipts } from './SeasonalService.js';

const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
// Fees of the activity, and not of the property: they do not count for the limit of the depreciation
const ACTIVITY_CODES = ['6226'];

/** Taxes of the furnished rentals: their part in an SCI with the income tax, and the result of an owner in their own name. */
export default class FurnishedService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /* ---- Company with the income tax ---- */

  /** Everything received, without VAT, by calendar year. */
  async getReceipts(condo) {
    const result = [];
    const add = (date, amount, values) => result.push({ year: toDay(date).getUTCFullYear(), amount: roundAmount(amount), ...values });
    for (const lease of await sci.leases.getAll(condo._id)) {
      const { received } = await this.container.get('rental').getAccount(lease);
      received.forEach(({ date, amount }) => add(date, amount / (1 + (lease.vat || 0) / 100), { furnished: isFurnished(lease), property: lease.property }));
    }
    for (const season of await sci.seasons.getAll(condo._id)) {
      add(season.paydate || season.todate, getSeasonReceipts(season), { furnished: true, property: season.property, commission: season.commission });
    }
    for (const { date, amount, vat = 0, property } of await sci.operations.getAll(condo._id, { state: 'confirmed', category: 'other_income' })) {
      add(date, amount - vat, { furnished: false, property });
    }
    return result;
  }

  async getShare(condo, year, receipts = undefined) {
    const all = receipts || await this.getReceipts(condo);
    const years = [...Map.groupBy(all, (item) => item.year)].map(([key, list]) => ({
      year: key, total: sum(list.map(({ amount }) => amount)), furnished: sum(list.filter((item) => item.furnished).map(({ amount }) => amount))
    }));
    const { total = 0, furnished = 0 } = years.find((item) => item.year === year) || {};
    return { year, total, furnished, ...getCommercialShare(years, year) };
  }

  /* ---- Owner in their own name ---- */

  isMicro({ company }) {
    return company.regime === 'bic' && !!company.micro;
  }

  /** Rents and charges of an accounting year, by kind of rental. */
  async getExerciseReceipts(condo, { fromdate, todate }, balances) {
    const seasons = await sci.seasons.getAll(condo._id, { todate: { $gte: toDay(fromdate), $lte: toDay(todate) } });
    const get = (list) => sum(list.map(getSeasonReceipts));
    const [classified, tourism] = [get(seasons.filter((season) => season.classified)), get(seasons.filter((season) => !season.classified))];
    const total = sum(balances.filter(({ code }) => code.startsWith('70')).map(({ amount }) => amount));
    return { long: roundAmount(total - classified - tourism), classified, tourism };
  }

  /** What the last closed year left, or what existed before the first one. */
  async getPrevious(condo, exercise) {
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id, ['closed'])).filter(({ fromdate }) => fromdate < exercise.fromdate).sort((a, b) => b.fromdate - a.fromdate);
    const closing = exercises[0] && await sci.closings.collection.findOne({ exercise: exercises[0]._id });
    if (closing?.fiscal) {
      const { deferred, deficits } = closing.fiscal;
      return { deferred, deficits };
    }
    const { previouslosses = 0, previousdeferred = 0 } = condo.company;
    return { deferred: previousdeferred, deficits: previouslosses > 0 ? [{ year: toDay(exercise.fromdate).getUTCFullYear() - 1, amount: previouslosses }] : [] };
  }

  /** Receipts of the two previous years, the last one first. The ones before the use of the application are not known. */
  async getPreviousReceipts(condo, exercise) {
    const results = this.container.get('sciresult');
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state, fromdate }) => state !== 'canceled' && fromdate < exercise.fromdate).sort((a, b) => b.fromdate - a.fromdate).slice(0, 2);
    return Promise.all(exercises.map(async (previous) => this.getExerciseReceipts(condo, previous, await results.getBalances(condo, previous))));
  }

  /**
   * Tax result of a year. The sale of a property or of the furniture is not in it: it has its own declaration.
   * `balances` are the ones of the year, before the entries of its end.
   */
  async getResult(condo, exercise, { balances, depreciation, adjustments = 0, micro }) {
    const year = toDay(exercise.todate).getUTCFullYear();
    const previous = await this.getPrevious(condo, exercise);
    const receipts = await this.getExerciseReceipts(condo, exercise, balances);
    if (micro) {
      const { deferred, deficits } = previous;
      return { micro: true, year, receipts, ...getMicroResult({ receipts, previous: await this.getPreviousReceipts(condo, exercise), year }), deferred, deficits, losses: sum(deficits.map(({ amount }) => amount)) };
    }
    const get = (filter) => sum(balances.filter(({ code }) => !['657', '757', '681'].includes(code) && filter(code)).map(({ amount }) => amount));
    const isActivity = (code) => ACTIVITY_CODES.includes(code);
    const rents = get((code) => code.startsWith('70'));
    const charges = -get((code) => code[0] === '6' && !isActivity(code));
    const others = roundAmount(get((code) => (code[0] === '7' && !code.startsWith('70')) || isActivity(code)) + adjustments);
    return { micro: false, year, receipts, rents, charges, others, ...getFurnishedResult({ rents, charges, others, depreciation, ...previous, year, professional: !!condo.company.professional }) };
  }

  /** Part of each owner, according to their shares at the end of the year. */
  async getOwners(condo, exercise, amount) {
    const owners = (await this.container.get('sci').getAssociates(condo._id, exercise.todate)).filter(({ usufruct }) => usufruct > 0);
    const parts = divideAmount(amount, owners.map(({ usufruct }) => usufruct));
    return owners.map(({ _id, name, usufruct, total }, index) => ({ associate: _id, name, quota: usufruct / total, amount: parts[index] }));
  }

  /** The part of the furnished rentals in a company, or both tax regimes of an owner to compare them. */
  async getYear(condo, value) {
    const results = this.container.get('sciresult');
    const year = results.getYear(value);
    const { regime } = condo.company;
    if (regime === 'ir') {
      return { regime, ...await this.getShare(condo, year) };
    }
    if (regime !== 'bic') {
      throw new RuleError('sci_regime', 'The company pays the corporate tax.');
    }
    const exercise = (await this.container.get('accounting').getAllExercises(condo._id)).find(({ state, todate }) => state !== 'canceled' && todate.getUTCFullYear() === year);
    if (!exercise) {
      return { regime, year };
    }
    const closing = exercise.state === 'closed' && await sci.closings.collection.findOne({ exercise: exercise._id });
    const isMicro = closing ? !!closing.micro : this.isMicro(condo);
    const options = {};
    if (closing) {
      options[isMicro ? 'micro' : 'real'] = closing.fiscal;
    } else {
      for (const key of ['micro', 'real']) {
        options[key] = (await results.prepareClosing(condo, exercise, 0, key === 'micro')).fiscal;
      }
    }
    const chosen = options[isMicro ? 'micro' : 'real'];
    const total = sum(Object.values(chosen.receipts));
    return {
      regime, year, exercise: exercise._id, closed: !!closing, ismicro: isMicro, professional: !!condo.company.professional, receipts: chosen.receipts, total, ...options,
      limit: PROFESSIONAL_LIMIT, over: total > PROFESSIONAL_LIMIT, assets: await sci.assets.count(condo._id) > 0, owners: await this.getOwners(condo, exercise, chosen.taxable)
    };
  }
}
