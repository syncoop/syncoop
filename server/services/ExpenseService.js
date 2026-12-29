import db, { id } from '../db/connection.js';
import * as expenses from '../db/expenses.js';
import * as categories from '../db/expensecategories.js';
import { getClass, getDefaultCategories, getRegions } from './condochart.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change } from './lock.js';
import { getToday, toDay } from './scirules.js';

const reviews = db.get('expenseReviews');
reviews.createIndex({ condo: 1, submitted: -1 });

export const DEFAULT_REGION = 'en';

// Dates are compared by day, a payment is not always recorded at the same time as its invoice
const getDay = (date) => new Date(date).toISOString().slice(0, 10);

// The date of an entry can be modified, unlike its period
const getPeriod = (entry) => entry.period || entry.date;

/** Date of the nth occurrence of an expense, in UTC as the dates are stored without time. */
export function getOccurrence(expense, n) {
  const date = new Date(expense.fromdate);
  const count = n * Math.max(1, Math.floor(Number(expense.frequency.factor)) || 1);
  if (expense.frequency.type === 'daily' || expense.frequency.type === 'weekly') {
    date.setUTCDate(date.getUTCDate() + count * (expense.frequency.type === 'weekly' ? 7 : 1));
  } else {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + count * (expense.frequency.type === 'yearly' ? 12 : 1));
    // Use the last day of the shorter months
    const lastday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, lastday));
  }
  return date;
}

/** First occurrence from the given day, undefined when the expense is over. */
export function getNextDate(expense, from = new Date()) {
  const day = new Date(from);
  day.setUTCHours(0, 0, 0, 0);
  const once = !expense.frequency || !expense.frequency.type || expense.frequency.type === 'once';
  let date = new Date(expense.fromdate);
  for (let n = 1; date < day; ++n) {
    if (once) {
      return undefined;
    }
    date = getOccurrence(expense, n);
  }
  return (!once && expense.todate && date > new Date(expense.todate)) ? undefined : date;
}

/** The key stays on the form when another type is chosen. */
export function sanitizeDivision(division) {
  if (division?.estates) {
    division.estates = division.estates.filter(Boolean).map(estate => id(estate.toString()));
  }
  if (division?.type === 'key' && division.key) {
    division.key = id(division.key.toString());
  } else if (division) {
    delete division.key;
  }
}

