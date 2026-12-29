import * as fundraisings from '../db/fundraisings.js';
import { getByIds } from '../db/accountingentries.js';
import { roundAmount } from './AccountingService.js';

const sum = list => roundAmount(list.reduce((a, b) => a + b, 0));

// A published split references the actual call first, then an optional closing entry.
// Only the first entry belongs to the collection schedule.
export async function callSchedule(container, data, selected) {
  const budgets = new Map(data.budgets.map(b => [String(b._id), b]));
  const calls = (await fundraisings.getAll(data.condo._id)).filter(call => selected
    ? String(call._id) === selected
    : call.budgets.some(key => budgets.get(String(key))?.type === 'worksfund'));
  const entries = new Map(data.entries.map(entry => [String(entry._id), entry]));
  const ids = calls.flatMap(call => call.splits.flatMap(split => split.entries.map(row => row.accountingentries[0])))
    .filter(key => key && !entries.has(String(key)));
  if (ids.length) {
    for (const entry of await getByIds(data.condo._id, ids)) entries.set(String(entry._id), entry);
  }
  const summaries = [];
  const sentBeforePosting = new Map();
  let detail;
  for (const call of calls) {
    const chosen = String(call._id) === selected;
    const items = call.budgets.map(value => budgets.get(String(value)));
    const dates = [];
    const amounts = new Map();
    const add = (estate, index, planned, called) => {
      const key = String(estate) + ':' + index;
      const row = amounts.get(key) || { estate, index, planned: 0, called: 0 };
      row.planned = roundAmount(row.planned + planned);
      row.called = roundAmount(row.called + called);
      amounts.set(key, row);
    };
    // A draft has no entries yet. Preview using the same rounding and keys as publication.
    let preview = [], incomplete = false;
    if (chosen && call.state === 'draft') {
      try {
        const divisions = await container.get('fundraising').getDivisions(call, data.estates);
        for (const part of divisions) container.get('accounting').checkEstateShares(part.division, part.estates);
        preview = divisions;
      } catch (error) {
        if (![400, 422].includes(error.status)) throw error;
        incomplete = true;
      }
    }
    for (const split of call.splits) {
      for (const [index, budget] of items.entries()) {
        const row = { date: split.requestdate, due: split.duedate, budget: budget?.label, index, type: budget?.type, planned: 0, called: 0 };
        if (call.state === 'published') {
          for (const part of split.entries) {
            const entry = entries.get(String(part.accountingentries[0]));
            if (!entry || entry.reversedby || entry.state === 'canceled') continue;
            const amount = entry.splits[index + 1]?.credit || 0;
            const issued = part.sentAt || part.document || entry.state === 'confirmed';
            const planned = issued ? 0 : amount;
            const called = issued ? amount : 0;
            if (!chosen && called && budget?.type === 'worksfund' && entry.state !== 'confirmed') {
              const lot = String(part.estate);
              sentBeforePosting.set(lot, roundAmount((sentBeforePosting.get(lot) || 0) + called));
            }
            row.planned += planned;
            row.called += called;
            if (chosen) add(part.estate, index, planned, called);
          }
          row.planned = roundAmount(row.planned);
          row.called = roundAmount(row.called);
        } else if (call.state === 'draft') {
          row.planned = split.amounts[index] || 0;
          if (preview[index]?.estates.length) {
            for (const [estate, amount] of container.get('fundraising').getEstateAmounts(row.planned, preview[index])) add(estate, index, amount, 0);
          }
        }
        dates.push(row);
      }
    }
    const fund = dates.filter(row => row.type === 'worksfund');
    const summary = { _id: call._id, label: call.label, state: call.state, planned: sum(dates.map(row => row.planned)),
      called: sum(dates.map(row => row.called)), fundPlanned: sum(fund.map(row => row.planned)), fundCalled: sum(fund.map(row => row.called)) };
    if (fund.length) summaries.push(summary);
    if (chosen) detail = { ...summary, dates, incomplete, amounts: [...amounts.values()] };
  }
  return { summaries: summaries.reverse(), detail, sentBeforePosting };
}
