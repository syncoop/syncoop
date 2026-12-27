import { METERS, meters, readings } from '../db/management.js';
import * as sci from '../db/sci.js';
import { EstateSharesError, InvalidRequestError, RuleError } from './errors.js';
import { runAlone } from './lock.js';
import { checkReferences } from './places.js';
import { addDays, getToday, toDay } from './scirules.js';

const MAX_VALUES = 2000;
const isSame = (a, b) => String(a) === String(b);
const round = (value) => Math.round(value * 1000) / 1000;

/** Used between two readings: a replaced meter starts again from its first value. */
export function getUse(list, factor = 1) {
  return round(list.slice(1).reduce((total, { value }, index) => total + value - (list[index].reset ?? list[index].value), 0) * factor);
}

/** New readings of one meter, { date, value, reset }, which are lower than the reading before them, or higher than the one after. */
export function findLower(saved, entries) {
  const isNew = (reading) => entries.includes(reading);
  const kept = [];
  const wrong = [];
  for (const reading of [...saved.filter(({ date }) => !entries.some((entry) => isSame(entry.date, date))), ...entries].sort((a, b) => a.date - b.date)) {
    const isLower = () => kept.length > 0 && reading.value < (kept.at(-1).reset ?? kept.at(-1).value);
    if (isNew(reading) && isLower()) {
      wrong.push(reading);
      continue;
    }
    while (isLower() && isNew(kept.at(-1))) {
      wrong.push(kept.pop());
    }
    kept.push(reading);
  }
  return wrong;
}

