import { id } from '../db/connection.js';
import * as accountingentries from '../db/accountingentries.js';
import { fundings } from '../db/fundings.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { sanitizeDivision } from './ExpenseService.js';
import { change } from './lock.js';
import { getLoanSchedule, getToday, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);

export const getReceived = ({ receipts }, date = undefined) => roundAmount(receipts.filter((item) => !date || toDay(item.date) <= toDay(date)).reduce((sum, item) => sum + item.amount, 0));

export const getSchedule = ({ amount, rate, count, firstdate, insurance, every }) => (amount > 0 ? getLoanSchedule({ amount, rate, months: count, firstdate, insurance, every }) : []);

/** The payments still expected after a date, capital and interests: this is what the annex 1 shows. */
export function getRemaining(loan, date) {
  const isStarted = loan.budget ? getReceived(loan, date) > 0 : toDay(loan.date) <= toDay(date);
  return isStarted ? roundAmount(getSchedule(loan).filter((item) => toDay(item.date) > toDay(date)).reduce((sum, { total }) => sum + total, 0)) : 0;
}

/**
 * Loans and subsidies of the works, with the entries of the order of March 14th, 2005 (article 10): only the money of a loan is recorded, and
 * a subsidy becomes an income as the works progress, see ClosingService.
 */
