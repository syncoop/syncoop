import { callSchedule } from './callledger.js';
import db, { id } from '../db/connection.js';
import { bankaccounts, statements } from '../db/bank.js';
import { roundAmount } from './AccountingService.js';
import { getResults } from './AssemblyService.js';
import { InvalidRequestError } from './errors.js';
import { change } from './lock.js';
import { getToday, toDay } from './scirules.js';

const records = db.get('worksfundrecords');
records.createIndex({ condo: 1, key: 1 }, { unique: true });
const same = (a, b) => String(a) === String(b);
const total = values => roundAmount(values.reduce((sum, value) => sum + value, 0));
const check = ok => { if (!ok) throw new InvalidRequestError('Invalid works fund record.'); };
const objectId = value => {
  check(typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value));
  return id(value);
};

export function suspended(condo, date = getToday()) {
  const day = toDay(date);
  return records.findOne({ condo: id(condo), type: 'pause', from: { $lte: day }, until: { $gte: day } });
}

export async function resolutions(condo, includeText = false) {
  const meetings = await db.get('assemblies').find({ condo, state: 'closed' }, { sort: { date: -1 } });
  return meetings.flatMap(meeting => {
    const adopted = new Set(getResults(meeting).items.filter(item => item.adopted).map(item => String(item.agendaitem)));
    return meeting.agenda.filter(item => adopted.has(String(item._id))).map(item => ({
      _id: item._id, meeting: meeting._id, date: meeting.date, label: meeting.label + ' · ' + item.label, ...(includeText && { condo: meeting.condo, description: item.description, mention: item.mention })
    }));
  });
}

// Read confirmed entries only. Settlement of a general owner balance does not identify a fund contribution.
export async function ledger(container, condo, selected) {
  const closing = container.get('closing');
  const data = await closing.load(condo);
  if (selected !== undefined) objectId(selected);
  const { summaries, detail, sentBeforePosting } = await callSchedule(container, data, selected);
  if (selected && !detail) return null;
  const saved = new Map((await records.find({ condo: condo._id })).map(row => [row.key, row]));
  const assigned = new Map();
  for (const record of saved.values()) {
    if (record.type !== 'receipt') continue;
    const source = record.source || record.key;
    const list = assigned.get(source) || [];
    list.push(record);
    assigned.set(source, list);
  }
  const accounts = (await bankaccounts.getAll(condo._id)).map(({ _id, label, number }) => ({ _id, label, number }));
  const account = accounts.find(item => same(item._id, saved.get('account')?.account));
  const lots = new Map(data.estates.map(({ _id, num }) => [String(_id), { _id, num, called: 0, received: 0, used: 0 }]));
  if (detail) {
    for (const lot of lots.values()) lot.planned = 0;
    for (const part of detail.amounts) {
      const lot = lots.get(String(part.estate));
      if (!lot) continue;
      lot.planned = roundAmount(lot.planned + part.planned);
      lot.called = roundAmount(lot.called + part.called);
    }
  }
  const movements = [], receipts = [], interest = [];
  const funding = new Map(data.fundings.filter(item => item.type === 'worksfund').map(item => [String(item._id), item]));
  const decisions = detail ? [] : await resolutions(condo._id);
  const code = split => data.number(split.accountnumber).code;
  for (const entry of data.entries) {
    if (entry.type === 'opening' && !same(entry.exercise, data.exercises[0]?._id)) continue;
    const { _id, label, date, splits } = entry;
    const amount = total(splits.filter(line => code(line) === '105').map(line => (line.credit || 0) - (line.debit || 0)));
    const canceled = !!(entry.reversal || entry.reversedby);
    if (!detail && amount) {
      const row = { _id, label, date, amount, canceled };
      movements.push(row);
      if (!canceled && entry.type === 'fundraising') {
        const owner = splits.find(line => line.debit && code(line).startsWith('450'));
        const lot = owner && lots.get(String(data.number(owner.accountnumber).estate));
        if (lot) {
          lot.called = roundAmount(lot.called + amount);
          row.lot = lot.num;
        }
      }
      const use = funding.get(String(entry.funding));
      if (!canceled && use && amount < 0) {
        row.funding = use._id;
        row.decision = saved.get('use:' + use._id)?.decision;
        for (const part of closing.divideFunding(use, -amount)) {
          const lot = lots.get(String(part.estate));
          if (lot) lot.used = roundAmount(lot.used + part.amount);
        }
      }
    }
    if (canceled || ['opening', 'closing', 'transfer'].includes(entry.type)) continue;
    const incoming = total(splits.filter(line => code(line).startsWith('51')).map(line => (line.debit || 0) - (line.credit || 0)));
    if (incoming <= 0) continue;
    for (const [index, split] of splits.entries()) {
      if (!split.credit || !code(split).startsWith('450')) continue;
      const lot = lots.get(String(data.number(split.accountnumber).estate));
      if (!lot) continue;
      const source = 'receipt:' + _id + ':' + index;
      const allocations = assigned.get(source) || [];
      const allocated = total(allocations.map(row => row.amount));
      const parts = detail ? detail.amounts.filter(part => same(part.estate, lot._id) && part.called > 0) : [null];
      for (const part of parts) {
        const key = part ? source + ':' + selected + ':' + part.index : source;
        const budget = part && detail.dates[part.index];
        const assignedAmount = saved.get(key)?.amount || 0;
        const received = part ? assignedAmount : total(allocations.filter(row => !row.source || row.fund).map(row => row.amount));
        receipts.push({ key, source, entry: _id, date, label, lot: lot.num, amount: split.credit, incoming, received, allocated,
          assignedAmount, available: roundAmount(split.credit - allocated + assignedAmount),
          ...(part && { budget: budget.budget, fund: budget.type === 'worksfund', limit: part.called, index: part.index }) });
        lot.received = roundAmount(lot.received + received);
      }
    }
    if (detail) continue;
    const bank = accounts.find(item => splits.some(line => line.debit && same(line.accountnumber, item.number)));
    const gain = total(splits.filter(line => code(line) === '105' || code(line).startsWith('76')).map(line => line.credit || 0));
    if (bank && gain > 0) {
      const key = 'interest:' + _id;
      if (same(bank._id, account?._id) || saved.has(key)) {
        interest.push({ key, label, date, bank: bank.label, amount: Math.min(gain, incoming), selected: saved.has(key) });
      }
    }
  }
  // Early delivery changes collection tracking, while net shares still reconcile with account 105.
  const rows = [...lots.values()].map(lot => {
    const called = roundAmount(lot.called + (sentBeforePosting.get(String(lot._id)) || 0));
    return { ...lot, called, net: roundAmount(lot.called - lot.used), remaining: roundAmount(called - lot.received) };
  });
  if (detail) {
    const received = total(rows.map(row => row.received));
    const byBudget = new Map();
    for (const row of receipts) {
      const key = row.lot + ':' + row.index;
      byBudget.set(key, roundAmount((byBudget.get(key) || 0) + row.received));
    }
    for (const row of receipts) {
      const remaining = row.limit - byBudget.get(row.lot + ':' + row.index);
      row.available = Math.max(0, Math.min(row.available, roundAmount(remaining + row.received)));
    }
    const { amounts, ...summary } = detail;
    return { ...summary, received, remaining: roundAmount(detail.called - received), lots: rows.filter(row => row.planned || row.called), receipts };
  }
  const balance = await container.get('funding').getWorksFund(condo._id);
  let reconciliation;
  if (account) {
    const [last] = await statements.getAll(condo._id, { account: account._id }, { date: -1 });
    const books = await container.get('bank').getBookBalance(condo, account, last?.date || getToday());
    reconciliation = { books, ...(last && { date: last.date, bank: last.balance, difference: roundAmount(last.balance - books) }) };
  }
  const called = total(rows.map(lot => lot.called));
  const received = total(rows.map(lot => lot.received));
  return {
    calls: summaries, balance, planned: total(summaries.map(call => call.fundPlanned)),
    called, received, remaining: roundAmount(called - received),
    used: total(rows.map(lot => lot.used)), unallocated: roundAmount(balance - total(rows.map(lot => lot.net))),
    earnings: total(interest.filter(item => item.selected).map(item => item.amount)),
    account: account?._id, accounts, reconciliation, lots: rows, receipts, interest, decisions,
    movements: movements.sort((a, b) => b.date - a.date), pauses: [...saved.values()].filter(item => item.type === 'pause')
  };
}

