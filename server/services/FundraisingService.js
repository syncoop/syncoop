import { suspended } from './worksfund.js';
import { id } from '../db/connection.js';
import { getByIds } from '../db/accountingentries.js';
import * as fundraisings from '../db/fundraisings.js';
import { divideAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change, runAlone } from './lock.js';
import { getOccurrence } from './ExpenseService.js';
import { getTexts } from './texts.js';
import { holdingKey, getPeople, isCurrentOwner } from './owners.js';

// Time given to the owners to pay a call
const PAYMENT_DAYS = 14;

export default class FundraisingService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid) {
    return fundraisings.getAll(id(condoid.toString()));
  }

  /**
   * Request and due dates of the calls: the first one is today, and the other ones are spread until the end.
   * There is at most one call a month, so there can be less of them than expected.
   */
  getCallDates(count, end, lastduedate = undefined) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const months = Math.max(1, (end.getUTCFullYear() - today.getUTCFullYear()) * 12 + end.getUTCMonth() - today.getUTCMonth());
    const calls = Math.min(Math.max(1, Math.floor(Number(count)) || 1), months);
    const frequency = { type: 'monthly', factor: Math.floor(months / calls) };
    return Array.from({ length: calls }, (_, index) => {
      const requestdate = getOccurrence({ fromdate: today, frequency }, index);
      const duedate = new Date(requestdate);
      duedate.setUTCDate(duedate.getUTCDate() + PAYMENT_DAYS);
      return { requestdate, duedate: (lastduedate && duedate > lastduedate) ? new Date(lastduedate) : duedate };
    });
  }

  async createFundraising(condoid, create, reserve = 0) {
    this.logger.info('Creating new fundraising for condominium #' + condoid, create);
    const exercise = await this.container.get('closing').getWorkingExercise(condoid);
    if (!exercise) {
      throw new InvalidRequestError('There is no opened accounting year.');
    }

    const lastduedate = create.duedate ? new Date(create.duedate) : undefined;
    if (lastduedate && !(lastduedate >= new Date().setUTCHours(0, 0, 0, 0))) {
      throw new InvalidRequestError('The due date must be a valid date, from today.');
    }
    const dates = this.getCallDates(create.splits, lastduedate || exercise.todate, lastduedate);

    const budgetids = (create.budgets || []).map((budgetid) => id(budgetid.toString()));
    const budgets = await Promise.all(budgetids.map((budgetid) => this.container.get('budget').getBudget(condoid, budgetid)));
    if (budgets.some((budget) => !budget)) {
      throw new InvalidRequestError('Unknown budget.');
    }
    if (budgets.some((budget) => budget.finished)) {
      throw new RuleError('works_finished', 'These works are finished.');
    }
    // Amount of each call, by budget
    const amounts = budgets.map((budget) => divideAmount(budget.amount - reserve, dates.map(() => 1)));

    return fundraisings.create({
      condo: id(condoid.toString()),
      label: create.label,
      budgets: budgetids,
      exercise: exercise._id,
      state: 'draft',
      splits: dates.map((date, index) => ({ ...date, entries: [], amounts: amounts.map((parts) => parts[index]) }))
    });
  }

  /** Each call has one amount by budget. */
  checkAmounts(fundraising) {
    const count = (fundraising.budgets || []).length;
    if ((fundraising.splits || []).some((split) => (split.amounts || []).length !== count)) {
      throw new InvalidRequestError('Each call must have one amount by budget.');
    }
  }

  /** How each budget is divided, with the estates it concerns. */
  async getDivisions(fundraising, estates) {
    const accounting = this.container.get('accounting');
    return Promise.all(fundraising.budgets.map(async (budgetid) => {
      const budget = await this.container.get('budget').getBudget(fundraising.condo, budgetid);
      return accounting.resolveDivision(fundraising.condo, budget?.division, estates);
    }));
  }

  getEstateAmounts(amount, { division, estates }) {
    const parts = this.container.get('accounting').divideBetweenEstates(amount, division, estates);
    return new Map(estates.map(({ _id }, index) => [_id.toString(), parts[index]]));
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
        const texts = getTexts(await this.getManagerUser(condo));
        let fundraisingAccountNumbers = [];
        const refundable = [];
        for (let bindex = 0; bindex < fundraising.budgets.length; ++bindex) {
          const budget = await budgets.getBudget(fundraising.condo, fundraising.budgets[bindex]);
          fundraisingAccountNumbers.push(await budgets.getFundraisingAccountNumber(budget));
          refundable.push(budget.type !== 'worksfund');
        }
        const estates = await condominium.getAllEstates(fundraising.condo, true);
        estates.sort((a, b) => a.num - b.num);
        const divisions = await this.getDivisions(fundraising, estates);
        for (let sindex = 0; sindex < fundraising.splits.length; sindex++) {
          const parts = fundraising.splits[sindex].amounts.map((amount, aindex) => this.getEstateAmounts(amount, divisions[aindex]));
          for (let eindex = 0; eindex < estates.length; eindex++) {
            // The estate is not concerned by any of the budgets
            if (!parts.some((part) => part.has(estates[eindex]._id.toString()))) {
              continue;
            }
            const estatenumber = await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', fundraising.condo, estates[eindex]._id);
            const pentry = {
              label: fundraising.label + ' ' + (sindex+1) + '/' + fundraising.splits.length,
              date: new Date(fundraising.splits[sindex].requestdate),
              type: 'fundraising',
              state: 'draft',
              splits: []
            };
            const rentry = {
              label: texts.refund + ' ' + fundraising.label + ' ' + (sindex+1) + '/' + fundraising.splits.length,
              date: new Date(fundraising.splits[sindex].requestdate),
              type: 'closing',
              state: 'draft',
              splits: []
            };
            let totalestateamount = 0;
            let totalrefund = 0;
            for (let aindex = 0; aindex < fundraisingAccountNumbers.length; ++aindex) {
              const estateamount = parts[aindex].get(estates[eindex]._id.toString()) ?? 0;
              pentry.splits.push({
                accountnumber: fundraisingAccountNumbers[aindex]._id, credit: estateamount
              });
              if (refundable[aindex]) {
                rentry.splits.push({
                  accountnumber: fundraisingAccountNumbers[aindex]._id, debit: estateamount
                });
                totalrefund += estateamount;
              }
              totalestateamount += estateamount;
            }
            totalestateamount = Math.round(totalestateamount * 100) / 100;
            pentry.splits.splice(0, 0, { accountnumber: estatenumber._id, debit: totalestateamount });
            rentry.splits.splice(0, 0, { accountnumber: estatenumber._id, credit: Math.round(totalrefund * 100) / 100 });
            const raisingentry = await accounting.createEntry(fundraising.condo, fundraising.exercise, pentry);
            this.logger.info('Entry ' + raisingentry._id + ' created for fundraising ' + fundraising._id + '[' + sindex + ']');
            const refundentry = refundable.includes(true) ? await accounting.createEntry(fundraising.condo, fundraising.exercise, rentry) : undefined;
            fundraising.splits[sindex].entries.push({
              estate: estates[eindex]._id,
              accountingentries: [ raisingentry._id, ...(refundentry ? [ refundentry._id ] : []) ]
            });
          }
        }

        await fundraisings.updateSplits(fundraising.condo, fundraising._id, fundraising.splits);
      }
    }
  }

  getFundraising(condoid, fundraisingid) {
    return fundraisings.getById(id(condoid.toString()), id(fundraisingid.toString()));
  }

  getByAccountingEntry(condoid, entryid) {
    return fundraisings.getByAccountingEntry(id(condoid.toString()), id(entryid.toString())).then((fundraising) => {
      if (!fundraising) {
        return null;
      }
      const result = {
        fundraising: fundraising
      };
      fundraising.splits.forEach((split, index) => {
        const entry = split.entries.find(entry => entry.accountingentries.some(accountingentry => accountingentry.toString() === entryid.toString()));
        if (entry) {
          result.splitindex = index;
          result.entry = entry;
        }
      });
      return result;
    });
  }

  async updateFundraising(condoid, fundraisingid, fundraising) {
    this.checkAmounts(fundraising);
    delete fundraising._id;
    // The state has its own update, which charges the owners
    fundraising.state = 'draft';
    fundraising.condo = id(condoid.toString());
    if (fundraising.exercise) {
      fundraising.exercise = id(fundraising.exercise.toString());
    }
    if (fundraising.budgets) {
      for (let i = 0; i < fundraising.budgets.length; ++i) {
        fundraising.budgets[i] = id(fundraising.budgets[i].toString());
        if (!await this.container.get('budget').getBudget(condoid, fundraising.budgets[i])) {
          throw new InvalidRequestError('Unknown budget.');
        }
      }
    }
    if (fundraising.splits) {
      fundraising.splits.forEach(split => {
        split.entries = [];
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
    const res = await fundraisings.updateDraft(fundraising.condo, id(fundraisingid.toString()), fundraising);
    if (!res.matched) {
      throw new InvalidRequestError('Only a draft fundraising can be modified.');
    }
    return res;
  }

  async updateFundraisingState(condoid, fundraisingid, newstate) {
    this.logger.info('Updating fundraising state #' + fundraisingid + ' with state `' + newstate + '`');
    const result = await change(condoid, () => this.getFundraising(condoid, fundraisingid).then(async (fundraising) => {
      if (fundraising) {
        let oldstate = fundraising.state;
        if (newstate === 'published' && oldstate === 'draft') {
          this.checkAmounts(fundraising);
          for (const [index, budgetid] of fundraising.budgets.entries()) {
            const budget = await this.container.get('budget').getBudget(condoid, budgetid);
            if (budget?.type === 'worksfund') {
              for (const split of fundraising.splits) {
                if (split.amounts[index] > 0 && await suspended(condoid, split.requestdate)) {
                  throw new RuleError('fund_suspended', 'Contributions are suspended on the call date.');
                }
              }
            }
            if (budget?.finished) {
              throw new RuleError('works_finished', 'These works are finished.');
            }
          }
          for (const { division, estates } of await this.getDivisions(fundraising, await this.container.get('condominium').getAllEstates(condoid))) {
            this.container.get('accounting').checkEstateShares(division, estates);
          }
        }
        return fundraisings.updateState(id(condoid.toString()), id(fundraisingid.toString()), newstate).then((state) => {
          // Only a draft can change, and only one of simultaneous requests: the owners must not be charged twice
          if (!state.matched) {
            return state;
          }
          fundraising.state = newstate;
          return this.handleFundraisingStateChange(fundraising, oldstate).then(() => {
            return state;
          })
        });
      } else {
        this.logger.error('Cannot found fundraising #' + fundraisingid);
      }
    }));
    if (newstate === 'published' && result?.matched) {
      // Printing reads the committed entries through the website. Posting remains on schedule.
      result.delivery = await this.deliver(condoid, fundraisingid, 'due').catch(error => {
        this.logger.error(error);
        return { failures: 1 };
      });
    }
    return result;
  }

  /**
   * Remove the fundraising and its calls. The confirmed calls never change: with any of them, the fundraising stays with only these ones.
   */
  removeFundraising(condoid, fundraisingid) {
    return change(condoid, () => this.removeUnconfirmed(condoid, fundraisingid));
  }

  async removeUnconfirmed(condoid, fundraisingid) {
    const fundraising = await this.getFundraising(condoid, fundraisingid);
    if (!fundraising) {
      return { deleted: 0, kept: 0 };
    }
    this.logger.info('Removing fundraising #' + fundraisingid);

    const accounting = this.container.get('accounting');
    const calls = fundraising.splits.flatMap(split => split.entries);
    const getConfirmedCalls = async () => {
      const entries = await accounting.getEntriesByIds(condoid, calls.flatMap(call => call.accountingentries));
      const confirmed = new Set(entries.filter(entry => entry.state === 'confirmed').map(entry => entry._id.toString()));
      return calls.filter(call => call.accountingentries.some(entryid => confirmed.has(entryid.toString())));
    };
    const removeDrafts = (kept, index) => accounting.removeDraftEntries(
      condoid, calls.filter(call => !kept.includes(call)).flatMap(call => call.accountingentries.slice(index, index + 1))
    );
    // The job can confirm a call in the meantime: check again once the requests are removed, before their refunds
    await removeDrafts(await getConfirmedCalls(), 0);
    const kept = await getConfirmedCalls();
    await removeDrafts(kept, 1);

    if (kept.length > 0) {
      const splits = fundraising.splits
        .map(split => ({ ...split, entries: split.entries.filter(call => kept.includes(call)) }))
        .filter(split => split.entries.length > 0);
      await fundraisings.updateSplits(fundraising.condo, fundraising._id, splits);
      return { deleted: 0, kept: kept.length };
    }
    const { deleted } = await fundraisings.removeById(fundraising.condo, fundraising._id);
    return { deleted, kept: 0 };
  }

  /** Only the call of one estate, not confirmed yet, with its refund: nothing waits for it anymore. */
  async removeCall(condoid, entryid) {
    const fundraising = await fundraisings.getByAccountingEntry(id(condoid.toString()), entryid);
    const isRemoved = ({ accountingentries: ids }) => ids.some((item) => String(item) === String(entryid));
    const call = fundraising?.splits.flatMap(({ entries }) => entries).find(isRemoved);
    const result = await this.container.get('accounting').removeDraftEntries(condoid, call?.accountingentries || [entryid]);
    if (call) {
      // An empty part stays: the documents of the other ones have its position
      const splits = fundraising.splits.map((split) => ({ ...split, entries: split.entries.filter((item) => !isRemoved(item)) }));
      await (splits.some(({ entries }) => entries.length > 0) ? fundraisings.updateSplits(fundraising.condo, fundraising._id, splits) : fundraisings.removeById(fundraising.condo, fundraising._id));
    }
    return result;
  }

  /** The document of a call was removed. */
  forgetDocument(condoid, docid) {
    return fundraisings.unsetDocument(id(condoid.toString()), id(docid.toString()));
  }

  /** The documents are created for the owner of the association, in its language. */
  async getManagerUser(condo) {
    const hoa = await this.container.get('hoa').getById(condo.hoa);
    return { ...await this.container.get('user').getById(hoa.owner), language: await this.container.get('hoa').getLanguage(condo) };
  }

  getCallLabel(fundraising, splitindex) {
    return [fundraising.label, (splitindex + 1) + '/' + fundraising.splits.length].filter(Boolean).join(' ');
  }

  /**
   * Confirm the calls which reached their request date and generate their documents. Returns the number of the documents which failed: they are made
   * by the next run. The owners are notified of their own document, and the managers only once by call.
   */
  async confirmDueCalls() {
    const accounting = this.container.get('accounting');
    let failures = 0;
    for (const entry of await accounting.getAllEntries(undefined, new Date(), 'draft', 'fundraising')) {
      try {
        if ((await this.container.get('condominium').getById(entry.condo))?.archived) {
          continue;
        }
        const call = await this.getByAccountingEntry(entry.condo, entry._id);
        if (call?.entry) {
          // Written first: whatever happens then, the document is not forgotten
          await fundraisings.setPending(entry.condo, call.fundraising._id, entry._id);
        } else {
          this.logger.warn('Cannot found the fundraising of accounting entry #' + entry._id);
        }
        // Already done by another process
        if ((await accounting.updateEntryState(entry.condo, entry._id, 'confirmed')).matched && call?.entry) {
          await this.recordForOwner(call, entry).catch((error) => this.logger.error(error));
        }
      } catch (error) {
        this.logger.error(error);
        failures++;
      }
    }
    return failures + await this.generatePendingDocuments();
  }

  async generatePendingDocuments() {
    let failures = 0;
    for (const fundraising of await fundraisings.getAllPending()) {
      if ((await this.container.get('condominium').getById(fundraising.condo))?.archived !== undefined) {
        continue;
      }
      const result = await this.deliver(fundraising.condo, fundraising._id, 'pending');
      failures += result.failures;
    }
    return failures;
  }

  // Re-read under a shared lock, including when a job raced with publication or a manual send.
  deliver(condoid, fundraisingid, mode, index) {
    return runAlone('call-delivery:' + fundraisingid, async () => {
      const fundraising = await this.getFundraising(condoid, fundraisingid);
      if (fundraising?.state !== 'published' || (mode === 'manual' && (!Number.isInteger(index) || !fundraising.splits[index]))) {
        if (mode === 'pending') return { failures: 0 };
        throw new InvalidRequestError('A published call and a valid instalment are required.');
      }
      const today = new Date();
      today.setUTCHours(23, 59, 59, 999);
      let failures = 0;
      let created = 0;
      for (const [splitindex, { entries }] of fundraising.splits.entries()) {
        let made = 0;
        const split = fundraising.splits[splitindex];
        if (mode === 'manual' && index !== splitindex) continue;
        if (mode === 'due' && split.requestdate > today) continue;
        const pending = entries.filter(entry => !entry.sentAt && !entry.document && (mode !== 'pending' || entry.pending));
        if (!pending.length) continue;
        try {
          const rows = await this.container.get('estate').selection(fundraising.condo, pending.map(entry => String(entry.estate)));
          const byId = new Map(rows.map(row => [String(row._id), row]));
          const confirmed = mode === 'pending' && new Set((await getByIds(fundraising.condo, pending.map(entry => entry.accountingentries[0])))
            .filter(entry => entry.state === 'confirmed').map(entry => String(entry._id)));
          const batches = new Map();
          for (const entry of pending) {
            if (confirmed && !confirmed.has(String(entry.accountingentries[0]))) continue;
            const key = holdingKey(byId.get(String(entry.estate))) || String(entry.estate);
            if (!batches.has(key)) batches.set(key, []);
            batches.get(key).push(entry);
          }
          for (const batch of batches.values()) {
            try {
              await this.generateFundraisingDocument(fundraising, splitindex, batch);
              made++;
              created++;
            } catch (error) {
              this.logger.error(error);
              failures++;
            }
          }
        } catch (error) {
          this.logger.error(error);
          failures++;
        }
        if (made > 0 && !entries.some(entry => entry.sentAt || entry.document)) {
          await this.notifyManagers(fundraising, splitindex).catch((error) => this.logger.error(error));
        }
      }
      return { created, failures };
    });
  }

  /** The estate can belong to an SCI managed here: the call is one of its expenses. */
  async recordForOwner({ fundraising, splitindex, entry }, accountingentry) {
    const estate = await this.container.get('estate').getById(fundraising.condo, entry.estate);
    if (estate) {
      const amount = accountingentry.splits.reduce((sum, { debit }) => sum + (debit || 0), 0);
      await this.container.get('sci').recordCondominiumCall(estate, { entry: accountingentry._id, label: this.getCallLabel(fundraising, splitindex), date: accountingentry.date, amount });
    }
  }

  async notifyManagers(fundraising, splitindex) {
    const condominium = this.container.get('condominium');
    const managers = await condominium.getManagers(await condominium.getById(fundraising.condo));
    return this.container.get('notification').pushNotificationToUsers(managers, {
      title: 'notif.newcall',
      description: 'notif.newcall_descr',
      condo: fundraising.condo,
      icon: 'file-document-multiple',
      category: 'document',
      label: this.getCallLabel(fundraising, splitindex),
      route: '/condominium/' + fundraising.condo + '/fundraising/' + fundraising._id
    });
  }

  async generateFundraisingDocument(fundraising, splitindex, entry) {
    const entries = [entry].flat();
    const ids = entries.map(item => String(item.estate));
    const service = this.container.get('estate');
    const before = await service.selection(fundraising.condo, ids);
    const key = holdingKey(before[0]);
    if (ids.length > 1 && (!key || before.some(row => holdingKey(row) !== key))) throw new Error('Different owners for a call.');
    const parameters = {
      condoid: fundraising.condo,
      fundraisingid: fundraising._id,
      estateid: ids.join(','),
      splitindex
    };
    const documents = this.container.get('document');
    const condo = await this.container.get('condominium').getById(fundraising.condo);
    const user = await this.getManagerUser(condo);
    const doc = await documents.generatePDF(fundraising.condo, 'fundraising', parameters, user);
    // Never share a PDF assembled across a change of ownership.
    const rows = await service.selection(fundraising.condo, ids);
    if (rows.some(row => holdingKey(row) !== key)) throw new Error('Ownership changed while printing.');
    const forusers = getPeople(rows[0].owners?.findLast(item => isCurrentOwner(item))).filter(person => person.user).map(person => person.user);
    const nums = rows.map(row => row.num).sort((a, b) => a - b).join(', ');
    return documents.create(fundraising.condo, doc._id, {
      name: this.getCallLabel(fundraising, splitindex) + ' - ' + getTexts(user).estate + ' ' + nums,
      filetype: doc.filetype,
      category: 'fundraisings',
      forusers
    }, async () => {
      const result = await fundraisings.setDocument(fundraising.condo, fundraising._id, entries.map(item => item.accountingentries[0]), doc._id);
      if (!result.matched) throw new Error('Call removed or already sent.');
    });
  }
}
