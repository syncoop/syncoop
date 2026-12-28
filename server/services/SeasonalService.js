import * as sci from '../db/sci.js';
import { pendingStays } from './seasonfeeds.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getYearNights, NIGHTS_LIMIT } from './furnishedrules.js';
import { change } from './lock.js';
import { COMMISSION_VAT, getIncludedVat, isVatLiable, STAY_VAT, VAT_LIMITS } from './ownerrules.js';
import { addDays, countDays, getToday, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const AMOUNTS = ['gross', 'cleaning', 'commission', 'touristtax'];
const NIGHTS_NOTICE = 0.9; // Part of the limit from which the managers are told

/** The price of the nights and of the other services, before the commission and without VAT. */
export const getSeasonReceipts = ({ gross, cleaning, vat = 0 }) => roundAmount(gross + cleaning - vat);
/** The commission, with its VAT when it is not deducted. */
export const getSeasonCommission = ({ commission, commissionvat = 0, commissiondeducted }) => roundAmount(commission + (commissiondeducted ? 0 : commissionvat));

/** Income of the tourist rentals and their nights, for the accounts and the declarations. */
export default class SeasonalService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** What the platform, or the guests, have to pay. */
  getNet(season) {
    return roundAmount(season.gross + season.cleaning - season.commission + season.touristtax);
  }

  async prepare(condo, values) {
    const season = sci.seasons.validate({ ...values, ...Object.fromEntries(AMOUNTS.map((key) => [key, values[key] || 0])), entry: undefined, classified: undefined, vat: undefined, commissionvat: undefined, commissiondeducted: undefined, condo: condo._id });
    AMOUNTS.forEach((key) => {
      season[key] = roundAmount(season[key]);
    });
    season.fromdate = toDay(season.fromdate);
    season.todate = toDay(season.todate);
    const property = await sci.properties.getById(condo._id, season.property);
    if (!property) {
      throw new InvalidRequestError('Unknown property.');
    }
    if (property.type !== 'dwelling') {
      throw new RuleError('season_property', 'Only a dwelling is rented to tourists.');
    }
    if (season.nights > countDays(season.fromdate, season.todate) || season.todate > addDays(getToday(), 1)) {
      throw new RuleError('season_dates', 'There are more nights than days, or the period is not over.');
    }
    if (!(getSeasonReceipts(season) > 0) || this.getNet(season) < 0) {
      throw new RuleError('season_amounts', 'The price is missing, or the commission is higher than it.');
    }
    const until = property.tourism?.classifieduntil;
    if (until && toDay(until) >= season.todate) {
      season.classified = true;
    }
    const isLiable = isVatLiable(condo.company);
    if (season.foreign && season.commission > 0) {
      Object.assign(season, { commissionvat: roundAmount(season.commission * COMMISSION_VAT / 100), commissiondeducted: isLiable });
    }
    if (isLiable && property.tourism?.services) {
      season.vat = getIncludedVat(season.gross + season.cleaning, STAY_VAT);
    }
    return { season, property };
  }

  async write(condo, season, property) {
    const operations = this.container.get('scioperation');
    const exercise = await operations.getExercise(condo._id, season.todate);
    const entry = await operations.writeEntry(condo._id, exercise, { label: season.source + ' - ' + property.label, date: season.todate, type: 'invoice' }, [
      { code: '4118', debit: this.getNet(season) }, { code: '6222', debit: getSeasonCommission(season) }, { code: '44566', debit: season.commissiondeducted ? season.commissionvat : 0 },
      { code: '7061', credit: getSeasonReceipts(season) }, { code: '44571', credit: (season.vat || 0) + (season.commissionvat || 0) }, { code: '4478', credit: season.touristtax }
    ]);
    return entry?._id;
  }

  /** The money is expected on the bank account when its date is known. What was already received does not change. */
  async preparePayout(condo, { _id, source, property, paydate, ...season }, label) {
    const key = 'season:' + _id;
    const amount = this.getNet(season);
    const values = { date: paydate && toDay(paydate), amount, label: source + ' - ' + label, property };
    const [known] = await sci.operations.getAll(condo._id, { source: key });
    if (known?.state === 'draft') {
      await (paydate && amount > 0 ? sci.operations.set(condo._id, known._id, values) : sci.operations.remove(condo._id, { _id: known._id }));
    } else if (!known && paydate && amount > 0) {
      await this.container.get('scioperation').createDraft({ ...values, condo: condo._id, category: 'seasonal_payout', source: key });
    }
  }

  save(condo, values, seasonid = undefined) {
    return change(condo._id, async () => {
      const previous = seasonid && await sci.seasons.getById(condo._id, seasonid);
      if (seasonid && !previous) {
        return null;
      }
      const { season, property } = await this.prepare(condo, { ...values, booking: previous?.booking, reference: previous?.reference });
      if (!previous && values.booking) {
        const stay = (await this.pending(condo)).find(item => item.booking === values.booking);
        if (!stay || stay.conflict || !stay.reserved || !isSame(stay.property, season.property) || stay.source !== season.source ||
          +stay.fromdate !== +season.fromdate || +stay.todate !== +season.todate || stay.nights !== season.nights || stay.todate >= getToday()) {
          throw new RuleError('season_changed', 'Check the booking and its dates first.');
        }
        season.booking = stay.booking;
        if (stay.reference) season.reference = stay.reference;
      }
      const operations = this.container.get('scioperation');
      if (previous) {
        await operations.getExercise(condo._id, previous.todate);
      }
      season.entry = await this.write(condo, season, property);
      if (previous?.entry) {
        await this.container.get('accounting').removeEntries(condo._id, [previous.entry]);
      }
      this.logger.info('Saving tourist rental income of SCI #' + condo._id);
      const result = previous ? await sci.seasons.update(condo._id, seasonid, season) : await sci.seasons.create(season);
      await this.preparePayout(condo, { ...season, _id: seasonid || result._id }, property.label);
      return result;
    });
  }

  remove(condo, seasonid) {
    return change(condo._id, async () => {
      const season = await sci.seasons.getById(condo._id, seasonid);
      if (!season) {
        return null;
      }
      const source = 'season:' + seasonid;
      if (await sci.operations.count(condo._id, { source, state: 'confirmed' }) > 0) {
        throw new RuleError('season_used', 'Its payment is already confirmed: remove it first.');
      }
      await this.container.get('scioperation').getExercise(condo._id, season.todate);
      if (season.entry) {
        await this.container.get('accounting').removeEntries(condo._id, [season.entry]);
      }
      await sci.operations.remove(condo._id, { source });
      this.logger.info('Removing tourist rental income #' + seasonid);
      return sci.seasons.remove(condo._id, { _id: seasonid });
    });
  }

  getLimit({ tourism }) {
    return tourism?.mainhome ? tourism.limit || NIGHTS_LIMIT : undefined;
  }

  /** Nights of each property in a calendar year, with the limit of the main homes. */
  getNights(property, seasons, year) {
    const nights = seasons.filter((season) => isSame(season.property, property._id)).reduce((total, season) => total + getYearNights(season, year), 0);
    const limit = this.getLimit(property);
    return { nights, limit, over: !!limit && nights > limit };
  }

  async pending(condo, seasons) {
    return pendingStays(await sci.seasonfeeds.getAll(condo._id), seasons || await sci.seasons.getAll(condo._id));
  }

  /** For the calendar. */
  async getStays(condo) {
    const labels = new Map((await sci.properties.getAll(condo._id)).map(({ _id, label }) => [String(_id), label]));
    const seasons = await sci.seasons.getAll(condo._id);
    return [...seasons, ...await this.pending(condo, seasons)].map((season) => ({
      type: 'stay', target: season._id || season.booking, property: season.property, label: season.source + ' - ' + (labels.get(String(season.property)) || ''), date: season.fromdate, enddate: season.todate, allday: true,
      booking: season.booking, nights: season.nights, amount: season._id ? this.getNet(season) : undefined,
      status: season._id ? undefined : season.conflict ? 'conflict' : season.reserved ? 'reserved' : 'blocked'
    }));
  }

  /** What is still expected from the platforms, and the tourist tax still to pay to the city. */
  async getBalances(condo, seasons) {
    const operations = await sci.operations.getAll(condo._id, { state: 'confirmed', category: { $in: ['seasonal_payout', 'seasonal_refund', 'tourist_tax'] } });
    const get = (category) => sum(operations.filter((operation) => operation.category === category).map(({ amount }) => amount));
    return {
      expected: roundAmount(sum(seasons.map((season) => this.getNet(season))) - get('seasonal_payout') + get('seasonal_refund')),
      taxdue: roundAmount(sum(seasons.map(({ touristtax }) => touristtax)) - get('tourist_tax'))
    };
  }

  /** The rentals with hotel services have VAT once their yearly receipts are above a limit, or by choice. */
  async getVatState(condo, seasons, year) {
    const isLiable = isVatLiable(condo.company);
    const hotels = (await sci.properties.getAll(condo._id)).filter(({ tourism }) => tourism?.services).map(({ _id }) => String(_id));
    const get = (value) => sum(seasons.filter(({ property, todate }) => hotels.includes(String(property)) && todate.getUTCFullYear() === value).map(getSeasonReceipts));
    const [receipts, previous] = [get(year), get(year - 1)];
    const isOver = receipts > VAT_LIMITS.higher || previous > VAT_LIMITS.limit;
    return {
      ...VAT_LIMITS, liable: isLiable, declared: !!condo.company.vat, receipts, state: hotels.length === 0 || isLiable ? 'none' : (isOver ? 'exceeded' : (receipts > VAT_LIMITS.limit ? 'over' : 'ok')),
      commissions: sum(seasons.filter(({ todate }) => todate.getUTCFullYear() === year).map(({ commissionvat = 0 }) => commissionvat))
    };
  }

  /** The income of a year, with its totals by property and by platform. */
  async getYear(condo, value) {
    const year = this.container.get('sciresult').getYear(value);
    const [from, to] = [new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 11, 31))];
    const all = await sci.seasons.getAll(condo._id, {}, { todate: -1, _id: -1 });
    const seasons = all.filter(({ todate }) => todate >= from && todate <= to); // The income is the one of the last day
    const summarize = (list) => {
      const totals = Object.fromEntries([...AMOUNTS, 'vat', 'commissionvat'].map((key) => [key, sum(list.map((season) => season[key] || 0))]));
      return { ...totals, net: sum(list.map((season) => this.getNet(season))), nights: list.reduce((total, { nights }) => total + nights, 0) };
    };
    const days = countDays(from, to);
    const properties = (await sci.properties.getAll(condo._id, {}, { label: 1 }))
      .map((property) => ({ property, own: seasons.filter((season) => isSame(season.property, property._id)), nights: this.getNights(property, all, year) }))
      .filter(({ property, own, nights }) => own.length > 0 || nights.nights > 0 || property.tourism)
      .map(({ property: { _id, label, tourism = {} }, own, nights }) => {
        const summary = summarize(own);
        return { property: _id, label, tourism, ...summary, average: summary.nights > 0 ? roundAmount(summary.gross / summary.nights) : undefined, occupancy: Math.round(nights.nights / days * 100), ...nights };
      });
    return {
      year, seasons: seasons.map((season) => ({ ...season, net: this.getNet(season) })), properties, total: summarize(seasons),
      sources: [...Map.groupBy(seasons, ({ source }) => source)].map(([source, list]) => ({ source, ...summarize(list) })), ...await this.getBalances(condo, all), vat: await this.getVatState(condo, all, year)
    };
  }

  async getSuggestions(condo) {
    const suggestions = [];
    const seasons = await sci.seasons.getAll(condo._id);
    if (seasons.length === 0) {
      return suggestions;
    }
    const year = getToday().getUTCFullYear();
    for (const property of await sci.properties.getAll(condo._id, { saledate: { $exists: false } })) {
      const { nights, limit } = this.getNights(property, seasons, year);
      if (limit && nights >= limit * NIGHTS_NOTICE) {
        suggestions.push({ type: 'season_nights', count: nights, label: property.label });
      }
      if (nights > 0 && !property.tourism?.number) {
        suggestions.push({ type: 'season_number', label: property.label });
      }
    }
    const { state, declared } = await this.getVatState(condo, seasons, year);
    if (['over', 'exceeded'].includes(state)) {
      suggestions.push({ type: 'season_vat', label: String(year) });
    }
    if (!declared && seasons.some(({ commissionvat }) => commissionvat > 0)) {
      suggestions.push({ type: 'season_commissions' });
    }
    const first = new Date(Date.UTC(year, 0, 1));
    const { taxdue } = await this.getBalances(condo, seasons.filter(({ todate }) => todate < first));
    if (taxdue > 0) {
      suggestions.push({ type: 'season_tax', label: String(year - 1) });
    }
    return suggestions;
  }
}