export default class ExpenseService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** The expenses with their next date, or only the ones with a date from the given day. */
  async getAllExpenses(condoid, fromdate = undefined) {
    const from = fromdate ? new Date(fromdate) : new Date();
    const all = (await expenses.getAll(id(condoid.toString()))).map((expense) => ({ ...expense, nextdate: getNextDate(expense, from) }));
    return fromdate ? all.filter((expense) => expense.nextdate !== undefined) : all;
  }

  sanitizeExpense(condoid, expense) {
    delete expense._id;
    expense.condo = id(condoid.toString());
    // A cleared field is sent as an empty value
    ['todate', 'budget', 'note', 'document', 'invoice'].forEach((field) => {
      if (expense[field] === null || expense[field] === undefined || expense[field] === '') {
        delete expense[field];
      }
    });
    ['category', 'budget', 'document'].forEach((field) => {
      if (expense[field]) {
        expense[field] = id(expense[field].toString());
      }
    });
    ['fromdate', 'todate'].forEach((field) => {
      if (expense[field]) {
        expense[field] = new Date(expense[field]);
      }
    });
    if (expense.invoice) {
      const invoice = Object.fromEntries(Object.entries(expense.invoice).filter(([, value]) => value !== null && value !== ''));
      expense.invoice = { ...invoice, ...(invoice.date && { date: new Date(invoice.date) }) };
    }
    if (expense.amount !== undefined) {
      expense.amount = Math.round(parseFloat(expense.amount) * 100) / 100;
    }
    if (expense.frequency && expense.frequency.factor !== undefined) {
      expense.frequency.factor = Number(expense.frequency.factor);
    }
    sanitizeDivision(expense.division);
  }

  async listReviews(condo) {
    const rows = await reviews.find({ condo: condo._id }, { sort: { submitted: -1 } });
    if (!rows.length) return [];
    const managers = await this.container.get('hoa').getManagers(condo.hoa);
    const name = key => {
      const person = managers.find(m => String(m._id) === String(key))?.contact;
      return person && [person.firstname, person.lastname].join(' ');
    };
    return rows.map(row => ({ ...row, authorName: name(row.author), reviewerName: name(row.reviewer) }));
  }

  submitReview(condo, values, user) {
    return change(condo._id, async () => {
      const expense = structuredClone(values);
      this.sanitizeExpense(condo._id, expense);
      expenses.validate(expense);
      if (expense.frequency.type !== 'once' || !(expense.amount > 0)) throw new InvalidRequestError('Expected a one-time expense.');
      await this.container.get('invoice').checkDocument(condo._id, expense.document);
      await this.checkYear(expense);
      if (expense.document && await reviews.findOne({ condo: condo._id, 'expense.document': expense.document, state: 'pending' })) {
        throw new InvalidRequestError('Already submitted.');
      }
      return reviews.insert({ condo: condo._id, expense, author: user._id, submitted: new Date(), state: 'pending' });
    });
  }

  decideReview(condo, key, { state, reason }, user) {
    if (!['approved', 'refused'].includes(state) || (state === 'refused' && (typeof reason !== 'string' || !reason.trim() || reason.length > 500))) {
      throw new InvalidRequestError('Invalid decision.');
    }
    return change(condo._id, async () => {
      const query = { condo: condo._id, _id: id(key), state: 'pending' };
      const row = await reviews.findOne(query);
      if (!row) return null;
      const decision = { state, decided: new Date(), reviewer: user._id };
      if (state === 'approved') {
        const { document } = row.expense;
        if (document && await db.get('expenses').findOne({ condo: condo._id, document, removed: { $exists: false } })) {
          throw new InvalidRequestError('Already recorded.');
        }
        // Revalidate the snapshot through the usual creation path in the same transaction.
        const created = await this.createExpense(condo._id, JSON.parse(JSON.stringify(row.expense)));
        decision.record = created._id;
      } else {
        decision.reason = reason.trim();
      }
      await reviews.update(query, { $set: decision });
      return decision;
    });
  }

  createExpense(condoid, values) {
    return change(condoid, async () => {
      const expense = structuredClone(values);
      this.sanitizeExpense(condoid, expense);
      expenses.validate(expense);
      await this.container.get('invoice').checkDocument(expense.condo, expense.document);
      // The year of today can be missing, when the previous one still waits to be closed
      await this.container.get('closing').getWorkingExercise(condoid);
      await this.checkYear(expense);
      const entries = await this.buildExpenseEntries(expense);

      this.logger.info('Creating new expense for condominium #' + condoid);
      const created = await expenses.create(expense);
      await this.container.get('accounting').createExpenseEntries(condoid, created._id, entries);
      return created;
    });
  }

  /** An expense which cannot be in the books anymore would be paid by nobody. A later one waits for its year. */
  async checkYear({ condo, fromdate, frequency }) {
    if (frequency?.type && frequency.type !== 'once') {
      return;
    }
    const accounting = this.container.get('accounting');
    const exercises = (await accounting.getAllExercises(condo)).filter(({ state }) => state !== 'canceled');
    const open = exercises.filter(({ state }) => state !== 'closed');
    const isIn = (exercise) => accounting.isInExercise(fromdate, exercise);
    if (!open.some(isIn) && (exercises.some(isIn) || open.length > 0 && open.every((exercise) => toDay(fromdate) < toDay(exercise.fromdate)))) {
      throw new RuleError('entry_date', 'There is no open accounting year for this date.');
    }
  }

  /** The expenses which continue in a new accounting year. */
  async extend(condoid, exercise) {
    const accounting = this.container.get('accounting');
    for (const expense of await expenses.getAll(id(condoid.toString()))) {
      const known = new Set((await accounting.getExpenseEntries(condoid, expense._id)).map((entry) => getDay(getPeriod(entry))));
      try {
        const entries = await this.buildExpenseEntries(expense, (date) => accounting.isInExercise(date, exercise) && !known.has(getDay(date)));
        if (entries.length > 0) {
          await accounting.createExpenseEntries(condoid, expense._id, entries);
        }
      } catch (error) {
        // Its works are finished, or its share key does not exist anymore: the other ones continue
        if (!(error instanceof RuleError)) {
          throw error;
        }
        this.logger.warn('Expense #' + expense._id + ' does not continue in exercise #' + exercise._id + ': ' + error.message);
      }
    }
  }

  getExpense(condoid, expenseid) {
    return expenses.getById(id(condoid.toString()), id(expenseid));
  }

  /**
   * The entries are kept until the last paid period, and created again after it.
   */
  updateExpense(condoid, expenseid, values) {
    return change(condoid, () => this.replaceExpense(condoid, expenseid, structuredClone(values)));
  }

  async replaceExpense(condoid, expenseid, expense) {
    const accounting = this.container.get('accounting');
    this.sanitizeExpense(condoid, expense);
    expenses.validate(expense);
    await this.container.get('invoice').checkDocument(expense.condo, expense.document);
    // Prepare everything first, so nothing is changed in case of failure
    const previous = await this.getExpense(condoid, expenseid);
    if (!previous) {
      return { matched: 0, modified: 0 };
    }
    const existing = await accounting.getExpenseEntries(condoid, expenseid);
    const closeddays = await this.getClosedDays(condoid, existing);
    if (String(previous.budget) !== String(expense.budget)) {
      const budget = previous.budget && await this.container.get('budget').getBudget(expense.condo, previous.budget);
      // The closed accounts were made with it
      if (closeddays.size > 0 || budget?.finished) {
        throw new RuleError('expense_budget', 'The budget of this expense cannot change: its accounts are closed.');
      }
    }
    const lastpaidday = [...this.getPaidDays(existing)].sort().at(-1);
    const isReplaceable = (date) => (lastpaidday === undefined || getDay(date) > lastpaidday) && !closeddays.has(getDay(date));
    const entries = await this.buildExpenseEntries(expense, isReplaceable);
    const replaced = (await this.getRemovableEntries(condoid, existing)).filter(entry => isReplaceable(getPeriod(entry)));

    this.logger.info('Updating expense #' + expenseid);
    const res = await expenses.update(expense.condo, id(expenseid.toString()), expense);
    if (res.matched > 0) {
      await accounting.removeEntries(condoid, replaced.map(entry => entry._id));
      await accounting.createExpenseEntries(condoid, expenseid, entries);
    }
    return res;
  }

  /** Exclude the canceled entries, kept as history, and the ones of a closed exercise. */
  async getRemovableEntries(condoid, entries) {
    const exercises = await this.container.get('accounting').getAllExercises(condoid, ['draft', 'opened']);
    return entries.filter(entry =>
      entry.state !== 'canceled' && !entry.reversal && !entry.reversedby && exercises.some(exercise => exercise._id.equals(entry.exercise))
    );
  }

  /** The periods with an invoice in a closed year: what is still to pay continues in the next one. */
  async getClosedDays(condoid, entries) {
    const open = new Set((await this.container.get('accounting').getAllExercises(condoid, ['draft', 'opened'])).map(({ _id }) => _id.toString()));
    return new Set(entries.filter(({ state, exercise }) => state === 'confirmed' && !open.has(exercise.toString())).map((entry) => getDay(getPeriod(entry))));
  }

  getPaidDays(entries) {
    const getPeriodDay = (entry) => getDay(getPeriod(entry));
    const invoiced = new Set(entries.filter(entry => entry.type === 'invoice').map(getPeriodDay));
    const today = getDay(getToday());
    return new Set(entries
      .filter(entry => entry.type === 'payment' && entry.state === 'confirmed' && !entry.reversal && !entry.reversedby)
      .map(getPeriodDay)
      // Without invoice, the payment is directly created as confirmed: it isn't paid yet if it's in the future
      .filter(period => invoiced.has(period) || period <= today));
  }

  /**
   * Build the accounting entries of an expense on the draft and opened exercises: an invoice and its payment (or only the payment
   * when the expense is directly paid), then the part of each estate.
   */
  async buildExpenseEntries(expense, filter = () => true) {
    const budget = expense.budget && await this.container.get('budget').getBudget(expense.condo, expense.budget);
    if (expense.budget && !budget) {
      throw new InvalidRequestError('Unknown budget.');
    }
    if (budget?.finished) {
      throw new RuleError('works_finished', 'These works are finished.');
    }
    const accounting = this.container.get('accounting');
    const condominium = this.container.get('condominium');
    const condoid = expense.condo;

    const exercises = await accounting.getAllExercises(condoid, ['draft', 'opened']);
    const lastdate = new Date(Math.min(
      Math.max(...exercises.map(exercise => exercise.todate.getTime())),
      expense.todate ? expense.todate.getTime() : Infinity
    ));
    const periods = [];
    if (expense.frequency.type === 'once') {
      periods.push(expense.fromdate);
    } else {
      for (let n = 0, date = getOccurrence(expense, 0); date <= lastdate; date = getOccurrence(expense, ++n)) {
        periods.push(date);
      }
    }
    const dues = periods.filter(filter).map(date => ({
      date,
      exercise: exercises.find(exercise => date >= exercise.fromdate && date <= exercise.todate)
    })).filter(due => due.exercise !== undefined);
    if (dues.length === 0) {
      return [];
    }

    const condo = await condominium.getById(condoid);
    const category = await this.getCategory(expense.category);
    const debitnumber = await accounting.getAccountingNumberOrCondoChild(category.accountnumber.debit, condoid);
    const creditnumber = await accounting.getAccountingNumberOrCondoChild(category.accountnumber.credit, condoid);
    const isDirectPayment = (creditnumber.nclass === 'financial');
    const models = [{
      type: isDirectPayment ? 'payment' : 'invoice',
      state: 'confirmed',
      debit: debitnumber,
      credit: creditnumber,
      amount: expense.amount
    }];
    if (!isDirectPayment) {
      models.push({
        type: 'payment',
        state: 'draft',
        debit: creditnumber,
        credit: await accounting.findAccountingNumberCondoChild(condo.region, 'financial', '512', condoid),
        amount: expense.amount
      });
    }

    const { division, estates } = await accounting.resolveDivision(condoid, expense.division, await condominium.getAllEstates(condoid));
    estates.sort((a, b) => a.num - b.num);
    const parts = accounting.divideBetweenEstates(expense.amount, division, estates);
    for (const [index, estate] of estates.entries()) {
      models.push({
        type: 'detail',
        state: 'confirmed',
        debit: await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condoid, estate._id),
        credit: debitnumber,
        amount: parts[index]
      });
    }

    // What is not due yet is only expected: it is confirmed on its day
    const today = getDay(getToday());
    return dues.flatMap(({ date, exercise }) => models.map(({ type, state, debit, credit, amount }) => ({
      exercise: exercise._id,
      label: expense.label,
      date,
      period: date,
      type,
      ...(state === 'confirmed' && getDay(date) > today ? { state: 'draft', auto: true } : { state }),
      splits: [
        { accountnumber: debit._id, debit: amount },
        { accountnumber: credit._id, credit: amount }
      ]
    })));
  }

  /**
   * The periods already paid stay in the accounts, the other ones are removed with the expense.
   */
  removeExpense(condoid, expenseid) {
    return change(condoid, () => this.removeUnpaid(condoid, expenseid));
  }

  async removeUnpaid(condoid, expenseid) {
    const accounting = this.container.get('accounting');
    const existing = await accounting.getExpenseEntries(condoid, expenseid);
    const paiddays = this.getPaidDays(existing);
    const closeddays = await this.getClosedDays(condoid, existing);
    const isKept = (entry) => [paiddays, closeddays].some((days) => days.has(getDay(getPeriod(entry))));
    const unpaid = (await this.getRemovableEntries(condoid, existing)).filter((entry) => !isKept(entry));

    this.logger.info('Removing expense #' + expenseid);
    await accounting.removeEntries(condoid, unpaid.map(entry => entry._id));
    const ids = [id(condoid.toString()), id(expenseid.toString())];
    if (existing.some((entry) => entry.state !== 'canceled' && isKept(entry))) {
      const { matched } = await expenses.setRemoved(...ids);
      return { deleted: matched };
    }
    return expenses.removeById(...ids);
  }

  getAllCategories(region = undefined) {
    return categories.getAll((region === undefined) ? DEFAULT_REGION : region);
  }

  createCategory(category) {
    if (category.region === undefined) {
      category.region = DEFAULT_REGION;
    }
    if (category.recommended === undefined) {
      category.recommended = false;
    }
    this.logger.info('Creating expense category', category);
    return categories.create(category);
  }

  /** Only the missing ones, in one region or in all of them. Their accounts are added too when they are missing. */
  async createDefaultCategories(region = undefined) {
    const accounting = this.container.get('accounting');
    this.logger.info('Creating default expense categories');
    await accounting.createDefaultAccountingNumbers(region);
    const created = [];
    for (const target of getRegions(region)) {
      const known = new Set((await categories.getAll(target)).map(({ code }) => code));
      const find = async (code) => (await accounting.findAccountingNumber(target, getClass(code), code))._id;
      for (const { debit, credit, ...category } of getDefaultCategories(target).filter(({ code }) => !known.has(code))) {
        created.push(await this.createCategory({ ...category, recommended: false, accountnumber: { debit: await find(debit), credit: await find(credit) } }));
      }
    }
    return created;
  }

  getCategory(categoryid) {
    return categories.getById(id(categoryid));
  }

  updateCategory(categoryid, category) {
    delete category._id;
    this.logger.info('Updating expense category #' + categoryid, category);
    return categories.update(id(categoryid), category);
  }

  removeCategory(categoryid) {
    this.logger.info('Updating expense category #' + categoryid);
    return categories.removeById(id(categoryid));
  }
}
