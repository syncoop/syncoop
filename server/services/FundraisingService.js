const monk = require('monk');
const fundraisings = require('../db/fundraisings');

export default class FundraisingService {
  constructor(container) {
    this.container = container;
  }

  getAll(condoid) {
    return fundraisings.getAll(monk.id(condoid.toString()));
  }

  async createFundraising(condoid, create) {
    const accounting = this.container.get('accounting');
    const condominium = this.container.get('condominium');
    const budgets = this.container.get('budget');
    return accounting.getCurrentExercise(condoid).then((exercise) => {
      return budgets.getBudget(condoid, create.budget).then((budget) => {
        let fundraising = {
          condo: monk.id(condoid.toString()),
          label: create.label,
          budget: monk.id(create.budget.toString()),
          exercise: exercise._id,
          state: 'draft',
          splits: []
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
        let splitamount = budget.amount / create.splits;
        for (let i = 0; i < create.splits; ++i) {
          let split = {
            requestdate: new Date(),
            duedate: new Date(),
            entries: [],
            amount: splitamount
          };
          split.requestdate.setDate(splitdate.getDate());
          split.duedate.setDate(splitdate.getDate() + requestdelay);
          fundraising.splits.push(split);

          splitdate.setMonth(splitdate.getMonth() + splitstep);
        }

        return fundraisings.create(fundraising);
      })
    })
  }

  async handleFundraisingStateChange(fundraising, prevstate = undefined) {
    const condominium = this.container.get('condominium');
    const accounting = this.container.get('accounting');
    const budgets = this.container.get('budget');
    // Skip no state change
    if (prevstate === undefined || fundraising.state !== prevstate) {
      if (fundraising.state === 'published' && (prevstate === undefined || prevstate === 'draft')) {
        const condo = await condominium.getById(fundraising.condo);
        const budget = await budgets.getBudget(fundraising.condo, fundraising.budget);
        const advanceAccountNumber = await budgets.getAdvanceAccountNumber(budget);
        const estates = await condominium.getAllEstates(fundraising.condo, true);
        const total = condominium.getEstatesTotal(estates);
        for (let sindex = 0; sindex < fundraising.splits.length; sindex++) {
          for (let eindex = 0; eindex < estates.length; eindex++) {
            const estateamount = accounting.calculateEstateAmount({ division: { type: 'fraction' }, amount: fundraising.splits[sindex].amount }, estates[eindex], total);
            const estatenumber = await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', fundraising.condo, estates[eindex]._id);
            const pentry = {
              label: fundraising.label + ' ' + (sindex+1) + '/' + fundraising.splits.length,
              date: new Date(fundraising.splits[sindex].requestdate),
              type: 'fundraising',
              state: 'draft',
              splits: [
                { accountnumber: estatenumber._id, debit: estateamount },
                { accountnumber: advanceAccountNumber._id, credit: estateamount }
              ]
            }
            const entry = await accounting.createEntry(fundraising.condo, fundraising.exercise, pentry);
            fundraising.splits[sindex].entries.push({
              estate: estates[eindex]._id,
              accountingentry: entry._id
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

  updateFundraising(condoid, fundraisingid, fundraising) {
    delete fundraising._id;
    fundraising.condo = monk.id(condoid.toString());
    return fundraisings.update(fundraising.condo, monk.id(fundraisingid.toString()), fundraising);
  }

  updateFundraisingState(condoid, fundraisingid, newstate) {
    return this.getFundraising(condoid, fundraisingid).then((fundraising) => {
      let oldstate = fundraising.state;
      return fundraisings.updateState(monk.id(condoid.toString()), monk.id(fundraisingid.toString()), newstate).then((state) => {
        fundraising.state = newstate;
        return this.handleFundraisingStateChange(fundraising, oldstate).then(() => {
          return state;
        })
      });
    });
  }

  removeFundraising(condoid, fundraisingid) {
    return fundraisings.removeById(monk.id(condoid.toString()), monk.id(fundraisingid.toString()));
  }
}
