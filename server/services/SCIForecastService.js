import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { CATEGORIES } from './scichart.js';
import { addDays, addMonths, getLoanSchedule, getToday, isRunning, toDay } from './scirules.js';
import { getSeasonCommission, getSeasonReceipts } from './SeasonalService.js';

const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
// What usually comes back every year, unlike the works, the fees of a purchase and the exceptional expenses
const USUAL = ['management', 'fees', 'platform_fees', 'services', 'insurance', 'repairs', 'utilities', 'property_tax', 'condo_provisions', 'bank_fees', 'social_contributions'];
const isResult = ({ code }) => ['6', '7'].includes(code[0]);

/** What an SCI, or an owner, should still receive and pay until the end of the current year. */
export default class SCIForecastService {
  constructor(container) {
    this.container = container;
  }

  /** Amounts of the income and expense accounts, positive for a credit: [{ code, amount }]. Nothing when the year is not the current one. */
  async getExpected(condo, exercise) {
    if (!isRunning(exercise)) {
      return undefined;
    }
    const isIn = (date) => toDay(date) >= toDay(exercise.fromdate) && toDay(date) <= toDay(exercise.todate);
    const operations = await sci.operations.getAll(condo._id, { state: { $in: ['draft', 'confirmed'] } });
    const drafts = operations.filter(({ state, date }) => state === 'draft' && isIn(date));
    // The entries written by hand can wait to be confirmed too
    const [entries, rents, interests, usual] = [
      await this.container.get('sciresult').getBalances(condo, exercise, 'draft'), await this.getRents(condo, isIn, exercise), await this.getInterests(condo, isIn), await this.getUsual(condo, exercise, operations, isIn)
    ];
    const lines = await Promise.all(drafts.map((operation) => this.container.get('scioperation').getLines(operation)));
    return [...lines.flat().map(({ code, debit = 0, credit = 0 }) => ({ code, amount: roundAmount(credit - debit) })), ...entries, ...rents, ...interests, ...usual].filter((line) => isResult(line) && line.amount !== 0);
  }

  /** The rents of the leases which are not called yet, without VAT. */
  async getRents(condo, isIn, { todate }) {
    const rentals = this.container.get('rental');
    const calls = await Promise.all((await sci.leases.getAll(condo._id)).map((lease) => rentals.getMissingCalls(lease, todate)));
    const missing = calls.flat().filter(({ fromdate }) => isIn(fromdate));
    return [{ code: '706', amount: sum(missing.map(({ rent }) => rent)) }, { code: '708', amount: sum(missing.map(({ charges }) => charges)) }];
  }

  /** The payments of the loans which reached their date are already prepared as drafts. */
  async getInterests(condo, isIn) {
    const next = (await sci.loans.getAll(condo._id)).flatMap(getLoanSchedule).filter(({ date }) => toDay(date) > getToday() && isIn(date));
    return [{ code: '661', amount: -sum(next.map(({ interest }) => interest)) }, { code: '616', amount: -sum(next.map(({ insurance }) => insurance)) }];
  }

  /**
   * The usual expenses and the tourist rentals: what came during the same days one year before. It stays below what is missing to reach the
   * total of the previous year: a yearly payment which came earlier this time is not counted twice.
   */
  async getUsual(condo, { fromdate, todate }, operations, isIn) {
    const sold = new Set((await sci.properties.getAll(condo._id)).filter(({ saledate }) => saledate).map(({ _id }) => String(_id)));
    const recorded = await sci.seasons.getAll(condo._id);
    const pending = await this.container.get('seasonal').pending(condo, recorded);
    const expected = pending.filter(s => !s.conflict && s.gross > 0 && isIn(s.todate) && !sold.has(String(s.property)));
    const seasons = [...recorded, ...expected].flatMap((season) => [
      { key: 'receipts', code: '7061', date: season.todate, property: season.property, amount: getSeasonReceipts(season) },
      { key: 'commissions', code: '6222', date: season.todate, property: season.property, amount: -getSeasonCommission(season) }
    ]);
    const items = [...seasons, ...operations.filter(({ category }) => USUAL.includes(category)).map(({ category, date, property, amount, vat = 0 }) => ({ key: category, code: CATEGORIES[category].code, date, property, amount: vat - amount }))];
    const [start, end] = [addMonths(fromdate, -12), addMonths(todate, -12)];
    const today = addMonths(getToday(), -12);
    const isPrevious = ({ date, property }) => toDay(date) >= start && toDay(date) <= end && !sold.has(String(property));
    return [...Map.groupBy(items, ({ key }) => key).values()].map((list) => {
      const total = (test) => Math.abs(sum(list.filter(test).map(({ amount }) => amount)));
      const missing = Math.max(0, total(isPrevious) - total(({ date }) => isIn(date)));
      const same = total((item) => isPrevious(item) && toDay(item.date) >= addDays(today, 1));
      const booked = key => sum(expected.map(key));
      const known = list[0].key === 'receipts' ? booked(getSeasonReceipts) : list[0].key === 'commissions' ? -booked(getSeasonCommission) : 0;
      return { code: list[0].code, amount: roundAmount(known + Math.sign(list[0].amount) * Math.min(missing, Math.max(0, same - Math.abs(known)))) };
    });
  }
}
