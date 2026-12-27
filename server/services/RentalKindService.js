import * as sci from '../db/sci.js';
import * as accountingentries from '../db/accountingentries.js';
import { roundAmount } from './AccountingService.js';
import { isFurnished } from './furnishedrules.js';
import { countDays, getDepreciation, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const ALWAYS_FURNISHED = ['social_contributions', 'furniture'];
const BANK_CODES = ['512', '467', '110'];

/**
 * The furnished rentals are commercial profits, the other ones are a property income: their expenses, loans and fixed assets are divided
 * according to how each property is rented during the year.
 */
export default class RentalKindService {
  constructor(container) {
    this.container = container;
  }

  /** Every lease and tourist rental, with its kind and its dates. */
  async getRentals(condoid) {
    return [
      ...(await sci.leases.getAll(condoid)).map((lease) => ({ property: lease.property, furnished: isFurnished(lease), from: toDay(lease.startdate), to: lease.enddate && toDay(lease.enddate) })),
      ...(await sci.seasons.getAll(condoid)).map(({ property, fromdate, todate }) => ({ property, furnished: true, from: toDay(fromdate), to: toDay(todate) }))
    ];
  }

  /** The kinds of rentals of an owner, for the pages and the deadlines. */
  async getKinds({ _id, company }) {
    const rentals = await this.getRentals(_id);
    const [furnished, bare] = [true, false].map((kind) => rentals.some((rental) => rental.furnished === kind));
    return { furnished: furnished || (company.regime === 'bic' && !bare), bare: bare || (company.regime !== 'bic' && !furnished) };
  }

  /**
   * Part of the furnished rentals, from 0 to 1, in each property and operation of a calendar year. A property rented in both ways is divided by
   * days, and an empty one stays what it was before. Without property, it follows the receipts of an owner. A company with the income tax keeps
   * it in its property income.
   */
  async getSplit(condo, year, receipts = undefined) {
    const isOwner = condo.company.regime === 'bic';
    const [first, last] = [new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 11, 31))];
    const rentals = (await this.getRentals(condo._id)).sort((a, b) => a.from - b.from);
    const getDays = (list) => list.reduce((total, { from, to = last }) => {
      const [start, end] = [new Date(Math.max(first, from)), new Date(Math.min(last, to))];
      return total + (start > end ? 0 : countDays(start, end));
    }, 0);
    const parts = new Map();
    const bare = new Set();
    let hasFurnished = false;
    const properties = await sci.properties.getAll(condo._id);
    for (const { _id, type } of properties) {
      const own = rentals.filter(({ property }) => isSame(property, _id));
      const [furnisheddays, baredays] = [true, false].map((kind) => getDays(own.filter(({ furnished }) => furnished === kind)));
      const nearest = own.findLast(({ from }) => from < first) || own[0];
      hasFurnished = hasFurnished || furnisheddays > 0;
      if (baredays > 0) {
        bare.add(String(_id));
      }
      const empty = nearest ? Number(nearest.furnished) : Number(isOwner && type !== 'commercial');
      parts.set(String(_id), furnisheddays + baredays > 0 ? furnisheddays / (furnisheddays + baredays) : empty);
    }
    const values = [...parts.values()];
    let common = isOwner ? 1 : 0;
    if (isOwner && values.length > 0) {
      const own = (receipts || await this.container.get('furnished').getReceipts(condo)).filter((item) => item.year === year && item.amount > 0);
      const total = sum(own.map(({ amount }) => amount));
      common = values.every((value) => value === values[0]) || total <= 0
        ? values.reduce((result, value) => result + value, 0) / values.length
        : sum(own.filter(({ furnished }) => furnished).map(({ amount }) => amount)) / total;
    }
    const { getShares, divide } = await this.container.get('sharekey').getDivider(condo._id);
    const get = (property) => parts.get(String(property)) ?? common;
    const getOperation = (operation) => {
      if (ALWAYS_FURNISHED.includes(operation.category)) {
        return 1;
      }
      const shares = getShares(operation);
      return shares.reduce((result, { item, value }) => result + Number(value) * get(item), 0) / shares.reduce((result, { value }) => result + Number(value), 0);
    };
    return { year, get, getOperation, divide, bare, common, hasFurnished, furnished: values.length === 0 ? isOwner : values.some((value) => value > 0), unfurnished: values.some((value) => value < 1) };
  }

  /** Price and works of a property, as they are in the accounts. */
  async getCosts(condoid, property, to = undefined) {
    const { getPart } = await this.container.get('sharekey').getDivider(condoid);
    const operations = await sci.operations.getAll(condoid, { state: 'confirmed', category: { $in: ['purchase', 'works'] }, ...(to && { date: { $lte: toDay(to) } }) });
    const add = (get) => sum(operations.map((operation) => getPart(operation, property, get(operation)) || 0));
    return { land: add(({ land = 0 }) => land), total: add(({ amount, vat = 0 }) => roundAmount(amount - vat)) };
  }

  /**
   * What the unfurnished rentals of an owner are in the accounts of a year, by code and positive for a credit: `current` for the income and the
   * expenses, `sheet` for the balance sheet.
   */
  async getUnfurnished(condo, { fromdate, todate }, split) {
    const [current, sheet] = [{}, {}];
    if (!split.unfurnished) {
      return { current, sheet };
    }
    const [from, to] = [toDay(fromdate), toDay(todate)];
    const add = (target, code, amount) => {
      target[code] = roundAmount((target[code] || 0) + amount);
    };
    const properties = await sci.properties.getAll(condo._id);
    const isSold = (property) => properties.some(({ _id, saledate }) => isSame(_id, property) && saledate && toDay(saledate) <= to);
    const operations = this.container.get('scioperation');
    for (const operation of await sci.operations.getAll(condo._id, { state: 'confirmed', date: { $lte: to } })) {
      const part = 1 - split.getOperation(operation);
      if (part <= 0) {
        continue;
      }
      for (const { code, debit = 0, credit = 0 } of await operations.getLines(operation)) {
        if (['6', '7'].includes(code[0])) {
          if (toDay(operation.date) >= from) {
            add(current, code, (credit - debit) * part);
          }
        } else if (!BANK_CODES.includes(code) && !code.startsWith('44')) {
          // Some properties of a building can be furnished, and not the other ones
          split.divide(operation, roundAmount(credit - debit)).filter(({ item }) => item && split.get(item) === 0 && !(code.startsWith('21') && isSold(item))).forEach(({ amount }) => add(sheet, code, amount));
        }
      }
    }
    const leases = new Set((await sci.leases.getAll(condo._id)).filter((lease) => !isFurnished(lease)).map(({ _id }) => String(_id)));
    const calls = (await sci.rentcalls.getAll(condo._id)).filter(({ lease, entry }) => entry && leases.has(String(lease)));
    const dates = new Map((await accountingentries.getByIds(condo._id, calls.map(({ entry }) => entry))).map(({ _id, date }) => [String(_id), toDay(date)]));
    for (const { entry, rent, charges, vat = 0, fees = 0 } of calls) {
      const date = dates.get(String(entry));
      if (date && date <= to) {
        add(sheet, '411', -(rent + charges + vat + fees));
        if (date >= from) {
          add(current, '706', rent);
          add(current, '708', charges);
          add(current, '758', fees);
        }
      }
    }
    return { current, sheet };
  }

  /** The fixed assets of the unfurnished properties are in the accounts, but not in the business: their depreciation and their sale neither. */
  async addAssets(condo, { fromdate, todate }, split, { current, sheet }) {
    const add = (target, code, amount) => {
      target[code] = roundAmount((target[code] || 0) + amount);
    };
    const [from, to] = [toDay(fromdate), toDay(todate)];
    const assets = await sci.assets.getAll(condo._id);
    for (const asset of assets.filter(({ property, component, startdate }) => property && component !== 'furniture' && toDay(startdate) <= to)) {
      const part = 1 - split.get(asset.property);
      const isSold = asset.disposaldate && toDay(asset.disposaldate) <= to;
      if (part <= 0 || (isSold && toDay(asset.disposaldate) < from)) {
        continue;
      }
      const total = getDepreciation(asset, to);
      add(current, '681', -(total - getDepreciation(asset, new Date(from - 1))) * part);
      if (isSold) {
        add(current, '657', -(asset.value - total) * part);
      } else if (part === 1) {
        add(sheet, '2813', total);
      }
    }
    for (const { _id } of await sci.properties.getAll(condo._id, { saledate: { $gte: from, $lte: to } })) {
      if (split.get(_id) < 1 && !assets.some(({ property }) => isSame(property, _id))) {
        add(current, '657', -(await this.getCosts(condo._id, _id)).total * (1 - split.get(_id)));
      }
    }
    return { current, sheet };
  }
}