export default class FundingService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async getAll(condoid) {
    const today = new Date();
    return (await fundings.getAll(id(condoid.toString()), {}, { date: 1 })).map((funding) => {
      const received = getReceived(funding);
      const details = funding.type === 'loan' ? { remaining: getRemaining(funding, today), next: getSchedule(funding)[funding.done] } : {};
      return { ...funding, received, expected: funding.type === 'loan' && !funding.budget ? 0 : roundAmount(funding.amount - received), ...details };
    });
  }

  async getById(condoid, fundingid) {
    const funding = await fundings.getById(id(condoid.toString()), id(fundingid.toString()));
    if (!funding) {
      throw new InvalidRequestError('Unknown loan or subsidy.');
    }
    return funding;
  }

  /** The year of an entry which already happened. */
  async findExercise(condoid, date) {
    const accounting = this.container.get('accounting');
    const day = toDay(date);
    if (!(day <= getToday())) {
      throw new RuleError('date_future', 'The date cannot be in the future.');
    }
    const exercise = (await accounting.getAllExercises(condoid, ['draft', 'opened'])).find((item) => accounting.isInExercise(day, item));
    if (!exercise) {
      throw new RuleError('entry_date', 'There is no open accounting year for this date.');
    }
    return exercise;
  }

  /** Accounts used by the entries, by code. */
  async getNumbers(condo) {
    const accounting = this.container.get('accounting');
    const find = async (nclass, code) => {
      const number = await accounting.findAccountingNumber(condo.region, nclass, code);
      if (!number) {
        throw new RuleError('chart_missing', 'The account ' + code + ' is missing in the chart of accounts.');
      }
      return number._id;
    };
    return {
      bank: (await accounting.findAccountingNumberCondoChild(condo.region, 'financial', '512', condo._id))._id,
      waiting: await find('advance', '131'), state: await find('thirdparty', '441'), local: await find('thirdparty', '443'),
      fund: await find('advance', '105'), use: await find('income', '705'), subsidy: await find('income', '711'), loan: await find('income', '712'), repayment: await find('income', '704'), payment: await find('expense', '661')
    };
  }

  /** From signed amounts, positive for a credit. */
  async write(condo, funding, date, label, amounts) {
    const splits = amounts.filter(([, amount]) => roundAmount(amount) !== 0)
      .map(([accountnumber, amount]) => ({ accountnumber, ...(amount > 0 ? { credit: roundAmount(amount) } : { debit: roundAmount(-amount) }) }));
    if (splits.length === 0) {
      return undefined;
    }
    const exercise = await this.findExercise(condo._id, date);
    return this.container.get('accounting').createEntry(condo._id, exercise._id, { label: label + ' - ' + funding.label, date: toDay(date), type: 'funding', linked: true, funding: funding._id, splits });
  }

  /** Part of each owner, on their accounts: [[number, amount]]. */
  async divide(condo, { division }, amount) {
    const accounting = this.container.get('accounting');
    const resolved = await accounting.resolveDivision(condo._id, division, await this.container.get('condominium').getAllEstates(condo._id));
    resolved.estates.sort((a, b) => a.num - b.num);
    const parts = accounting.divideBetweenEstates(amount, resolved.division, resolved.estates);
    return Promise.all(resolved.estates.map(async ({ _id }, index) => [(await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condo._id, _id))._id, parts[index]]));
  }

  async create(condo, { type, label, amount, date, budget, division, source, rate, count, every, firstdate, insurance }) {
    const isLoan = type === 'loan';
    const isFund = type === 'worksfund';
    const share = { ...(division || { type: 'fraction' }) };
    sanitizeDivision(share);
    const values = fundings.validate({
      condo: condo._id, type, label, date, budget, division: share, receipts: isFund ? [{ date, amount: roundAmount(Number(amount)) }] : [], amount: roundAmount(Number(amount)),
      ...(isFund ? {} : isLoan ? { rate: rate || 0, count, every: every || 1, firstdate, insurance, done: 0 } : { source: source || 'state' })
    });
    if (!(values.amount > 0) || (isLoan && !(values.count && values.firstdate))) {
      throw new InvalidRequestError('The amount, and the payments of a loan, are required.');
    }
    return change(condo._id, async () => {
      const works = values.budget && await this.container.get('budget').getBudget(condo._id, values.budget);
      if ((values.budget || !isLoan) && (works?.type !== 'exceptional' || works.finished)) {
        throw new RuleError('funding_works', 'A budget of works which are not finished is required.');
      }
      const resolved = await this.container.get('accounting').resolveDivision(condo._id, values.division, await this.container.get('condominium').getAllEstates(condo._id));
      this.container.get('accounting').checkEstateShares(resolved.division, resolved.estates);
      if (isLoan) {
        // The payments of the previous years are not managed here
        const exercises = await this.container.get('accounting').getAllExercises(condo._id, ['draft', 'opened']);
        const start = Math.min(...exercises.map(({ fromdate }) => toDay(fromdate).getTime()));
        values.done = getSchedule(values).filter((item) => item.date.getTime() < start).length;
      }
      if (isFund) {
        values.fundParts = this.container.get('closing').divideFunding({ resolved }, values.amount);
      }
      this.logger.info('Creating a ' + type + ' for condominium #' + condo._id);
      const funding = await fundings.create({ ...values });
      if (isLoan) {
        await this.recordPayments(condo, funding);
      } else if (isFund) {
        if (funding.amount > await this.getWorksFund(condo._id)) {
          throw new RuleError('fund_amount', 'The amount is more than the works fund.');
        }
        const numbers = await this.getNumbers(condo);
        await this.write(condo, funding, funding.date, 'Affectation du fonds de travaux', [[numbers.fund, -funding.amount], [numbers.use, funding.amount]]);
      } else {
        const numbers = await this.getNumbers(condo);
        await this.write(condo, funding, funding.date, 'Subvention accordée', [[numbers[funding.source], -funding.amount], [numbers.waiting, funding.amount]]);
      }
      return fundings.getById(condo._id, funding._id);
    });
  }

  /** What the owners paid, or were called for, and which is not used yet. */
  async getWorksFund(condoid) {
    const accounting = this.container.get('accounting');
    const condo = await this.container.get('condominium').getById(condoid);
    const number = await accounting.findAccountingNumber(condo.region, 'advance', '105');
    let total = 0;
    for (const exercise of number ? await this.container.get('closing').getOpenYears(condo._id) : []) {
      total = roundAmount(total + (await accounting.getAccountByAccountingNumber(condo._id, exercise._id, number._id)).balance.current);
    }
    return total;
  }

  /**
   * Money of a loan or of a subsidy, which can come in several times. The bank is only repaid after the first one: when it is late,
   * the first payment has a new date.
   */
  receive(condo, fundingid, { date, amount, firstdate }) {
    return change(condo._id, async () => {
      const funding = await this.getById(condo._id, fundingid);
      const value = roundAmount(Number(amount));
      const day = toDay(date);
      if (!(value > 0) || (funding.type === 'loan' && !funding.budget) || value > roundAmount(funding.amount - getReceived(funding))) {
        throw new RuleError('funding_amount', 'The amount is more than what is expected.');
      }
      if (funding.type === 'loan' && (await this.container.get('budget').getBudget(condo._id, funding.budget))?.finished) {
        throw new RuleError('works_finished', 'These works are finished.');
      }
      if (funding.type === 'loan' && funding.done === 0 && getReceived(funding) === 0) {
        const first = toDay(firstdate || funding.firstdate);
        if (!(first >= day)) {
          throw new RuleError('loan_firstdate', 'The first payment is before the money of the loan.');
        }
        funding.firstdate = first;
        await fundings.set(condo._id, funding._id, { firstdate: first });
      }
      const numbers = await this.getNumbers(condo);
      await this.write(condo, funding, day, funding.type === 'loan' ? 'Emprunt travaux' : 'Subvention reçue', [[numbers.bank, -value], [funding.type === 'loan' ? numbers.loan : numbers[funding.source], value]]);
      const receipts = [...funding.receipts, { date: day, amount: value }];
      await fundings.set(condo._id, funding._id, { receipts });
      await this.recordPayments(condo, { ...funding, receipts });
      return { matched: 1 };
    });
  }

  /** Nothing more will be received: the works, or the owners once they are finished, pay the difference. */
  settle(condo, fundingid) {
    return change(condo._id, async () => {
      const funding = await this.getById(condo._id, fundingid);
      const received = getReceived(funding);
      const missing = roundAmount(funding.amount - received);
      if (missing <= 0 || received <= 0 || (funding.type === 'loan' && (!funding.budget || funding.done > 0))) {
        throw new RuleError('funding_settled', 'Nothing more is expected, or nothing was received, or the loan is already being repaid.');
      }
      if (funding.type === 'subsidy') {
        const numbers = await this.getNumbers(condo);
        const { finished } = await this.container.get('budget').getBudget(condo._id, funding.budget);
        let sources;
        if (finished) {
          sources = (await this.divide(condo, funding, missing)).map(([number, amount]) => [number, -amount]);
        } else {
          // What was already an income, because of the progress of the works, can be more than what is finally received
          const entries = await accountingentries.getAllByFunding(condo._id, funding._id);
          const known = entries.flatMap(({ splits }) => splits).filter(({ accountnumber }) => isSame(accountnumber, numbers.subsidy)).reduce((sum, { credit = 0, debit = 0 }) => sum + credit - debit, 0);
          const excess = Math.max(0, roundAmount(known - received));
          sources = [[numbers.subsidy, -excess], [numbers.waiting, excess - missing]];
        }
        await this.write(condo, funding, new Date(), 'Subvention réduite', [...sources, [numbers[funding.source], missing]]);
      }
      await fundings.set(condo._id, funding._id, { amount: received });
      return { matched: 1 };
    });
  }

  /** Its entries are canceled: this is how a mistake is corrected, as long as the years are open. */
  remove(condo, fundingid) {
    return change(condo._id, async () => {
      const funding = await this.getById(condo._id, fundingid);
      if (funding.budget && (await this.container.get('budget').getBudget(condo._id, funding.budget))?.finished) {
        throw new RuleError('works_finished', 'These works are finished.');
      }
      const accounting = this.container.get('accounting');
      const entries = await accountingentries.getAllByFunding(condo._id, funding._id);
      const open = await accounting.getAllExercises(condo._id, ['draft', 'opened']);
      if (entries.some(({ exercise }) => !open.some(({ _id }) => isSame(_id, exercise)))) {
        throw new RuleError('funding_used', 'It has entries in a closed accounting year.');
      }
      this.logger.info('Removing funding #' + fundingid);
      await accounting.removeEntries(condo._id, entries.filter(({ reversal, reversedby }) => !reversal && !reversedby).map(({ _id }) => _id));
      return fundings.remove(condo._id, { _id: funding._id });
    });
  }

  /**
   * The payments of a loan which reached their date: the owners who benefit from it are called, then the bank is paid.
   * Nothing is written before the money of the loan is received.
   */
  async recordPayments(condo, loan, until = new Date()) {
    if (loan.budget && getReceived(loan) <= 0) {
      return;
    }
    const accounting = this.container.get('accounting');
    const last = Math.min(toDay(until).getTime(), getToday().getTime());
    const due = getSchedule(loan).slice(loan.done).filter(({ date }) => toDay(date).getTime() <= last);
    if (due.length === 0) {
      return;
    }
    await this.container.get('closing').getWorkingExercise(condo._id); // Created when the previous year still waits to be closed
    const exercises = await accounting.getAllExercises(condo._id, ['draft', 'opened']);
    const numbers = await this.getNumbers(condo);
    let done = loan.done;
    for (const { n, date, total } of due) {
      if (!exercises.some((exercise) => accounting.isInExercise(date, exercise))) {
        break;
      }
      const label = 'Échéance ' + n + '/' + loan.count;
      await this.write(condo, loan, date, 'Appel ' + label.toLowerCase(), [...(await this.divide(condo, loan, total)).map(([number, amount]) => [number, -amount]), [numbers.repayment, total]]);
      await this.write(condo, loan, date, label, [[numbers.payment, -total], [numbers.bank, total]]);
      done = n;
    }
    await fundings.set(condo._id, loan._id, { done });
  }

  async recordAll(condo, until = new Date()) {
    for (const loan of await fundings.getAll(condo._id, { type: 'loan' })) {
      await this.recordPayments(condo, loan, until);
    }
  }

  /** Every day. */
  async recordAllPayments() {
    const condos = new Set((await fundings.collection.find({ type: 'loan' })).map(({ condo }) => condo.toString()));
    for (const condoid of condos) {
      try {
        const condo = await this.container.get('condominium').getById(condoid);
        if (condo && !condo.archived) {
          await change(condo._id, () => this.recordAll(condo));
        }
      } catch (error) {
        this.logger.error(error);
      }
    }
  }
}