/** Water, heating and other meters: their readings, and what each estate or property used, which can divide an expense. */
export default class MeterService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async getAll(condo) {
    const all = await readings.getAll(condo._id, {}, { date: 1 });
    return (await meters.getAll(condo._id, {}, { type: 1, number: 1 })).map((meter) => {
      const own = all.filter((reading) => isSame(reading.meter, meter._id));
      return { ...meter, unit: METERS[meter.type], readings: own.map((reading, index) => ({ ...reading, ...(index > 0 && { used: getUse(own.slice(index - 1, index + 1), meter.factor) }) })) };
    });
  }

  async save(condo, values, meterid = undefined) {
    await checkReferences(this.container, condo, { target: values.target });
    const meter = { factor: 1, ...values, condo: condo._id };
    return meterid ? meters.update(condo._id, sci.toId(meterid), meter) : meters.create(meter);
  }

  async remove(condo, meterid) {
    const meter = sci.toId(meterid);
    await this.container.get('meterlink').stop(condo, meter);
    await readings.remove(condo._id, { meter });
    return meters.remove(condo._id, { _id: meter });
  }

  /** All the meters read on a day: everything is saved, or nothing. A meter which was already read on that day is corrected. */
  addReadings(condo, { date, values }) {
    if (!Array.isArray(values) || values.length === 0 || values.length > MAX_VALUES || !(toDay(date) <= getToday())) {
      throw new InvalidRequestError('The day and the values are required, and the day is not in the future.');
    }
    const day = toDay(date);
    return runAlone('meters' + condo._id, async () => {
      const known = await meters.getAll(condo._id);
      const all = await readings.getAll(condo._id, {}, { date: 1 });
      const list = values.map(({ meter: meterid, value, reset, estimated }) => {
        const meter = known.find(({ _id }) => isSame(_id, meterid));
        if (!meter) {
          throw new InvalidRequestError('Unknown meter.');
        }
        const reading = readings.validate({ condo: condo._id, meter: meter._id, date: day, value, reset, estimated: estimated === true ? true : undefined });
        if (findLower(all.filter((other) => isSame(other.meter, meter._id)), [reading]).length > 0) {
          throw Object.assign(new RuleError('reading_lower', 'The value of the meter ' + meter.number + ' is lower than a previous one.'), { details: { number: meter.number } });
        }
        return reading;
      });
      if (new Set(list.map(({ meter }) => String(meter))).size < list.length) {
        throw new InvalidRequestError('A meter is there twice.');
      }
      await this.write(condo, list);
      return { saved: list.length };
    });
  }

  /** Checked readings, one by meter and by day: the previous one of the same day is replaced. */
  async write(condo, list) {
    for (const { meter, date: when, ...reading } of list) {
      await readings.collection.update({ condo: condo._id, meter, date: when }, { $set: { value: reading.value, ...(reading.reset !== undefined && { reset: reading.reset }), ...(reading.estimated && { estimated: true }), ...(reading.automatic && { automatic: true }) }, $unset: { ...(!reading.automatic && { automatic: '' }), ...(reading.reset === undefined && { reset: '' }), ...(!reading.estimated && { estimated: '' }) }, $setOnInsert: { created: new Date() } }, { upsert: true });
    }
  }

  /** Readings of the service of the network, { date, value, reset, estimated }. What somebody wrote is not changed. Returns how many are too low to be kept. */
  addAutomatic({ condo, meter }, list) {
    return runAlone('meters' + condo, async () => {
      const saved = await readings.getAll(condo, { meter }, { date: 1 });
      const entries = list.filter(({ date }, index) => {
        const known = saved.find((reading) => isSame(reading.date, date));
        // The first one is the end of a period which is not in the list: it knows less than the saved one
        return !known || (known.automatic && index > 0);
      }).map((reading) => readings.validate({ ...reading, condo, meter, automatic: true }));
      const wrong = findLower(saved, entries);
      await this.write({ _id: condo }, entries.filter((reading) => !wrong.includes(reading)));
      return wrong.length;
    });
  }

  removeReading(condo, readingid) {
    return readings.remove(condo._id, { _id: sci.toId(readingid) });
  }

  /**
   * What was used between two days, from the last reading of each meter before them, or the first one of a new meter. The main meters have no
   * estate: they only show what is lost, or used in common.
   */
  async getConsumption(condo, { type, from, to }) {
    const [start, end] = [toDay(from), toDay(to)];
    if (!Object.hasOwn(METERS, type) || !(start < end)) {
      throw new InvalidRequestError('The type and two different days are required.');
    }
    const items = [];
    const missing = [];
    let main = 0;
    let hasMain = false;
    for (const meter of (await this.getAll(condo)).filter((item) => item.type === type && !(item.removed && item.removed < start))) {
      const known = meter.readings.filter(({ date }) => date < addDays(end, 1));
      const first = Math.max(0, known.findLastIndex(({ date }) => date < addDays(start, 1)));
      const used = known.slice(first);
      if (used.length < 2) {
        // The main meter is not needed to divide
        if (meter.target) {
          missing.push(meter.number);
        }
        continue;
      }
      const value = getUse(used, meter.factor);
      if (!meter.target) {
        main = round(main + value);
        hasMain = true;
        continue;
      }
      const item = items.find(({ target }) => isSame(target, meter.target));
      const period = { from: used[0].date, to: used.at(-1).date };
      if (item) {
        Object.assign(item, { value: round(item.value + value), from: item.from < period.from ? item.from : period.from, to: item.to > period.to ? item.to : period.to });
      } else {
        items.push({ target: meter.target, value, ...period });
      }
    }
    return { unit: METERS[type], items, missing, total: round(items.reduce((total, { value }) => total + value, 0)), ...(hasMain && { main }) };
  }

  /** Shares which divide the fixed part: the ones of a key, or the fractions of the estates which have a meter. */
  async getFixedShares(condo, items, base) {
    if (base && base !== 'fraction') {
      const key = await this.container.get('sharekey').getById(condo._id, sci.toId(base));
      if (!key) {
        throw new RuleError('key_unknown', 'The share key does not exist anymore.');
      }
      return key.shares.map(({ item, value }) => ({ target: item, value }));
    }
    if (condo.type === 'sci') {
      throw new RuleError('fixed_key', 'Choose the share key of the fixed part.');
    }
    const estates = (await this.container.get('condominium').getAllEstates(condo._id)).filter(({ _id }) => items.some(({ target }) => isSame(target, _id)));
    const missing = estates.filter(({ fraction }) => !(fraction > 0));
    if (missing.length > 0) {
      throw new EstateSharesError('fraction', missing);
    }
    return estates.map(({ _id, fraction }) => ({ target: _id, value: fraction }));
  }

  /**
   * Consumption with the part of each one, in percents. For the heating, the law keeps a part of the fuel (30%) for everybody, whatever they use:
   * `fixed` is this part, divided with the key `base`. The rest follows the meters.
   */
  async getDivision(condo, { fixed, base, ...period }) {
    const result = await this.getConsumption(condo, period);
    const part = Number(fixed || 0);
    if (!(part >= 0 && part < 100)) {
      throw new InvalidRequestError('The fixed part is between 0 and 100 %.');
    }
    if (!(result.total > 0)) {
      return { ...result, fixed: part, shares: [] };
    }
    const common = part > 0 ? await this.getFixedShares(condo, result.items, base) : [];
    const total = common.reduce((sum, { value }) => sum + value, 0);
    const shares = new Map(result.items.map(({ target, value }) => [String(target), value / result.total * (100 - part)]));
    common.forEach(({ target, value }) => shares.set(String(target), (shares.get(String(target)) || 0) + value / total * part));
    return { ...result, fixed: part, shares: [...shares].map(([target, value]) => ({ target, value: Math.round(value * 1e6) / 1e6 })) };
  }

  /** The part of each estate or property becomes a share key: the expenses, the budgets and the operations know how to use it. */
  async createKey(condo, { label, ...values }) {
    const { items, missing, fixed, shares } = await this.getDivision(condo, values);
    if (missing.length > 0) {
      throw Object.assign(new RuleError('reading_missing', 'Some meters have not two readings: ' + missing.join(', ')), { details: { number: missing.join(', ') } });
    }
    return this.container.get('sharekey').create(condo._id, { label, shares: (fixed > 0 ? shares : items).map(({ target, value }) => ({ item: String(target), value })) });
  }
}
