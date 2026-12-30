import { id } from '../db/connection.js';
import * as accountingentries from '../db/accountingentries.js';
import * as accountingexercises from '../db/accountingexercises.js';
import * as budgets from '../db/budgets.js';
import * as expenses from '../db/expenses.js';
import { fundings } from '../db/fundings.js';
import * as fundraisings from '../db/fundraisings.js';
import * as votedbudgets from '../db/votedbudgets.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getReceived, getRemaining } from './FundingService.js';
import { change } from './lock.js';
import { addDays, addMonths, getToday, isRunning, toDay } from './scirules.js';
import { isCurrentOwner } from './owners.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const RESULT_CLASSES = ['expense', 'income'];
// These entries only move the amounts to the owners, or between two years
const TRANSFERS = ['detail', 'closing', 'opening', 'transfer'];
// Accounts of the works and of the exceptional operations, in the second part of the annex 2
const WORKS_CODES = /^(661|67|68|70[2-5]|712|718|78)/;
// Works fund, subsidies and loans which pay for works
const FUNDING_CODES = ['705', '711', '712'];
const GENERAL = 'general';
// Order of the chart of accounts (105 before 12), then the number of the estate
const byCode = (a, b) => a.code.split('-')[0].localeCompare(b.code.split('-')[0]) || a.code.localeCompare(b.code, undefined, { numeric: true });

/** Add amounts by key. */
class Totals extends Map {
  add(key, amount) {
    return this.set(String(key), roundAmount(this.of(key) + amount));
  }

  of(key) {
    return this.get(String(key)) || 0;
  }
}

/**
 * End of the year of a condominium, and its five statements: decree 2005-240 of March 14th, 2005. The result of the current operations is
 * divided between the owners with the closing (article 8), and the one of the works only once they are finished: it waits on the account 12.
 */
