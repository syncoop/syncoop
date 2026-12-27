import * as sci from '../db/sci.js';
import { divideAmount, roundAmount } from './AccountingService.js';
import { RuleError } from './errors.js';
import { divideFurnishedResult, getCommercialShare, getFurnishedResult, getMicroResult, isFurnished, PROFESSIONAL_LIMIT } from './furnishedrules.js';
import { getSocialLevies } from './ownerrules.js';
import { toDay } from './scirules.js';
import { getSeasonCommission, getSeasonReceipts } from './SeasonalService.js';

const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
// Fees of the activity, and not of the property: they do not count for the limit of the depreciation
const ACTIVITY_CODES = ['6226', '646'];
const REFORM_YEAR = 2027;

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
      add(season.paydate || season.todate, getSeasonReceipts(season), { furnished: true, property: season.property, commission: getSeasonCommission(season) });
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

  /** Balances of the furnished rentals only, before the entries of the end of the year. */
  async getBalances(condo, exercise, balances, split = undefined) {
    const kinds = this.container.get('rentalkind');
    const parts = split || await kinds.getSplit(condo, toDay(exercise.todate).getUTCFullYear());
    if (!parts.furnished) {
      return [];
    }
    const { current } = await kinds.getUnfurnished(condo, exercise, parts);
    const known = new Set(balances.map(({ code }) => code));
    return [...balances, ...Object.keys(current).filter((code) => !known.has(code)).map((code) => ({ code, amount: 0 }))]
      .map((line) => ({ ...line, amount: roundAmount(line.amount - (current[line.code] || 0)) }));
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
      const { deferred, deficits, parts = [], owners } = closing.fiscal;
      return { deferred, deficits, parts, owners };
    }
    const { previouslosses = 0, previousdeferred = 0 } = condo.company;
    return { deferred: previousdeferred, parts: [], deficits: previouslosses > 0 ? [{ year: toDay(exercise.fromdate).getUTCFullYear() - 1, amount: previouslosses }] : [] };
  }

  /** Receipts of the two previous years, the last one first. The ones before the use of the application are not known. */
  async getPreviousReceipts(condo, exercise) {
    const results = this.container.get('sciresult');
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state, fromdate }) => state !== 'canceled' && fromdate < exercise.fromdate).sort((a, b) => b.fromdate - a.fromdate).slice(0, 2);
    return Promise.all(exercises.map(async (previous) => this.getExerciseReceipts(condo, previous, await this.getBalances(condo, previous, await results.getBalances(condo, previous)))));
  }

  /**
   * Tax result of a year. The sale of a property or of the furniture is not in it: it has its own declaration.
   * `all` are the balances of the year, before the entries of its end, and `depreciations` the ones of each fixed asset. The unfurnished
   * rentals are left out. What is deducted is kept by property, for its sale.
   */
  async getResult(condo, exercise, { balances: all, depreciations, adjustments = 0, micro }) {
    const year = toDay(exercise.todate).getUTCFullYear();
    const { parts: kept, deficits, owners: known, deferred: before } = await this.getPrevious(condo, exercise);
    const people = await this.getOwners(condo, exercise, deficits, known);
    const split = await this.container.get('rentalkind').getSplit(condo, year);
    const balances = await this.getBalances(condo, exercise, all, split);
    const receipts = await this.getExerciseReceipts(condo, exercise, balances);
    if (micro) {
      const flat = { micro: true, year, receipts, ...getMicroResult({ receipts, previous: await this.getPreviousReceipts(condo, exercise), year }) };
      return { ...flat, deferred: before, ...divideFurnishedResult(flat, people), parts: kept.map((part) => ({ ...part, deducted: 0 })) };
    }
    const get = (filter) => sum(balances.filter(({ code }) => !['657', '757', '681'].includes(code) && filter(code)).map(({ amount }) => amount));
    const isActivity = (code) => ACTIVITY_CODES.includes(code);
    const rents = get((code) => code.startsWith('70'));
    const charges = -get((code) => code[0] === '6' && !isActivity(code));
    const others = roundAmount(get((code) => (code[0] === '7' && !code.startsWith('70')) || isActivity(code)) + adjustments);
    const amounts = new Map(kept.map(({ key, deferred }) => [key, deferred]));
    let depreciation = 0;
    for (const { property, component, amount } of depreciations) {
      const isBuilding = property && component !== 'furniture';
      const part = isBuilding ? roundAmount(amount * split.get(property)) : amount;
      const key = isBuilding ? String(property) : 'other';
      depreciation = roundAmount(depreciation + part);
      amounts.set(key, roundAmount((amounts.get(key) || 0) + part));
    }
    const result = getFurnishedResult({ rents, charges, others, depreciation, deferred: before, year });
    Object.assign(result, divideFurnishedResult({ ...result, year }, people));
    const total = sum([...amounts.values()]);
    if (result.deducted + result.deferred > total) {
      // Kept before the first year here: its property is not known
      amounts.set('other', roundAmount((amounts.get('other') || 0) + result.deducted + result.deferred - total));
    }
    const keys = [...amounts.keys()];
    const deducted = result.deducted > 0 ? divideAmount(result.deducted, keys.map((key) => amounts.get(key))) : keys.map(() => 0);
    return { micro: false, year, receipts, rents, charges, others, ...result, parts: keys.map((key, index) => ({ key, deducted: deducted[index], deferred: roundAmount(amounts.get(key) - deducted[index]) })) };
  }

  /**
   * Social levies of an owner, or contributions to the social security. Above 23,000 euros, they are always due for the tourist rentals, and
   * for the other ones when the household earns less with its work. Their amount is only known from the calls of the URSSAF. In joint
   * ownership, each owner only counts their part of the receipts: the limit is the one of a household.
   */
  addSocial(owners, receipts, year) {
    const quotas = owners.map(({ quota }) => quota);
    const [tourist, long] = [receipts.classified + receipts.tourism, receipts.long].map((amount) => divideAmount(roundAmount(amount), quotas));
    return owners.map((owner, index) => {
      const total = roundAmount(long[index] + tourist[index]);
      const state = owner.professional || tourist[index] > PROFESSIONAL_LIMIT ? 'due' : (total > PROFESSIONAL_LIMIT ? 'compare' : 'none');
      return { ...owner, receipts: total, over: total > PROFESSIONAL_LIMIT, state, ...(state !== 'due' && { levies: getSocialLevies('furnished', owner.taxable, year) }) };
    });
  }

  /** The owners at the end of the year, with their own deficits. The ones without known owner are divided according to the shares. */
  async getOwners(condo, exercise, deficits, known) {
    const owners = (await this.container.get('sci').getAssociates(condo._id, exercise.todate)).filter(({ usufruct }) => usufruct > 0);
    if (owners.length === 0) {
      return [{ quota: 1, deficits }];
    }
    const quotas = owners.map(({ usufruct, total }) => usufruct / total);
    const parts = known ? [] : deficits.map(({ year, amount }) => ({ year, amounts: divideAmount(amount, quotas) }));
    return owners.map(({ _id, name, professional }, index) => ({
      associate: _id, name, quota: quotas[index], professional: !!professional,
      deficits: known ? known.find(({ associate }) => String(associate) === String(_id))?.deficits || [] : parts.map(({ year, amounts }) => ({ year, amount: amounts[index] })).filter(({ amount }) => amount > 0)
    }));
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
    const kinds = await this.container.get('rentalkind').getSplit(condo, year);
    const total = sum(Object.values(chosen.receipts));
    const owners = this.addSocial(chosen.owners, chosen.receipts, year);
    const paid = -sum((await results.getBalances(condo, exercise)).filter(({ code }) => code === '646').map(({ amount }) => amount));
    return {
      regime, year, exercise: exercise._id, furnished: kinds.furnished || kinds.hasFurnished, unfurnished: kinds.unfurnished, reform: year >= REFORM_YEAR,
      paid, closed: !!closing, ismicro: isMicro, receipts: chosen.receipts, total, ...options,
      limit: PROFESSIONAL_LIMIT, assets: await sci.assets.count(condo._id) > 0, owners, joint: owners.length > 1
    };
  }
}