export function updateFund(container, condo, body) {
  return change(condo._id, async () => {
    const { type } = body;
    check(body.call === undefined || type === 'receipt');
    const data = await ledger(container, condo, body.call);
    check(data);
    let key, values;
    if (type === 'account') {
      key = type;
      if (body.account) {
        check(data.accounts.some(item => same(item._id, body.account)));
        values = { account: objectId(body.account) };
      }
    } else if (type === 'receipt') {
      const item = data.receipts.find(row => row.key === body.key);
      const amount = body.amount;
      check(item && Number.isFinite(amount) && amount >= 0 && roundAmount(amount) === amount && amount <= item.available);
      // Enforce the cash limit across all calls and lots, including direct allocations to 105.
      const existing = await records.find({ condo: condo._id, type: 'receipt', key: { $regex: '^receipt:' + item.entry + ':' } });
      check(roundAmount(total(existing.filter(row => row.key !== item.key).map(row => row.amount)) + amount) <= item.incoming);
      key = item.key;
      if (amount) values = { amount, ...(body.call && { source: item.source, fund: item.fund }) };
    } else if (type === 'interest') {
      check(data.interest.some(row => row.key === body.key) && typeof body.selected === 'boolean');
      key = body.key;
      if (body.selected) values = {};
    } else {
      const decision = data.decisions.find(item => same(item._id, body.decision));
      if (type === 'use') {
        check(data.movements.some(item => item.funding && same(item.funding, body.funding)));
        key = 'use:' + objectId(body.funding);
        if (body.decision) {
          check(decision);
          values = { decision };
        }
      } else {
        check(type === 'pause' && decision);
        const day = value => {
          check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value);
          return toDay(value);
        };
        const from = day(body.from), until = day(body.until);
        check(from <= until && from >= toDay(decision.date));
        key = 'pause:' + decision._id;
        check(!data.pauses.some(row => row.key !== key && row.from <= until && row.until >= from));
        values = { from, until, decision };
      }
    }
    const filter = { condo: condo._id, key };
    if (values) await records.update(filter, { $set: { ...values, type } }, { upsert: true });
    else await records.remove(filter);
    return { updated: true };
  });
}
