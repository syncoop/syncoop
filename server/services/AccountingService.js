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

  getAllEntries(condoid, type = undefined, limit = 50) {
    return accountingentries.getAllByCondo(monk.id(condoid.toString()), type, limit);
  }

  createEntry(condoid, entry) {
    entry.lastupdate = new Date();
    entry.condo = monk.id(condoid);

    return accountingentries.create(entry);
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
