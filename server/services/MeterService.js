import { METERS, meters, readings } from '../db/management.js';
import * as sci from '../db/sci.js';
import { InvalidRequestError, RuleError } from './errors.js';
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
        const others = all.filter((other) => isSame(other.meter, meter._id) && !isSame(toDay(other.date), day));
        const before = others.findLast((other) => other.date < day);
        const after = others.find((other) => other.date > day);
        if ((before && reading.value < (before.reset ?? before.value)) || (after && after.value < (reading.reset ?? reading.value))) {
          throw Object.assign(new RuleError('reading_lower', 'The value of the meter ' + meter.number + ' is lower than a previous one.'), { details: { number: meter.number } });
        }
        return reading;
      });
      if (new Set(list.map(({ meter }) => String(meter))).size < list.length) {
        throw new InvalidRequestError('A meter is there twice.');
      }
      for (const { meter, date: when, ...reading } of list) {
        await readings.collection.update({ condo: condo._id, meter, date: when }, { $set: { value: reading.value, ...(reading.reset !== undefined && { reset: reading.reset }), ...(reading.estimated && { estimated: true }) }, $unset: { ...(reading.reset === undefined && { reset: '' }), ...(!reading.estimated && { estimated: '' }) }, $setOnInsert: { created: new Date() } }, { upsert: true });
      }
      return { saved: list.length };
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
        missing.push(meter.number);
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

  /** The use of each estate or property becomes a share key: the expenses, the budgets and the operations know how to use it. */
  async createKey(condo, { label, ...period }) {
    const { items, missing } = await this.getConsumption(condo, period);
    if (missing.length > 0) {
      throw Object.assign(new RuleError('reading_missing', 'Some meters have not two readings: ' + missing.join(', ')), { details: { number: missing.join(', ') } });
    }
    return this.container.get('sharekey').create(condo._id, { label, shares: items.map(({ target, value }) => ({ item: String(target), value })) });
  }
}
