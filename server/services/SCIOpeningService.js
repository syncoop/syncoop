import * as accountingentries from '../db/accountingentries.js';
import * as sci from '../db/sci.js';
import { divideAmount, roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change } from './lock.js';
import { getAssetCodes } from './scichart.js';
import { addDays, getDepreciation, getLoanSchedule, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const LABEL = 'Reprise';

/**
 * Situation of a company which existed before its first year here. Each amount is written against the retained earnings, as well as the
 * money of the bank: what remains there is really the result of the previous years.
 */
export default class SCIOpeningService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async getFirstExercise(condo) {
    const exercises = (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state }) => state !== 'canceled').sort((a, b) => a.fromdate - b.fromdate);
    return exercises[0];
  }

  /** What can be deduced from the leases, the loans, the fixed assets and the shares. The rest is only known by the user. */
  async getProposal(condo) {
    const exercise = await this.getFirstExercise(condo);
    const first = toDay(exercise.fromdate);
    const isOld = (date) => date && toDay(date) < first;
    const done = (await sci.operations.count(condo._id, { opening: true })) > 0 || await this.hasEntries(condo, exercise);
    const assets = (await sci.assets.getAll(condo._id)).filter(({ startdate, disposaldate }) => isOld(startdate) && !isOld(disposaldate));
    const isOwner = condo.company.regime === 'bic';
    const isFurniture = ({ component }) => component === 'furniture';
    const associates = isOwner ? [] : (await this.container.get('sci').getAssociates(condo._id, first)).filter(({ bare, usufruct }) => bare + usufruct > 0);
    const capital = divideAmount(condo.company.capital || 0, associates.map(({ bare }) => bare));
    const getTotal = (list) => (condo.company.regime === 'ir' ? 0 : sum(list.map((asset) => getDepreciation(asset, addDays(first, -1)))));
    return {
      done, closed: exercise.state !== 'opened', date: first, regime: condo.company.regime, bank: 0, reserves: 0,
      properties: (await sci.properties.getAll(condo._id, {}, { label: 1 })).filter(({ saledate }) => !isOld(saledate)).map(({ _id, label }) => {
        const own = assets.filter(({ property, component }) => isSame(property, _id) && !isFurniture({ component }));
        const land = sum(own.filter(({ component }) => component === 'land').map(({ value }) => value));
        return { target: _id, label, land, amount: sum(own.map(({ value }) => value)) };
      }),
      furniture: sum(assets.filter(isFurniture).map(({ value }) => value)),
      depreciation: getTotal(assets.filter((asset) => !isFurniture(asset))),
      furnituredepreciation: getTotal(assets.filter(isFurniture)),
      loans: (await sci.loans.getAll(condo._id)).filter(({ firstdate }) => isOld(addDays(firstdate, -31))).map((loan) => ({
        target: loan._id, label: loan.label, amount: (getLoanSchedule(loan).findLast(({ date }) => date < first) || { remaining: loan.amount }).remaining
      })),
      deposits: (await sci.leases.getAll(condo._id, {}, { num: 1 })).filter(({ startdate, enddate }) => isOld(startdate) && !isOld(enddate)).map((lease) => ({ target: lease._id, label: this.container.get('rental').getTenantName(lease), amount: lease.deposit })),
      capital: associates.map(({ _id, name }, index) => ({ target: _id, label: name, amount: capital[index] })),
      currents: associates.map(({ _id, name }) => ({ target: _id, label: name, amount: 0 }))
    };
  }

  async hasEntries(condo, exercise) {
    return (await accountingentries.getAllByCondo(condo._id, exercise._id, undefined, undefined, undefined, 'confirmed', 'opening')).some(({ reversal, reversedby }) => !reversal && !reversedby);
  }

  async apply(condo, values) {
    const { done, closed, date, depreciation, furniture, furnituredepreciation } = await this.getProposal(condo);
    if (done || closed) {
      throw new RuleError('opening_done', 'The opening balances are already recorded, or the first year is closed.');
    }
    const amount = (value) => {
      const result = roundAmount(Number(value ?? 0));
      if (!Number.isFinite(result)) {
        throw new InvalidRequestError('An amount is not valid.');
      }
      return result;
    };
    const lists = Object.fromEntries(['properties', 'loans', 'deposits', 'capital', 'currents'].map((key) => [key, (values[key] || []).filter((item) => amount(item.amount) !== 0)]));
    return change(condo._id, async () => {
      const operations = this.container.get('scioperation');
      const create = (category, label, item) => operations.create(condo._id, { date, category, label: LABEL + ' - ' + (item.label || label), ...item, target: undefined }, true);
      let retained = 0;
      for (const { target, label, amount: value, land } of lists.properties) {
        await create('purchase', label, { label, property: target, amount: amount(value), land: amount(land) });
        retained += -amount(value);
      }
      for (const [key, category, field] of [['loans', 'loan_in', 'loan'], ['deposits', 'deposit_in', 'lease'], ['capital', 'capital', 'associate']]) {
        for (const { target, label, amount: value } of lists[key]) {
          await create(category, label, { label, [field]: target, amount: amount(value) });
          retained += amount(value);
        }
      }
      // An associate can also owe money to the company
      for (const { target, label, amount: value } of lists.currents) {
        await create(amount(value) > 0 ? 'current_in' : 'current_out', label, { label, associate: target, amount: Math.abs(amount(value)) });
        retained += amount(value);
      }
      const [bank, reserves] = [amount(values.bank), amount(values.reserves)];
      // The furniture has its own accounts
      const correction = roundAmount(bank + furniture - furnituredepreciation - depreciation - reserves);
      const result = roundAmount(correction - retained);
      const codes = getAssetCodes('furniture');
      // 110 already has the opposite of the amounts above
      const lines = [{ code: '512', debit: bank }, { code: '2813', credit: depreciation }, { code: codes.code, debit: furniture }, { code: codes.depreciation, credit: furnituredepreciation }, { code: '1068', credit: reserves }];
      if (condo.company.regime === 'bic') {
        lines.push({ code: '110', credit: retained }, { code: '108', credit: result });
      } else {
        lines.push(...(result >= 0 ? [{ code: '110', credit: correction }] : [{ code: '110', credit: retained }, { code: '119', debit: -result }]));
      }
      const exercise = await this.getFirstExercise(condo);
      await operations.writeEntry(condo._id, exercise, { label: LABEL + ' - Soldes', date, type: 'opening' }, lines);
      this.logger.info('Opening balances of SCI #' + condo._id + ' recorded');
      return { retained: result };
    });
  }

  /** To correct them: everything is canceled, as long as the year is not closed. */
  remove(condo) {
    return change(condo._id, async () => {
      const exercise = await this.getFirstExercise(condo);
      if (exercise.state !== 'opened') {
        throw new RuleError('opening_done', 'The first year is closed.');
      }
      for (const { _id } of await sci.operations.getAll(condo._id, { opening: true })) {
        await this.container.get('scioperation').remove(condo._id, _id);
      }
      const entries = await accountingentries.getAllByCondo(condo._id, exercise._id, undefined, undefined, undefined, 'confirmed', 'opening');
      await this.container.get('accounting').removeEntries(condo._id, entries.filter(({ reversal, reversedby }) => !reversal && !reversedby).map(({ _id }) => _id));
      return { matched: 1 };
    });
  }
}
