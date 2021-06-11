const monk = require('monk');
const expenses = require('../db/expenses');
const categories = require('../db/expensecategories');

export const DEFAULT_REGION = 'en';

export default class ExpenseService {
  constructor(container) {
    this.container = container;
  }

  getAllExpenses(condoid) {
    return expenses.getAll(monk.id(condoid.toString()));
  }

  createExpense(condoid, expense) {
    expense.condo = monk.id(condoid.toString());
    if (expense.category) {
      expense.category = monk.id(expense.category.toString());
    }
    if (expense.fromdate) {
      expense.fromdate = new Date(expense.fromdate);
    }
    if (expense.todate) {
      expense.todate = new Date(expense.todate);
    }
    if (expense.amount !== undefined) {
      expense.amount = parseFloat(expense.amount);
    }
    if (expense.division !== undefined && expense.division.estates !== undefined) {
      expense.division.estates.forEach((estate, i) => {
        expense.division.estates[i] = monk.id(estate.toString());
      })
    }
    console.log(expense);
    return expenses.create(expense);
  }

  getExpense(condoid, expenseid) {
    return expenses.getById(monk.id(condoid.toString()), monk.id(expenseid));
  }

  updateExpense(condoid, expenseid, expense) {
    delete expense._id;
    expense.condo = monk.id(condoid.toString());
    return expenses.update(expense.condo, monk.id(expenseid.toString()), expense);
  }

  removeExpense(condoid, expenseid) {
    return expenses.removeById(monk.id(condoid.toString()), monk.id(expenseid.toString()));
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
    return categories.create(category);
  }

  getCategory(categoryid) {
    return categories.getById(monk.id(categoryid));
  }

  updateCategory(categoryid, category) {
    delete category._id;
    return categories.update(monk.id(categoryid), category);
  }

  removeCategory(categoryid) {
    return categories.removeById(monk.id(categoryid));
  }
}
