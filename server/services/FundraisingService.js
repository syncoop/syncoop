const monk = require('monk');
const fundraisings = require('../db/fundraisings');

export default class FundraisingService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid) {
    return fundraisings.getAll(monk.id(condoid.toString()));
  }

  async createFundraising(condoid, create) {
    this.logger.info('Creating new fundraising for condominium #' + condoid, create);
    const accounting = this.container.get('accounting');
    const condominium = this.container.get('condominium');
    const budgets = this.container.get('budget');
    return accounting.getCurrentExercise(condoid).then(async (exercise) => {
      if (exercise) {
        let fundraising = {
          condo: monk.id(condoid.toString()),
          label: create.label,
          budgets: [],
          exercise: exercise._id,
          state: 'draft',
          splits: []
        }

        let splitamounts = [];
        if (create.budgets) {
          for (let i = 0; i < create.budgets.length; ++i) {
            fundraising.budgets[i] = monk.id(create.budgets[i].toString());
            const budget = await budgets.getBudget(condoid, fundraising.budgets[i]);
            splitamounts.push(budget.amount / create.splits);
          }
        }

        if (!create.duedate) {
          create.duedate = exercise.todate;
        }
        const requestdelay = 14;
        let splitdate = new Date();
        // Total steps allowed (per month)
        let splitstep = create.duedate.getMonth() - splitdate.getMonth() + (12 * (create.duedate.getFullYear() - splitdate.getFullYear()));
        if (create.splits > splitstep) {
          create.splits = splitstep;
        }
        // Step based on expected number of splits
        splitstep = Math.floor(splitstep / create.splits);
        for (let i = 0; i < create.splits; ++i) {
          let split = {
            requestdate: new Date(),
            duedate: new Date(),
            entries: [],
            amounts: splitamounts
          };
          split.requestdate.setDate(splitdate.getDate());
          split.duedate.setDate(splitdate.getDate() + requestdelay);
          fundraising.splits.push(split);

          splitdate.setMonth(splitdate.getMonth() + splitstep);
        }

        return fundraisings.create(fundraising);
      } else {
        this.logger.error('Cannot retrieve current account exercise for condominium #' + condoid);
      }
    })
  }

  async handleFundraisingStateChange(fundraising, prevstate = undefined) {
    const condominium = this.container.get('condominium');
    const accounting = this.container.get('accounting');
    const budgets = this.container.get('budget');
    // Skip no state change
    if (prevstate === undefined || fundraising.state !== prevstate) {
      if (fundraising.state === 'published' && (prevstate === undefined || prevstate === 'draft')) {
        this.logger.info('Changing fundraising #' + fundraising._id + ' state to published');
        const condo = await condominium.getById(fundraising.condo);
        let fundraisingAccountNumbers = [];
        for (let bindex = 0; bindex < fundraising.budgets.length; ++bindex) {
          const budget = await budgets.getBudget(fundraising.condo, fundraising.budgets[bindex]);
          fundraisingAccountNumbers.push(await budgets.getFundraisingAccountNumber(budget));
        }
        const estates = await condominium.getAllEstates(fundraising.condo, true);
        const total = condominium.getEstatesTotal(estates);
        for (let sindex = 0; sindex < fundraising.splits.length; sindex++) {
          for (let eindex = 0; eindex < estates.length; eindex++) {
            const estatenumber = await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', fundraising.condo, estates[eindex]._id);
            const pentry = {
              label: fundraising.label + ' ' + (sindex+1) + '/' + fundraising.splits.length,
              date: new Date(fundraising.splits[sindex].requestdate),
              type: 'fundraising',
              state: 'draft',
              splits: []
            };
            const rentry = {
              label: 'Refund ' + fundraising.label + ' ' + (sindex+1) + '/' + fundraising.splits.length,
              date: new Date(fundraising.splits[sindex].requestdate),
              type: 'closing',
              state: 'draft',
              splits: []
            };
            let totalestateamount = 0;
            for (let aindex = 0; aindex < fundraisingAccountNumbers.length; ++aindex) {
              const estateamount = accounting.calculateEstateAmount({ division: { type: 'fraction' }, amount: fundraising.splits[sindex].amounts[aindex] }, estates[eindex], total);
              pentry.splits.push({
                accountnumber: fundraisingAccountNumbers[aindex]._id, credit: estateamount
              });
              rentry.splits.push({
                accountnumber: fundraisingAccountNumbers[aindex]._id, debit: estateamount
              });
              totalestateamount += estateamount;
            }
            pentry.splits.splice(0, 0, { accountnumber: estatenumber._id, debit: totalestateamount });
            rentry.splits.splice(0, 0, { accountnumber: estatenumber._id, credit: totalestateamount });
            const raisingentry = await accounting.createEntry(fundraising.condo, fundraising.exercise, pentry);
            this.logger.info('Entry ' + raisingentry._id + ' created for fundraising ' + fundraising._id + '[' + sindex + ']');
            const refundentry = await accounting.createEntry(fundraising.condo, fundraising.exercise, rentry);
            this.logger.info('Entry ' + refundentry._id + ' created for fundraising ' + fundraising._id + '[' + sindex + ']');
            fundraising.splits[sindex].entries.push({
              estate: estates[eindex]._id,
              accountingentries: [ raisingentry._id, refundentry._id ]
            });
          }
        }

        await this.updateFundraising(fundraising.condo, fundraising._id, fundraising);
      }
    }
  }

  getFundraising(condoid, fundraisingid) {
    return fundraisings.getById(monk.id(condoid.toString()), monk.id(fundraisingid.toString()));
  }

  getByAccountingEntry(condoid, entryid) {
    return fundraisings.getByAccountingEntry(monk.id(condoid.toString()), monk.id(entryid.toString())).then((fundraising) => {
      const result = {
        fundraising: fundraising
      };
      fundraising.splits.forEach((split, index) => {
        const entry = split.entries.find(entry => entry.accountingentries.includes(entryid));
        if (entry) {
          result.splitindex = index;
          result.entry = entry;
        }
      });
      return result;
    });
  }

  updateFundraising(condoid, fundraisingid, fundraising) {
    delete fundraising._id;
    fundraising.condo = monk.id(condoid.toString());
    if (fundraising.exercise) {
      fundraising.exercise = monk.id(fundraising.exercise.toString());
    }
    if (fundraising.budgets) {
      for (let i = 0; i < fundraising.budgets.length; ++i) {
        fundraising.budgets[i] = monk.id(fundraising.budgets[i].toString());
      }
    }
    if (fundraisings.splits) {
      fundraisings.splits.forEach(split => {
        if (split.requestdate) {
          split.requestdate = new Date(split.requestdate);
        }
        if (split.duedate) {
          split.duedate = new Date(split.duedate);
        }
        for (let i = 0; i < split.amounts.length; ++i) {
          split.amounts[i] = parseFloat(split.amounts[i]);
        }
      })
    }
    this.logger.info('Updating fundraising #' + fundraisingid, fundraising);
    return fundraisings.update(fundraising.condo, monk.id(fundraisingid.toString()), fundraising);
  }

  updateFundraisingState(condoid, fundraisingid, newstate) {
    this.logger.info('Updating fundraising state #' + fundraisingid + ' with state `' + newstate + '`');
    return this.getFundraising(condoid, fundraisingid).then((fundraising) => {
      if (fundraising) {
        let oldstate = fundraising.state;
        return fundraisings.updateState(monk.id(condoid.toString()), monk.id(fundraisingid.toString()), newstate).then((state) => {
          fundraising.state = newstate;
          return this.handleFundraisingStateChange(fundraising, oldstate).then(() => {
            return state;
          })
        });
      } else {
        this.logger.error('Cannot found fundraising #' + fundraisingid);
      }
    });
  }

  removeFundraising(condoid, fundraisingid) {
    this.logger.info('Removing fundraising #' + fundraisingid);
    return fundraisings.removeById(monk.id(condoid.toString()), monk.id(fundraisingid.toString()));
  }

  generateFundraisingDocument(fundraising, splitindex, entry) {
    this.logger.info('Generating fundraising document for fundraising #' + fundraising._id + ' and estate #' + entry.estate);
    const parameters = {
      condoid: fundraising.condo,
      fundraisingid: fundraising._id,
      estateid: entry.estate
    };
    const documents = this.container.get('document');
    return documents.generatePDF(fundraising.condo, 'fundraising', parameters).then((doc) => {
      doc.name = split.label + ' ' + splitindex;
      doc.condo = fundraising.condo;
      doc.category = 'fundraisings';
      return documents.create(fundraising.condo, doc._id, doc);
    });
  }
}
