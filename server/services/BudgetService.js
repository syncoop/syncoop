const monk = require('monk');
const budgets = require('../db/budgets');

export const DEFAULT_REGION = 'en';

export default class BudgetService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid, type = undefined) {
    return budgets.getAll(monk.id(condoid.toString()), type);
  }

  createBudget(condoid, budget) {
    budget.condo = monk.id(condoid.toString());
    budget.lastupdate = new Date();
    budget.history = [];
    if (budget.amount !== undefined) {
      budget.amount = parseFloat(budget.amount).toFixed(2);
    } else {
      budget = 0.00;
    }

    return budgets.create(budget);
  }

  getBudget(condoid, budgetid) {
    return budgets.getById(monk.id(condoid.toString()), monk.id(budgetid.toString()));
  }

  updateBudget(condoid, budgetid, budget) {
    delete budget._id;
    delete budget.history;
    delete budget.condo;
    delete budget.lastupdate;
    return budgets.update(monk.id(condoid.toString()), monk.id(budgetid.toString()), budget);
  }

  removeBudget(condoid, budgetid) {
    return budgets.removeById(monk.id(condoid.toString()), monk.id(budgetid.toString()));
  }

  getFundraisingAccountNumber(budget) {
    const condominium = this.container.get('condominium');
    const accounting = this.container.get('accounting');
    let code = '701';
    if (budget.type === 'exceptional') {
      code = '702';
    }
    return condominium.getById(budget.condo).then(async (condo) => {
      return accounting.findAccountingNumber(condo.region, 'income', code);
    });
  }
}
