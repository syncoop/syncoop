import { id } from '../db/connection.js';
import * as budgets from '../db/budgets.js';
import * as expenses from '../db/expenses.js';
import { fundings } from '../db/fundings.js';
import * as fundraisings from '../db/fundraisings.js';
import { roundAmount } from './AccountingService.js';
import { RuleError } from './errors.js';
import { sanitizeDivision } from './ExpenseService.js';

export const DEFAULT_REGION = 'en';

export default class BudgetService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid, type = undefined) {
    return budgets.getAll(id(condoid.toString()), type);
  }

  createBudget(condoid, budget) {
    sanitizeDivision(budget.division);
    delete budget.finished;
    budget.condo = id(condoid.toString());
    budget.lastupdate = new Date();
    budget.history = [];
    budget.amount = roundAmount(parseFloat(budget.amount ?? 0));

    this.logger.info('Creating new budget for condominium #' + condoid, budget);
    return budgets.create(budget);
  }

  getBudget(condoid, budgetid) {
    return budgets.getById(id(condoid.toString()), id(budgetid.toString()));
  }

  /** Its calls and its expenses are in the books. */
  async isUsed(condoid, budgetid) {
    const [condo, budget] = [id(condoid.toString()), id(budgetid.toString())];
    return (await fundraisings.getAll(condo, budget)).length > 0 || await fundings.count(condo, { budget }) > 0 || (await expenses.getAll(condo, true)).some((expense) => expense.budget && expense.budget.equals(budget));
  }

  async updateBudget(condoid, budgetid, budget) {
    const previous = await this.getBudget(condoid, budgetid);
    if (previous?.finished) {
      throw new RuleError('works_finished', 'These works are finished.');
    }
    if (previous && previous.type !== budget.type && await this.isUsed(condoid, budgetid)) {
      throw new RuleError('budget_used', 'The type of a budget with calls or expenses cannot change.');
    }
    delete budget.finished;
    delete budget._id;
    delete budget.history;
    delete budget.condo;
    delete budget.lastupdate;
    sanitizeDivision(budget.division);
    budget.amount = roundAmount(parseFloat(budget.amount));
    this.logger.info('Updating budget #' + budgetid, budget);
    return budgets.update(id(condoid.toString()), id(budgetid.toString()), budget);
  }

  /** The amount can change every year: keep the ones of the accounting year which is closed. */
  async recordHistory(condoid, exerciseid) {
    this.logger.info('Recording the budgets of exercise #' + exerciseid);
    for (const budget of await this.getAll(condoid)) {
      await budgets.setHistory(budget.condo, budget._id, id(exerciseid.toString()), budget.amount);
    }
  }

  async removeBudget(condoid, budgetid) {
    if (await this.isUsed(condoid, budgetid)) {
      throw new RuleError('budget_used', 'The budget has calls, expenses, loans or subsidies.');
    }
    this.logger.info('Removing budget #' + budgetid);
    return budgets.removeById(id(condoid.toString()), id(budgetid.toString()));
  }

  getFundraisingAccountNumber(budget) {
    const condominium = this.container.get('condominium');
    const accounting = this.container.get('accounting');
    // The money of the works fund is never given back: it is not an income of the year
    const [nclass, code] = { exceptional: ['income', '702'], worksfund: ['advance', '105'] }[budget.type] || ['income', '701'];
    return condominium.getById(budget.condo).then(async (condo) => {
      if (condo) {
        return accounting.findAccountingNumber(condo.region, nclass, code);
      } else {
        this.logger.error('Cannot found condominium #' + budget.condo);
      }
    });
  }
}
