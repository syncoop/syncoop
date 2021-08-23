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
      expense.amount = parseFloat(expense.amount).toFixed(2);
    }
    if (expense.division !== undefined && expense.division.estates !== undefined) {
      expense.division.estates.forEach((estate, i) => {
        expense.division.estates[i] = monk.id(estate.toString());
      })
    }

    return expenses.create(expense).then((res) => {
      this.updateExpenseEntries(condoid, res)
      return res;
    });
  }

  getExpense(condoid, expenseid) {
    return expenses.getById(monk.id(condoid.toString()), monk.id(expenseid));
  }

  updateExpense(condoid, expenseid, expense) {
    delete expense._id;
    expense.condo = monk.id(condoid.toString());
    return expenses.update(expense.condo, monk.id(expenseid.toString()), expense).then((res) => {
      this.updateExpenseEntries(condoid, expense)
      return res;
    });
  }

  async updateExpenseEntries(condoid, expense) {
    condoid = monk.id(condoid.toString());
    const accounting = this.container.get('accounting');
    const condominium = this.container.get('condominium');
    return condominium.getById(condoid).then(async (condo) => {
      const latestCompletedEntry = await accounting.getLatestExpenseEntry(condoid, expense._id, 'payment', 'confirmed');
      return accounting.removeExpenseEntries(condoid, expense._id, 'draft', (latestCompletedEntry) ? latestCompletedEntry.date : undefined).then(() => {
        return this.getCategory(expense.category).then((category) => {
          return accounting.getAllExercises(condoid, ['draft', 'opened']).then(async (exercises) => {
            let exercise;
            let entrydate = expense.fromdate;
            const entries = [];
            let estates = await condominium.getAllEstates(condoid, true);
            if (expense.division.estates !== undefined && expense.division.estates.length > 0) {
              estates = estates.filter(estate => expense.division.estates.indexOf(estate._id) > -1);
            }

            do {
              exercise = exercises.find(exercise => entrydate >= exercise.fromdate && entrydate <= exercise.todate);
              if (exercise !== undefined) {
                const debitnumber = await accounting.getAccountingNumberOrCondoChild(category.accountnumber.debit, condoid);
                const creditnumber = await accounting.getAccountingNumberOrCondoChild(category.accountnumber.credit, condoid);
                const isCreditFinancialAccount = (creditnumber.nclass === 'financial');
                const entry = {
                  label: expense.label,
                  date: entrydate,
                  type: isCreditFinancialAccount ? 'payment' : 'invoice',
                  state: 'confirmed',
                  expense: monk.id(expense._id.toString()),
                  splits: [
                    { accountnumber: debitnumber._id, debit: expense.amount },
                    { accountnumber: creditnumber._id, credit: expense.amount }
                  ]
                }
                accounting.createEntry(condoid, exercise._id, entry);
                if (!isCreditFinancialAccount) {
                  const banknumber = await accounting.findAccountingNumberCondoChild(condo.region, 'financial', '512', condoid);
                  const pentry = {
                    label: expense.label,
                    date: entrydate,
                    type: 'payment',
                    state: 'draft',
                    expense: monk.id(expense._id.toString()),
                    splits: [
                      { accountnumber: creditnumber._id, debit: expense.amount },
                      { accountnumber: banknumber._id, credit: expense.amount }
                    ]
                  }
                  accounting.createEntry(condoid, exercise._id, pentry);
                }

                let total = {
                  fraction: 0,
                  estate: estates.length,
                  resident: 0
                };
                estates.forEach((estate) => {
                  total.fraction += estate.fraction;
                  total.resident += estate.resident;
                });

                estates.forEach(async (estate) => {
                  const estatenumber = await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condoid, estate._id);
                  const estateamount = this.calculateEstateAmount(expense, estate, total);
                  const pentry = {
                    label: expense.label,
                    date: entrydate,
                    type: 'detail',
                    state: 'confirmed',
                    expense: monk.id(expense._id.toString()),
                    splits: [
                      { accountnumber: estatenumber._id, debit: estateamount },
                      { accountnumber: debitnumber._id, credit: estateamount }
                    ]
                  }
                  accounting.createEntry(condoid, exercise._id, pentry);
                });

                switch (expense.frequency.type) {
                  case 'daily':
                    entrydate.setDate(entrydate.getDate() + expense.frequency.factor);
                    break;
                  case 'weekly':
                    entrydate.setDate(entrydate.getDate() + (7 * expense.frequency.factor));
                    break;
                  case 'monthly':
                    entrydate.setMonth(entrydate.getMonth() + expense.frequency.factor);
                    break;
                  case 'yearly':
                    entrydate.setFullYear(entrydate.getFullYear() + expense.frequency.factor);
                    break;
                }
              }
            }
            while (exercise !== undefined && expense.frequency.type !== 'once' && (expense.todate === undefined || entrydate <= expense.todate));
          });
        });
      });
    });
  }

  calculateEstateAmount(expense, estate, total) {
    let factor = 1;
    if (expense.division) {
      if (expense.division.type === 'equal') {
        factor = 1 / total.estate;
      } else if (expense.division.type === 'resident') {
        factor = estate.resident / total.resident;
      } else {
        factor = estate.fraction / total.fraction;
      }
    }
    return (expense.amount * factor);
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

  async createDefaultCategories() {
    const accounting = this.container.get('accounting');
    return Promise.all([
      this.createCategory({
        label: 'Eau',
        code: 'water',
        region: 'fr',
        recommended: false,
        accountnumber: {
          debit: (await accounting.findAccountingNumber('fr', 'expense', '601'))._id,
          credit: (await accounting.findAccountingNumber('fr', 'thirdparty', '401'))._id
        }
      }),
      this.createCategory({
        label: 'Electricité',
        code: 'electricity',
        region: 'fr',
        recommended: false,
        accountnumber: {
          debit: (await accounting.findAccountingNumber('fr', 'expense', '602'))._id,
          credit: (await accounting.findAccountingNumber('fr', 'thirdparty', '401'))._id
        }
      }),
      this.createCategory({
        label: 'Chauffage',
        code: 'heating',
        region: 'fr',
        recommended: false,
        accountnumber: {
          debit: (await accounting.findAccountingNumber('fr', 'expense', '603'))._id,
          credit: (await accounting.findAccountingNumber('fr', 'thirdparty', '401'))._id
        }
      }),
      this.createCategory({
        label: 'Frais bancaires',
        code: 'agios',
        region: 'fr',
        recommended: false,
        accountnumber: {
          debit: (await accounting.findAccountingNumber('fr', 'expense', '662'))._id,
          credit: (await accounting.findAccountingNumber('fr', 'financial', '512'))._id
        }
      })
    ]);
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
