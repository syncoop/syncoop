const monk = require('monk');
const accountingnumbers = require('../db/accountingnumbers');
const accountingentries = require('../db/accountingentries');

export default class AssemblyService {
  constructor(container) {
    this.container = container;
  }

  getAllAccountingNumbers(nclass = undefined, parentid = undefined, condoid = undefined) {
    return accountingnumbers.getAll(nclass, parentid ? monk.id(parentid) : undefined, condoid ? monk.id(condoid) : undefined);
  }

  createAccountingNumber(number, condoid = undefined) {
    if (condoid) {
      number.condo = monk.id(condoid);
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

  getAllEntries(condoid, numberid = undefined, fromdate = undefined, todate = undefined) {
    if (numberid) {
      numberid = monk.id(numberid.toString());
    }
    if (fromdate) {
      fromdate = new Date(fromdate);
    }
    if (todate) {
      todate = new Date(todate);
    }
    return accountingentries.getAllByCondo(monk.id(condoid.toString()), numberid, fromdate, todate);
  }

  createEntry(condoid, entry) {
    entry.lastupdate = new Date();
    entry.condo = monk.id(condoid.toString());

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
        if (split.account) {
          split.account = monk.id(split.account.toString());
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
