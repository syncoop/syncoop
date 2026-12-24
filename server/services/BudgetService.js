import { id } from '../db/connection.js';
import * as budgets from '../db/budgets.js';
import { roundAmount } from './AccountingService.js';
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

  updateBudget(condoid, budgetid, budget) {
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

  removeBudget(condoid, budgetid) {
    this.logger.info('Removing budget #' + budgetid);
    return budgets.removeById(id(condoid.toString()), id(budgetid.toString()));
  }

  getFundraisingAccountNumber(budget) {
    const condominium = this.container.get('condominium');
    const accounting = this.container.get('accounting');
    let code = '701';
    if (budget.type === 'exceptional') {
      code = '702';
    }
    return condominium.getById(budget.condo).then(async (condo) => {
      if (condo) {
        return accounting.findAccountingNumber(condo.region, 'income', code);
      } else {
        this.logger.error('Cannot found condominium #' + budget.condo);
      }
    });
  }
}