export default class ClosingService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** The indicator for a single year does not need the names of the owners or earlier exercises. */
  async movementData(condo, exercise) {
    const accounting = this.container.get('accounting');
    const numbers = [...await accounting.getAllAccountingNumbers(condo.region, undefined, undefined, null), ...await accounting.getAllAccountingNumbers(condo.region, undefined, undefined, condo._id)];
    const byId = new Map(numbers.map((number) => [number._id.toString(), number]));
    const entries = exercise
      ? await accounting.getAllEntriesOnExercise(condo._id, exercise._id, undefined, undefined, undefined, 'confirmed')
      : await accountingentries.getAllConfirmed(condo._id);
    return {
      numbers, entries,
      budgets: await budgets.getAll(condo._id),
      expenses: new Map((await expenses.getAll(condo._id, true)).map((expense) => [expense._id.toString(), expense])),
      number: (numberid) => byId.get(String(numberid)) || { code: '???', label: '' }
    };
  }

  /** Everything the calculations need about the condominium. */
  async load(condo) {
    const movements = await this.movementData(condo);
    const { numbers } = movements;
    const accounting = this.container.get('accounting');
    const estates = await this.container.get('condominium').getAllEstates(condo._id);
    estates.sort((a, b) => a.num - b.num);
    const exercises = (await accounting.getAllExercises(condo._id)).filter(({ state }) => state !== 'canceled').sort((a, b) => a.fromdate - b.fromdate);
    const people = new Map();
    for (const { user, guest } of estates.flatMap(({ owners }) => owners || [])) {
      const person = await this.container.get(user ? 'user' : 'guest').getById(user || guest);
      if (person) {
        people.set(String(user || guest), person.contact.firstname + ' ' + person.contact.lastname);
      }
    }
    const list = await fundings.getAll(condo._id, {}, { date: 1 });
    for (const funding of list) {
      funding.resolved = await accounting.resolveDivision(condo._id, funding.division, estates);
    }
    return {
      fundings: list,
      ...movements, condo, estates, people, exercises,
      fundraisings: (await fundraisings.getAll(condo._id)).filter(({ state }) => state === 'published'),
      find: (code) => {
        const number = numbers.find((item) => item.code === code && !item.condo);
        if (!number) {
          throw new RuleError('chart_missing', 'The account ' + code + ' is missing in the chart of accounts.');
        }
        return number;
      },
      owner: (estateid) => {
        const number = numbers.find(({ estate, code }) => estate && isSame(estate, estateid) && code.startsWith('450'));
        if (!number) {
          throw new RuleError('chart_missing', 'An estate has no account.');
        }
        return number;
      }
    };
  }

  getExerciseEntries({ entries }, exercise) {
    return entries.filter((entry) => isSame(entry.exercise, exercise._id));
  }

  /** Confirmed calls which are not given back yet, by budget: [{ budget, estate, amount, exercise }]. */
  getCalls({ fundraisings: list, entries }) {
    const known = new Map(entries.map((entry) => [entry._id.toString(), entry]));
    return list.flatMap((fundraising) => fundraising.splits.flatMap(({ entries: calls }) => calls.flatMap(({ estate, accountingentries: [callid, refundid] }) => {
      const call = known.get(String(callid));
      const refund = refundid && known.get(String(refundid));
      // A canceled entry has its own reversal
      if (!call || call.reversedby || (refund && !refund.reversedby)) {
        return [];
      }
      return fundraising.budgets.map((budget, index) => ({ budget, estate, amount: call.splits[index + 1]?.credit || 0, exercise: call.exercise, date: call.date }));
    })));
  }

  /** What the works of a budget cost to each estate: [{ estate, amount, exercise }]. */
  getWorksParts({ entries, expenses, number }, budget) {
    return entries.filter(({ type, expense }) => type === 'detail' && isSame(expenses.get(String(expense))?.budget, budget._id)).flatMap(({ splits, exercise }) => (
      splits.map(({ accountnumber, debit = 0, credit = 0 }) => ({ estate: number(accountnumber).estate, amount: debit - credit, exercise })).filter(({ estate }) => estate)
    ));
  }

  /** The works fund, the loans and the subsidies which pay for the works of a budget, by estate: [{ estate, amount, exercise, code }]. */
  getFundingParts({ entries, fundings: list, number }, budget) {
    return list.filter((funding) => isSame(funding.budget, budget._id)).flatMap((funding) => (
      entries.filter((entry) => isSame(entry.funding, funding._id)).flatMap(({ splits, exercise }) => (
        splits.map(({ accountnumber, debit = 0, credit = 0 }) => ({ code: number(accountnumber).code, amount: roundAmount(credit - debit) }))
          .filter(({ code, amount }) => FUNDING_CODES.includes(code) && amount !== 0)
          .flatMap(({ code, amount }) => this.divideFunding(funding, amount).map((part) => ({ ...part, exercise, code })))
      ))
    ));
  }

  divideFunding({ resolved: { division, estates }, fundParts, amount: original }, amount) {
    if (fundParts && Math.abs(amount) === original) {
      return fundParts.map(part => ({ estate: part.estate, amount: part.amount * Math.sign(amount) }));
    }
    return this.container.get('accounting').divideBetweenEstates(amount, division, estates).map((part, index) => ({ estate: estates[index]._id, amount: part }));
  }

  /** Expenses of a budget until the end of a year. */
  getWorksCost(data, budget, exercise) {
    const known = new Set(data.exercises.filter(({ fromdate }) => fromdate <= exercise.fromdate).map(({ _id }) => _id.toString()));
    return sum(data.entries.filter((entry) => known.has(entry.exercise.toString()) && !TRANSFERS.includes(entry.type) && isSame(data.expenses.get(String(entry.expense))?.budget, budget._id))
      .flatMap(({ splits }) => splits).filter(({ accountnumber }) => data.number(accountnumber).nclass === 'expense').map(({ debit = 0, credit = 0 }) => debit - credit));
  }

  /** A subsidy becomes an income as the works it pays for progress, and entirely once they are finished. */
  getSubsidyLines(data, exercise, finishing = undefined) {
    return data.fundings.filter(({ type, date }) => type === 'subsidy' && toDay(date) <= toDay(exercise.todate)).flatMap((funding) => {
      const budget = data.budgets.find(({ _id }) => isSame(_id, funding.budget));
      if (!budget || budget.finished || (finishing && !isSame(finishing._id, budget._id))) {
        return [];
      }
      const progress = finishing || !(budget.amount > 0) ? 1 : Math.max(0, Math.min(1, this.getWorksCost(data, budget, exercise) / budget.amount));
      const known = sum(data.entries.filter((entry) => isSame(entry.funding, funding._id)).flatMap(({ splits }) => splits)
        .filter(({ accountnumber }) => data.number(accountnumber).code === '711').map(({ debit = 0, credit = 0 }) => credit - debit));
      const amount = roundAmount(roundAmount(funding.amount * progress) - known);
      const line = this.toLine('Subvention acquise - ' + funding.label, [[data.find('131')._id, -amount], [data.find('711')._id, amount]]);
      return line.splits.length > 0 ? [{ ...line, type: 'funding', linked: true, funding: funding._id }] : [];
    });
  }

  /** As if the lines were already written. */
  withLines(data, exercise, lines) {
    return { ...data, entries: [...data.entries, ...lines.map((line) => ({ _id: id(), ...line, exercise: exercise._id }))] };
  }

  /**
   * The works are finished: what the owners paid for them is replaced with their actual cost.
   * The previous years are on the account 12, the current one still on the accounts of the calls.
   */
  getWorksLine(data, budget, exercise) {
    const isCurrent = (item) => isSame(item.exercise, exercise._id);
    const calls = this.getCalls(data).filter((call) => isSame(call.budget, budget._id));
    const parts = this.getWorksParts(data, budget);
    const funds = this.getFundingParts(data, budget);
    const owners = new Totals();
    calls.forEach(({ estate, amount }) => owners.add(estate, amount));
    funds.forEach(({ estate, amount }) => owners.add(estate, amount));
    parts.filter((part) => !isCurrent(part)).forEach(({ estate, amount }) => owners.add(estate, -amount));
    const called = sum(calls.filter(isCurrent).map(({ amount }) => amount));
    const financed = FUNDING_CODES.map((code) => [code, sum(funds.filter((part) => isCurrent(part) && part.code === code).map(({ amount }) => amount))]);
    return this.toLine('Clôture des travaux - ' + budget.label, [
      [data.find('702')._id, -called], ...financed.map(([code, amount]) => [data.find(code)._id, -amount]),
      [data.find('12')._id, -roundAmount(sum([...owners.values()]) - called - sum(financed.map(([, amount]) => amount)))],
      ...[...owners].map(([estate, amount]) => [data.owner(estate)._id, amount])
    ]);
  }

  /** From signed amounts, positive for a credit. */
  toLine(label, amounts) {
    const splits = amounts.map(([accountnumber, amount]) => [accountnumber, roundAmount(amount)]).filter(([, amount]) => amount !== 0)
      .map(([accountnumber, amount]) => ({ accountnumber, ...(amount > 0 ? { credit: amount } : { debit: -amount }) }));
    return { label, splits };
  }

  /** Confirmed balance of each account of a year, positive for a credit. */
  getBalances(data, exercise, lines = []) {
    const balances = new Totals();
    [...this.getExerciseEntries(data, exercise), ...lines].flatMap(({ splits }) => splits).forEach(({ accountnumber, debit = 0, credit = 0 }) => balances.add(accountnumber, credit - debit));
    return balances;
  }

  /** The entries of the end of the year. */
  prepare(current, exercise) {
    const isCurrent = (item) => isSame(item.exercise, exercise._id);
    const subsidies = this.getSubsidyLines(current, exercise);
    const data = this.withLines(current, exercise, subsidies);
    const calls = this.getCalls(data).filter(isCurrent);
    const lines = [];

    // The provisions of the current operations are given back: the owners already have their part of each expense
    const regular = calls.filter(({ budget }) => data.budgets.find(({ _id }) => isSame(_id, budget))?.type === 'regular');
    const provisions = new Totals();
    regular.forEach(({ estate, amount }) => provisions.add(estate, amount));
    lines.push(this.toLine('Régularisation des provisions ' + exercise.label, [
      [data.find('701')._id, -sum([...provisions.values()])], ...[...provisions].map(([estate, amount]) => [data.owner(estate)._id, amount])
    ]));

    // The works which continue wait on the account 12, with their calls and their cost
    for (const budget of data.budgets.filter((item) => item.type === 'exceptional' && !this.isFinished(item, exercise))) {
      const called = sum(calls.filter((call) => isSame(call.budget, budget._id)).map(({ amount }) => amount));
      const costs = new Totals();
      this.getWorksParts(data, budget).filter(isCurrent).forEach(({ estate, amount }) => costs.add(estate, amount));
      const cost = sum([...costs.values()]);
      const funds = this.getFundingParts(data, budget).filter(isCurrent);
      const financed = FUNDING_CODES.map((code) => [code, sum(funds.filter((part) => part.code === code).map(({ amount }) => amount))]);
      lines.push(this.toLine('Travaux en cours - ' + budget.label, [
        [data.find('702')._id, -called], ...financed.map(([code, amount]) => [data.find(code)._id, -amount]),
        [data.find('12')._id, called + sum(financed.map(([, amount]) => amount)) - cost], ...[...costs].map(([estate, amount]) => [data.owner(estate)._id, amount])
      ]));
    }

    // The other income and expenses have no share key: they are divided between all the estates
    const rest = [...this.getBalances(data, exercise, lines)].filter(([number, amount]) => amount !== 0 && RESULT_CLASSES.includes(data.number(number).nclass));
    if (rest.length > 0) {
      const result = sum(rest.map(([, amount]) => amount));
      if (result !== 0) this.container.get('accounting').checkTotal(data.condo, data.estates);
      const parts = result === 0 ? [] : this.container.get('accounting').divideBetweenEstates(result, { type: 'fraction' }, data.estates);
      lines.push(this.toLine('Répartition du résultat ' + exercise.label, [
        ...rest.map(([number, amount]) => [id(number), -amount]), ...parts.map((amount, index) => [data.owner(data.estates[index]._id)._id, amount])
      ]));
    }
    return [...subsidies, ...lines.filter(({ splits }) => splits.length > 0)];
  }

  isFinished({ finished }, { todate }) {
    return !!finished && toDay(finished) <= toDay(todate);
  }

  /** The year after this one, created when it does not exist yet. */
  async getNextExercise({ condo, exercises }, exercise) {
    const next = exercises.find(({ fromdate }) => toDay(fromdate) > toDay(exercise.todate));
    const fromdate = addDays(exercise.todate, 1);
    if (next && toDay(next.fromdate) <= fromdate) {
      return next;
    }
    const todate = addDays(addMonths(fromdate, 12), -1);
    if (next && toDay(next.fromdate) <= todate) {
      throw new RuleError('exercise_dates', 'The next accounting year does not start after this one.');
    }
    return this.container.get('accounting').createExercise(condo._id, { fromdate, todate, label: todate.getUTCFullYear().toString(), previousexercise: exercise._id }, condo.region);
  }

  /** Write the entries of the end of the year, close it, and give its balances to the next one. */
  close(condo, exerciseid) {
    return change(condo._id, async () => {
      const accounting = this.container.get('accounting');
      const exercise = await accounting.getOpenExercise(condo._id, exerciseid);
      if (exercise.state !== 'opened' || getToday() <= toDay(exercise.todate)) {
        throw new RuleError('close_early', 'The year is not over, or not opened.');
      }
      await this.container.get('funding').recordAll(condo, exercise.todate);
      let data = await this.load(condo);
      if (data.exercises.some(({ state, fromdate }) => state !== 'closed' && fromdate < exercise.fromdate)) {
        throw new RuleError('close_order', 'A previous year is not closed.');
      }
      this.logger.info('Closing exercise #' + exercise._id + ' of condominium #' + condo._id);
      const next = await this.getNextExercise(data, exercise);
      await this.settleDrafts(data, exercise, next);

      data = await this.load(condo);
      for (const line of this.prepare(data, exercise)) {
        await accounting.createEntry(condo._id, exercise._id, { type: 'closing', ...line, date: toDay(exercise.todate) });
      }
      data = await this.load(condo);
      const opening = this.toLine('À-nouveaux ' + exercise.label, [...this.getBalances(data, exercise)].map(([number, amount]) => [id(number), amount]));
      if (opening.splits.some(({ accountnumber }) => RESULT_CLASSES.includes(data.number(accountnumber).nclass))) {
        throw new Error('The result of exercise #' + exercise._id + ' is not entirely divided.');
      }
      if (opening.splits.length > 0) {
        await accounting.createEntry(condo._id, next._id, { ...opening, date: toDay(next.fromdate), type: 'opening' });
      }
      const result = await accounting.updateExerciseState(condo._id, exercise._id, 'closed');
      if (next.state === 'draft') {
        await accounting.updateExerciseState(condo._id, next._id, 'opened');
      }
      return result;
    });
  }

  /** The invoices which are not paid, and the calls of the next year, continue in the next year. */
  async settleDrafts({ condo, fundraisings: list }, exercise, next) {
    const accounting = this.container.get('accounting');
    const drafts = (await accounting.getAllEntriesOnExercise(condo._id, exercise._id)).filter(({ state }) => state === 'draft');
    const calls = list.flatMap(({ splits }) => splits.flatMap(({ entries }) => entries.map(({ accountingentries: ids }) => ids.map(String))));
    const byId = new Map(drafts.map((entry) => [entry._id.toString(), entry]));
    const waiting = [];
    const isLater = ({ date }) => toDay(date) > toDay(exercise.todate);
    const move = (entry) => accountingentries.move(condo._id, entry._id, next._id, isLater(entry) ? entry.date : toDay(next.fromdate));
    for (const entry of drafts) {
      const refunded = entry.type === 'closing' && calls.find(([, refund]) => refund === entry._id.toString());
      if (refunded) {
        // Replaced by the entries of the closing, unless its call is for the next year, where it can already be
        await (isLater(byId.get(refunded[0]) || entry) ? move(entry) : accounting.removeDraftEntries(condo._id, [entry._id]));
      } else if (entry.auto && !isLater(entry)) {
        await accounting.updateEntryState(condo._id, entry._id, 'confirmed');
      } else if (entry.auto || entry.type === 'payment' || (entry.type === 'fundraising' && isLater(entry))) {
        await move(entry);
      } else {
        waiting.push(entry);
      }
    }
    if (waiting.length > 0) {
      throw new RuleError('close_drafts', 'Some entries of the year are not confirmed.');
    }
  }

  /** The works are received and paid by the owners according to their actual cost. */
  finishWorks(condo, budgetid) {
    return change(condo._id, async () => {
      const accounting = this.container.get('accounting');
      let data = await this.load(condo);
      const budget = data.budgets.find(({ _id }) => isSame(_id, budgetid));
      if (!budget) {
        return null;
      }
      const exercise = data.exercises.find(({ state }) => state === 'opened');
      if (budget.type !== 'exceptional' || budget.finished || !exercise) {
        throw new RuleError('works_finished', 'These works are already finished, or there is no opened accounting year.');
      }
      const expenses = [...data.expenses.values()].filter((expense) => isSame(expense.budget, budget._id));
      const drafts = [];
      for (const { _id } of expenses) {
        drafts.push(...(await accounting.getExpenseEntries(condo._id, _id)).filter(({ state, auto }) => state === 'draft' && auto));
      }
      const callids = new Set(data.fundraisings.filter((item) => item.budgets.some((other) => isSame(other, budget._id)))
        .flatMap(({ splits }) => splits.flatMap(({ entries }) => entries.map(({ accountingentries: [call] }) => call.toString()))));
      const confirmed = new Set(data.entries.map(({ _id }) => _id.toString()));
      if (drafts.length > 0 || [...callids].some((call) => !confirmed.has(call))) {
        throw new RuleError('works_drafts', 'Some calls or expenses of these works are still expected.');
      }
      const isAfter = (item) => data.exercises.find(({ _id }) => isSame(_id, item.exercise))?.fromdate > exercise.fromdate;
      if ([...this.getCalls(data).filter((call) => isSame(call.budget, budget._id)), ...this.getWorksParts(data, budget), ...this.getFundingParts(data, budget)].some(isAfter)) {
        throw new RuleError('works_years', 'The works continue in the next accounting year: close the current one first.');
      }
      if (data.fundings.some((funding) => funding.type === 'loan' && isSame(funding.budget, budget._id) && getReceived(funding) < funding.amount)) {
        throw new RuleError('works_loan', 'A loan of these works is not entirely received.');
      }
      const today = getToday();
      const date = accounting.isInExercise(today, exercise) ? today : (today < toDay(exercise.fromdate) ? toDay(exercise.fromdate) : toDay(exercise.todate));
      this.logger.info('Finishing the works of budget #' + budget._id);
      const subsidies = this.getSubsidyLines(data, exercise, budget);
      for (const subsidy of subsidies) {
        await accounting.createEntry(condo._id, exercise._id, { ...subsidy, date });
      }
      data = this.withLines(data, exercise, subsidies);
      const line = this.getWorksLine(data, budget, exercise);
      if (line.splits.length > 0) {
        await accounting.createEntry(condo._id, exercise._id, { ...line, date, type: 'closing' });
      }
      await budgets.setFinished(condo._id, budget._id, date);
      // The calls are settled: their own refund must not be confirmed afterwards
      for (const { splits } of data.fundraisings.filter((item) => item.budgets.every((other) => isSame(other, budget._id)))) {
        await accounting.removeDraftEntries(condo._id, splits.flatMap(({ entries }) => entries.flatMap(({ accountingentries: ids }) => ids.slice(1))));
      }
      return { matched: 1, finished: date };
    });
  }

  /**
   * What the assembly decided about the accounts of a closed year. The result was already divided between the owners with the closing
   * (decree of March 14th, 2005, article 8): the entries do not change, whatever the decision is.
   */
  async approve(condo, exerciseid, { state, date, assembly, note } = {}) {
    const exercise = await this.container.get('accounting').getExercise(condo._id, exerciseid);
    if (!exercise) {
      return null;
    }
    if (exercise.state !== 'closed') {
      throw new RuleError('approval_open', 'The year must be closed before.');
    }
    if (state && !(toDay(date) > toDay(exercise.todate) && toDay(date) <= getToday())) {
      throw new RuleError('approval_date', 'The date must be after the end of the year, and not in the future.');
    }
    if (state && assembly && !await this.container.get('assembly').getById(condo._id, assembly)) {
      throw new InvalidRequestError('Unknown assembly.');
    }
    this.logger.info('Approval of exercise #' + exerciseid + ': ' + (state || 'none'));
    return accountingexercises.setApproval(condo._id, exercise._id, state && { state, date: toDay(date), ...(assembly && { assembly: id(assembly.toString()) }), ...(note && { note }) });
  }

  /* ---- Statements ---- */

  saveVoted(condo, year, lines) {
    return votedbudgets.save(condo._id, Number(year), lines);
  }

  /** The five annexes of the decree. Before the closing, they show what it would give. */
  async getStatements(condo, exerciseid) {
    let data = await this.load(condo);
    const exercise = data.exercises.find(({ _id }) => isSame(_id, exerciseid));
    if (!exercise) {
      return null;
    }
    const previous = data.exercises.findLast(({ fromdate }) => fromdate < exercise.fromdate);
    // The subsidies are an income of the year, unlike what the closing divides
    for (const item of [previous, exercise].filter((item) => item && item.state !== 'closed')) {
      data = this.withLines(data, item, this.getSubsidyLines(data, item));
    }
    const year = toDay(exercise.todate).getUTCFullYear();
    const voted = new Map((await votedbudgets.getAll(condo._id)).map((item) => [item.year, item.lines]));
    const drafts = (await this.container.get('accounting').getAllEntriesOnExercise(condo._id, exercise._id)).filter(({ state, type, date }) => state === 'draft' && type !== 'closing' && toDay(date) <= toDay(exercise.todate));
    const keys = await this.container.get('sharekey').getAll(condo._id);
    return {
      exercise, previous: previous && { _id: previous._id, label: previous.label, approval: previous.approval?.state }, year, drafts: drafts.length,
      keys: keys.map(({ _id, label }) => ({ _id, label })),
      numbers: data.numbers.filter(({ nclass, code, condo: owner }) => nclass === 'expense' && !owner && !WORKS_CODES.test(code)).map(({ _id, code, label }) => ({ _id, code, label })).sort((a, b) => a.code.localeCompare(b.code)),
      voted: Object.fromEntries([0, 1, 2].map((count) => [year + count, voted.get(year + count) || []])),
      called: this.getCalled(data, exercise),
      situation: this.getSituation(data, exercise, previous),
      management: this.getManagement(data, exercise, previous, year, voted, isRunning(exercise) ? drafts : undefined),
      keysplit: this.getKeySplit(data, exercise, previous, year, voted, keys),
      works: this.getWorks(data, exercise, true),
      openworks: this.getWorks(data, exercise, false)
    };
  }

  /** Annex 1: what the condominium has, and what is due by and to the owners and the others. */
  getSituation(data, exercise, previous) {
    const read = (item) => {
      if (!item) {
        return new Totals();
      }
      return this.getBalances(data, item, item.state === 'closed' ? [] : this.prepare(data, item));
    };
    const [balances, before] = [read(exercise), read(previous)];
    const sides = { treasury: [], funds: [], claims: [], debts: [] };
    for (const number of new Set([...balances.keys(), ...before.keys()])) {
      const { code, label, nclass, estate } = data.number(number);
      const [amount, old] = [balances.of(number), before.of(number)];
      if (RESULT_CLASSES.includes(nclass) || (amount === 0 && old === 0)) {
        continue;
      }
      const line = { code, label, ...(estate && { estate, owner: this.getOwnerNames(data, estate) }) };
      if (nclass === 'financial') {
        sides.treasury.push({ ...line, amount: -amount, previous: -old });
      } else if (nclass === 'advance') {
        sides.funds.push({ ...line, amount, previous: old });
      } else {
        // An account can change of side between two years
        const [claim, debt] = [[-amount, -old], [amount, old]].map(([value, last]) => ({ ...line, amount: Math.max(0, value), previous: Math.max(0, last) }));
        [['claims', claim], ['debts', debt]].filter(([, { amount: value, previous: last }]) => value !== 0 || last !== 0).forEach(([side, item]) => sides[side].push(item));
      }
    }
    Object.values(sides).forEach((list) => list.sort(byCode));
    const total = (list, field) => sum(list.map((line) => line[field]));
    const totals = Object.fromEntries(Object.entries(sides).map(([side, list]) => [side, { amount: total(list, 'amount'), previous: total(list, 'previous') }]));
    // Only for information: the payments of a loan are recorded on their date
    const loans = data.fundings.filter(({ type }) => type === 'loan').map((loan) => ({
      label: loan.label, amount: getRemaining(loan, exercise.todate), previous: previous ? getRemaining(loan, previous.todate) : 0
    })).filter(({ amount, previous: old }) => amount !== 0 || old !== 0);
    return { ...sides, totals, loans };
  }

  /** The annex 1 comes with the list of the owners, with their name and amount. */
  getOwnerNames({ estates, people }, estateid) {
    const estate = estates.find(({ _id }) => isSame(_id, estateid));
    return [estate?.num, (estate?.owners || []).filter((owner) => isCurrentOwner(owner)).map(({ user, guest }) => people.get(String(user || guest))).filter(Boolean).join(', ')].filter(Boolean).join(' - ');
  }

  /** Movements of the income and expense accounts, without what was only divided between the owners: [{ number, amount, expense }]. */
  getMovements(data, exercise) {
    if (!exercise) {
      return [];
    }
    return this.getExerciseEntries(data, exercise).filter(({ type }) => !TRANSFERS.includes(type)).flatMap(({ date, splits, expense, funding }) => splits.map(({ accountnumber, debit = 0, credit = 0 }) => {
      const { nclass } = data.number(accountnumber);
      return { date, number: accountnumber, nclass, amount: roundAmount(nclass === 'expense' ? debit - credit : credit - debit), expense: data.expenses.get(String(expense)), funding };
    })).filter(({ nclass }) => RESULT_CLASSES.includes(nclass));
  }

  isWorks(data, { number, expense, funding }) {
    return !!funding || WORKS_CODES.test(data.number(number).code) || data.budgets.some(({ _id, type }) => type === 'exceptional' && isSame(_id, expense?.budget));
  }

  /**
   * Annex 2: the income and the expenses by nature, compared with what was voted. During the year, the drafts and the rest of the voted budget
   * give what is expected at its end.
   */
  getManagement(data, exercise, previous, year, voted, drafts = undefined) {
    const fields = ['previous', 'voted', 'actual', ...(drafts ? ['forecast'] : []), 'next', 'future'];
    const columns = [this.getMovements(data, previous), this.getMovements(data, exercise), drafts ? this.getMovements({ ...data, entries: drafts }, exercise) : []];
    const build = (nclass, works) => {
      const [before, actual, waiting] = columns.map((movements) => {
        const totals = new Totals();
        movements.filter((item) => item.nclass === nclass && this.isWorks(data, item) === works).forEach(({ number, amount }) => totals.add(number, amount));
        return totals;
      });
      const votes = [0, 1, 2].map((count) => {
        const totals = new Totals();
        if (!works) {
          const lines = voted.get(year + count) || [];
          if (nclass === 'expense') {
            lines.forEach(({ number, amount }) => totals.add(number, amount));
          } else if (lines.length > 0) {
            // The owners pay the whole budget in advance
            totals.add(data.find('701')._id, sum(lines.map(({ amount }) => amount)));
          }
        }
        return totals;
      });
      const lines = [...new Set([...before.keys(), ...actual.keys(), ...waiting.keys(), ...votes.flatMap((totals) => [...totals.keys()])])].map((number) => {
        const { code, label } = data.number(number);
        return { number, code, label, previous: before.of(number), voted: votes[0].of(number), actual: actual.of(number), next: votes[1].of(number), future: votes[2].of(number), ...(drafts && { forecast: Math.max(votes[0].of(number), roundAmount(actual.of(number) + waiting.of(number))) }) };
      }).filter((line) => fields.some((field) => line[field] !== 0)).sort((a, b) => a.code.localeCompare(b.code));
      return { lines, total: Object.fromEntries(fields.map((field) => [field, sum(lines.map((line) => line[field]))])) };
    };
    const part = (works) => {
      const [expenses, income] = [build('expense', works), build('income', works)];
      return { expenses, income, balance: Object.fromEntries(fields.filter((field) => ['previous', 'actual', 'forecast'].includes(field)).map((field) => [field, roundAmount(income.total[field] - expenses.total[field])])) };
    };
    return { current: part(false), works: part(true) };
  }

  /** What the owners were asked during the year: for the current operations by estate, and for the works fund. */
  getCalled(data, exercise) {
    const [charges, worksfund] = [new Totals(), []];
    for (const { splits } of this.getExerciseEntries(data, exercise).filter(({ type }) => !TRANSFERS.includes(type))) {
      const credits = (code) => sum(splits.filter(({ accountnumber }) => data.number(accountnumber).code === code).map(({ credit = 0 }) => credit));
      worksfund.push(credits('105'));
      const [current, all] = [credits('701'), sum(splits.map(({ credit = 0 }) => credit))];
      if (current > 0) {
        splits.forEach(({ accountnumber, debit = 0 }) => {
          const { estate } = data.number(accountnumber);
          if (estate) {
            charges.add(estate, debit * current / all);
          }
        });
      }
    }
    return { charges: Object.fromEntries(charges), worksfund: sum(worksfund) };
  }

  /** The estates concerned by an expense: a key, or a way to divide it. */
  getGroup({ expense }) {
    const { type = 'fraction', key, estates = [] } = expense?.division || {};
    if (type === 'key') {
      return String(key);
    }
    const selected = estates.filter(Boolean).map(String).sort();
    return type === 'fraction' && selected.length === 0 ? GENERAL : type + (selected.length > 0 ? ':' + selected.join(',') : '');
  }

  /** Annex 3: the current operations by share key. */
  getKeySplit(data, exercise, previous, year, voted, keys) {
    const groups = new Map();
    const add = (group, number, field, amount) => {
      const lines = groups.get(group) || groups.set(group, new Map()).get(group);
      const line = lines.get(String(number)) || { previous: 0, voted: 0, actual: 0, next: 0, future: 0 };
      lines.set(String(number), { ...line, [field]: roundAmount(line[field] + amount) });
    };
    const provisions = { previous: 0, actual: 0 };
    [['previous', previous], ['actual', exercise]].forEach(([field, item]) => {
      this.getMovements(data, item).filter((movement) => !this.isWorks(data, movement)).forEach((movement) => {
        if (data.number(movement.number).code === '701') {
          provisions[field] = roundAmount(provisions[field] + movement.amount);
        } else {
          add(this.getGroup(movement), movement.number, field, movement.amount);
        }
      });
    });
    ['voted', 'next', 'future'].forEach((field, count) => (voted.get(year + count) || []).forEach(({ number, key, amount }) => add(key ? String(key) : GENERAL, number, field, amount)));
    const fields = ['previous', 'voted', 'actual', 'next', 'future'];
    const list = [...groups].map(([group, values]) => {
      const lines = [...values].map(([number, amounts]) => {
        const { code, label, nclass } = data.number(number);
        return { number, code, label, nclass, ...amounts };
      }).sort((a, b) => a.code.localeCompare(b.code));
      return {
        ...this.describeGroup(data, group), label: keys.find(({ _id }) => isSame(_id, group))?.label, lines,
        net: Object.fromEntries(fields.map((field) => [field, sum(lines.map((line) => (line.nclass === 'income' ? -1 : 1) * line[field]))]))
      };
    }).sort((a, b) => (b.group === GENERAL) - (a.group === GENERAL) || String(a.label || a.group).localeCompare(String(b.label || b.group)));
    const net = Object.fromEntries(fields.map((field) => [field, sum(list.map((item) => item.net[field]))]));
    return { groups: list, net, provisions, balance: { previous: roundAmount(provisions.previous - net.previous), actual: roundAmount(provisions.actual - net.actual) } };
  }

  describeGroup(data, group) {
    const [type, selected] = group.split(':');
    return {
      group, type: ['general', 'fraction', 'equal', 'resident'].includes(type) ? type : 'key',
      nums: selected?.split(',').map(estateid => data.estates.find(({ _id }) => isSame(_id, estateid))?.num)
    };
  }

  /** Annex 4 with the movements of the year, or annex 5 with everything about the works which are not finished at its end. */
  getWorks(data, exercise, isYear) {
    const known = new Set(data.exercises.filter(({ fromdate }) => (isYear ? isSame(fromdate.getTime(), exercise.fromdate.getTime()) : fromdate <= exercise.fromdate)).map(({ _id }) => _id.toString()));
    const isKnown = (item) => known.has(item.exercise.toString());
    const entries = data.entries.filter((entry) => isKnown(entry) && !TRANSFERS.includes(entry.type));
    const calls = this.getAllCalls(data).filter(isKnown);
    const fields = ['voted', 'paid', 'done', 'called', 'expected'];
    const build = (budget, other = []) => {
      const snapshot = exerciseid => budget?.history?.find(item => isSame(item.exercise, exerciseid));
      const saved = exercise.state === 'closed' && snapshot(exercise._id);
      const vote = saved || budget;
      const groups = new Map();
      const record = (field, amount, date, source, account) => {
        if (!amount) return;
        const group = this.getGroup({ expense: source });
        const day = date ? toDay(date).toISOString().slice(0, 10) : null;
        const key = [field, group, day, account?.code, account?.label].join('|');
        const row = groups.get(key) || { field, date: day, code: account?.code, label: account?.label, ...this.describeGroup(data, group), amount: 0 };
        row.amount = roundAmount(row.amount + amount);
        groups.set(key, row);
      };
      if (budget) {
        record('voted', vote.amount, vote.votedate, vote.division ? vote : budget);
        for (const call of calls.filter(item => isSame(item.budget, budget._id))) {
          const previous = snapshot(call.exercise);
          record('called', call.amount, call.date, previous?.division ? previous : budget, data.find('702'));
        }
        const financing = data.fundings.filter(item => isSame(item.budget, budget._id));
        for (const item of financing.filter(item => toDay(item.date) <= toDay(exercise.todate))) {
          record('expected', item.amount - getReceived(item, exercise.todate), item.date, item, { label: item.label });
        }
        for (const entry of entries) {
          const expense = data.expenses.get(String(entry.expense));
          const funding = entry.funding && financing.find(item => isSame(entry.funding, item._id));
          if (!funding && !isSame(expense?.budget, budget._id)) continue;
          for (const { accountnumber, debit = 0, credit = 0 } of entry.splits) {
            const account = data.number(accountnumber);
            if (funding) {
              if (FUNDING_CODES.includes(account.code)) record('called', credit - debit, entry.date || exercise.todate, funding, account);
            } else if (account.nclass === 'expense') {
              record('done', debit - credit, entry.date, expense, account);
            } else if (account.nclass === 'financial') {
              record('paid', credit - debit, entry.date, expense, account);
            }
          }
        }
      }
      for (const item of other) {
        const source = item.expense || data.fundings.find(funding => isSame(funding._id, item.funding));
        record(item.nclass === 'expense' ? 'done' : 'called', item.amount, item.date, source, data.number(item.number));
      }
      const details = [...groups.values()].filter(row => row.amount).sort((a, b) =>
        fields.indexOf(a.field) - fields.indexOf(b.field) || String(a.date).localeCompare(String(b.date)));
      return {
        budget: budget?._id, label: saved?.label ?? budget?.label, finished: budget?.finished,
        date: vote?.lastupdate, votedate: vote?.votedate ?? null,
        details, ...Object.fromEntries(fields.map(field => [field, sum(details.filter(row => row.field === field).map(row => row.amount))]))
      };
    };
    const works = data.budgets.filter(({ type }) => type === 'exceptional').map(budget => build(budget));
    const lines = isYear
      ? works.filter(({ done, called }) => done !== 0 || called !== 0)
      : works.filter(({ finished, done, called, paid, expected, votedate }) => !(finished && toDay(finished) <= toDay(exercise.todate)) &&
        (done || called || paid || expected || (votedate && toDay(votedate) <= toDay(exercise.todate))));
    if (isYear) {
      // Exceptional expenses which are in no works, and what pays for them such as the calls for a loan
      const movements = this.getMovements(data, exercise).filter((item) => this.isWorks(data, item));
      const paidby = movements.filter((item) => item.nclass === 'income' && data.number(item.number).code !== '702' && !(item.funding && FUNDING_CODES.includes(data.number(item.number).code)));
      const others = movements.filter((item) => item.nclass === 'expense' && !data.budgets.some(({ _id, type }) => type === 'exceptional' && isSame(_id, item.expense?.budget)));
      if (others.length || paidby.length) lines.push(build(undefined, [...others, ...paidby]));
    }
    const result = lines.map((line) => ({ ...line, balance: roundAmount(line.called - line.done) }));
    return { lines: result, total: Object.fromEntries(['voted', 'paid', 'done', 'called', 'balance', 'expected'].map((field) => [field, sum(result.map((line) => line[field]))])) };
  }

  /** All the confirmed calls, even once given back. */
  getAllCalls(data) {
    return this.getCalls({ ...data, fundraisings: data.fundraisings.map((item) => ({
      ...item, splits: item.splits.map((split) => ({ ...split, entries: split.entries.map((entry) => ({ ...entry, accountingentries: entry.accountingentries.slice(0, 1) })) }))
    })) });
  }

  /** The year of a day after the given one. */
  async getExerciseAfter(condoid, exercise, date) {
    const accounting = this.container.get('accounting');
    const condo = await this.container.get('condominium').getById(condoid);
    let current = exercise;
    while (toDay(date) > toDay(current.todate)) {
      const exercises = (await accounting.getAllExercises(condo._id, ['draft', 'opened', 'closed'])).sort((a, b) => a.fromdate - b.fromdate);
      current = await this.getNextExercise({ condo, exercises }, current);
    }
    return current;
  }

  /** The year of today, after the ones which still wait to be closed: their balances are not in it yet. */
  async getOpenYears(condoid) {
    const working = await this.getWorkingExercise(condoid);
    return working ? (await this.container.get('accounting').getAllExercises(condoid, ['draft', 'opened'])).filter(({ fromdate }) => fromdate <= working.fromdate).sort((a, b) => a.fromdate - b.fromdate) : [];
  }

  /** The accounting year of today, even when the previous one still waits for the assembly. */
  async getWorkingExercise(condoid) {
    const accounting = this.container.get('accounting');
    const exercises = await accounting.getAllExercises(condoid, ['draft', 'opened']);
    const found = exercises.find((exercise) => accounting.isInExercise(new Date(), exercise));
    const opened = exercises.find(({ state }) => state === 'opened');
    if (found || !opened) {
      return found;
    }
    return change(condoid, async () => {
      const condo = await this.container.get('condominium').getById(condoid);
      const next = await this.getNextExercise({ condo, exercises: await accounting.getAllExercises(condo._id, ['draft', 'opened', 'closed']) }, opened);
      return accounting.isInExercise(new Date(), next) ? next : undefined;
    });
  }
}
