const monk = require('monk');
const accountingexercises = require('../db/accountingexercises');
const accountingnumbers = require('../db/accountingnumbers');
const accountingaccounts = require('../db/accountingaccounts');
const accountingentries = require('../db/accountingentries');

export const DEFAULT_REGION = 'en';

export default class AccountingService {
  constructor(container) {
    this.container = container;
  }

  getAllExercises(condoid) {
    return accountingexercises.getAll(monk.id(condoid.toString()));
  }

  getCurrentExercise(condoid) {
    return this.getAllExercises(condoid).then((exercises) => {
      return exercises.find(exercise => exercise.state === 'opened');
    });
  }

  sanitizeInput (exercise) {
    delete exercise._id
    delete exercise.condo
    delete exercise.state

    if (exercise.fromdate) {
      exercise.fromdate = new Date(exercise.fromdate);
    }
    if (exercise.todate) {
      exercise.todate = new Date(exercise.todate);
    }
  }

  createExercise(condoid, exercise, region = undefined) {
    this.sanitizeInput(exercise);
    if (region === undefined) {
      region = DEFAULT_REGION;
    }
    exercise.condo = monk.id(condoid.toString());
    exercise.state = 'draft';
    return accountingexercises.create(exercise).then((res) => {
      const accounts = [];
      return this.getAllAccountingNumbers(region).then((numbers) => {
        numbers.forEach((number) => {
          accounts.push(this.initializeAccount(condoid, number._id, res._id));
        })
      }).then(() => {
        this.getAllAccountingNumbers(region, undefined, undefined, condoid).then((numbers) => {
          numbers.forEach((number) => {
            accounts.push(this.initializeAccount(condoid, number._id, res._id));
          })
        })
      }).then(() => {
        accountingaccounts.createList(accounts)
      })
    });
  }

  initializeAccount(condoid, numberid, exerciseid) {
    return {
      condo: monk.id(condoid.toString()),
      number: monk.id(numberid.toString()),
      exercise: monk.id(exerciseid.toString()),
      balance: {
        initial: 0,
        current: 0
      }
    }
  }

  getExercise(condoid, exerciseid) {
    return accountingexercises.getById(monk.id(condoid.toString()), monk.id(exerciseid.toString()));
  }

  updateExercise(condoid, exerciseid, exercise) {
    this.sanitizeInput(exercise);
    return accountingexercises.update(monk.id(condoid.toString()), monk.id(exerciseid.toString()), exercise);
  }

  updateExerciseState(condoid, exerciseid, newstate) {
    return accountingexercises.updateState(monk.id(condoid.toString()), monk.id(exerciseid.toString()), newstate);
  }

  removeExercise(condoid, exerciseid) {
    condoid = monk.id(condoid.toString());
    exerciseid = monk.id(exerciseid.toString());
    return accountingexercises.removeById(condoid, exerciseid);
  }

  getAllAccounts(condoid, exerciseid, withRefs = false) {
    return accountingaccounts.getAll(monk.id(condoid.toString()), monk.id(exerciseid.toString())).then(async (accounts) => {
      if (accounts && withRefs) {
        for (let i = 0; i < accounts.length; ++i) {
          await this.getAccountExtendedInfo(accounts[i]);
        }
      }
      return accounts;
    });
  }

  getAccount(condoid, accountid, withRefs = false) {
    return accountingaccounts.getById(monk.id(condoid.toString()), monk.id(accountid.toString())).then(async (account) => {
      if (account && withRefs) {
        await this.getAccountExtendedInfo(account);
      }
      return account;
    });
  }

  async getAccountExtendedInfo (account) {
    // TODO: use MongoDb aggregate/lookup instead...
    account.refs = {};
    if (account.number) {
      account.refs.number = await this.getAccountingNumber(account.number, account.condo);
    }
  }

  getAllAccountingNumbers(region = undefined, nclass = undefined, parentid = undefined, condoid = undefined) {
    return accountingnumbers.getAll((region === undefined) ? DEFAULT_REGION : region,
      nclass,
      parentid ? monk.id(parentid) : undefined,
      condoid ? monk.id(condoid) : undefined
    );
  }

  createAccountingNumber(number, condoid = undefined, estateid = undefined) {
    if (number.region === undefined) {
      number.region = DEFAULT_REGION;
    }
    if (condoid) {
      number.condo = monk.id(condoid);
    }
    if (estateid) {
      number.estate = monk.id(estateid);
    }
    if (number.parent) {
      number.parent = monk.id(number.parent.toString());
    }
    return accountingnumbers.create(number);
  }

  getAccountingNumber(numberid, condoid = undefined) {
    return accountingnumbers.getById(monk.id(numberid), condoid ? monk.id(condoid) : undefined);
  }

  updateAccountingNumber(numberid, number, condoid = undefined) {
    return accountingnumbers.update(monk.id(numberid), number, condoid ? monk.id(condoid) : undefined);
  }

  removeAccountingNumber(numberid, condoid = undefined) {
    return accountingnumbers.removeById(monk.id(numberid), condoid ? monk.id(condoid) : undefined);
  }

  getAllEntries(condoid, exerciseid, numberid = undefined, fromdate = undefined, todate = undefined) {
    if (numberid) {
      numberid = monk.id(numberid.toString());
    }
    if (fromdate) {
      fromdate = new Date(fromdate);
    }
    if (todate) {
      todate = new Date(todate);
    }
    return accountingentries.getAllByCondo(monk.id(condoid.toString()), monk.id(exerciseid.toString()), numberid, fromdate, todate);
  }

  getAllEntriesForAccount(condoid, accountid, fromdate = undefined, todate = undefined) {
    return this.getAccount(condoid, accountid).then((account) => {
      return this.getAllEntries(condoid, account.exercise, account.number, fromdate, todate);
    });
  }

  createEntry(condoid, exerciseid, entry) {
    entry.lastupdate = new Date();
    entry.condo = monk.id(condoid.toString());
    entry.exercise = monk.id(exerciseid.toString());

    if (entry.date) {
      entry.date = new Date(entry.date);
    }
    if (!entry.state) {
      entry.state = 'confirmed';
    }
    if (entry.splits) {
      entry.splits.forEach((split, i) => {
        if (split.credit !== undefined) {
          split.credit = parseInt(split.credit);
        }
        if (split.debit !== undefined) {
          split.debit = parseInt(split.debit);
        }
        if (split.accountnumber) {
          split.accountnumber = monk.id(split.accountnumber.toString());
        }
      });
    }

    return accountingentries.create(entry).then((res) => {
      this.handleAccountingEntryStateChange(entry);
      return res;
    });
  }

  handleAccountingEntryStateChange(entry, prevstate = undefined) {
    // Skip no state change
    if (prevstate === undefined || entry.state !== prevstate) {
      if ((entry.state === 'confirmed' || entry.state === 'completed') && (prevstate === undefined || prevstate === 'draft')) {
        // Update associated accounts balance
      }
      else if (entry.state === 'canceled' && prevstate === 'confirmed') {
        // Revert associated accounts balance
      }
    }
  }

  getEntryById(condoid, entryid, withRefs = false) {
    return accountingentries.getById(monk.id(condoid.toString()), monk.id(entryid.toString())).then(async (entry) => {
      if (entry && withRefs) {
        await this.getEntryExtendedInfo(entry);
      }
      return entry;
    });
  }

  removeEntry(condoid, entryid) {
    return accountingentries.removeById(monk.id(condoid.toString()), monk.id(entryid.toString()));
  }

  async getEntryExtendedInfo (entry, code = undefined) {
    entry.refs = {};
  }
}
