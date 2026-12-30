import db from '../db/connection.js';
import * as voted from '../db/votedbudgets.js';
import { contracts } from '../db/management.js';
import { getContractDates } from './SupplierService.js';
import { governance } from './GovernanceService.js';
import { addDays, getToday, toDay } from './scirules.js';
import { roundAmount } from './AccountingService.js';

const iso = date => date.toISOString().slice(0, 10);
const sum = values => roundAmount(values.reduce((a, b) => a + b, 0));

async function finances(container, condo) {
  const accounting = container.get('accounting');
  const exercise = await accounting.getCurrentExercise(condo._id);
  if (!exercise) return {};
  const result = { exercise: exercise._id, from: iso(exercise.fromdate), to: iso(exercise.todate) };
  const number = await accounting.findAccountingNumber(condo.region, 'financial', '512-01', condo._id);
  if (number) {
    const account = await accounting.getAccountByAccountingNumber(condo._id, exercise._id, number._id);
    result.cash = -account.balance.current;
    result.account = account._id;
  }
  const vote = (await voted.getAll(condo._id)).find(v => v.year === exercise.todate.getUTCFullYear());
  if (vote?.lines.length) {
    const closing = container.get('closing');
    const data = await closing.movementData(condo, exercise);
    const current = closing.getMovements(data, exercise).filter(m => m.nclass === 'expense' && !closing.isWorks(data, m));
    result.budget = sum(vote.lines.map(l => l.amount));
    result.spent = sum(current.map(m => m.amount));
  }
  return result;
}

// Only aggregates leave the building. Keep the counts so portfolio ratios and averages are weighted.
export async function indicators(container, condo, financialOnly = false) {
  if (condo.type === 'sci') return null;
  const today = getToday();
  const limit = addDays(today, 90);
  const scope = { condo: condo._id };
  const accounts = await container.get('late').getArrears(condo, today);
  const financesData = await finances(container, condo);
  const { budget, spent, exercise } = financesData;
  const financial = {
    id: condo._id, currency: condo.unit_money === 'dollar' ? 'USD' : 'EUR', budget, spent, exercise,
    lots: accounts.length, lateLots: accounts.filter(a => a.late > 0).length, due: sum(accounts.map(a => a.due)), arrears: sum(accounts.map(a => a.late))
  };
  if (financialOnly) return financial;
  const matters = await db.get('matters').find({ ...scope, type: 'incident', state: 'done' }, { projection: { 'events.state': 1, 'events.date': 1 } });
  const durations = [];
  for (const { events } of matters) {
    const end = events.findLast(e => e.state === 'done')?.date;
    const start = events[0]?.date;
    if (start && end >= start && toDay(end) >= addDays(today, -364) && toDay(end) <= today) durations.push(end - start);
  }
  const deadlines = [];
  for (const contract of await contracts.getAll(condo._id)) {
    const { end, cancelbefore, over } = getContractDates(contract, today);
    const date = cancelbefore || end;
    if (!over && date && date <= limit) deadlines.push({ type: cancelbefore ? 'notice' : 'contract', label: contract.label, date: iso(date) });
  }
  const mandates = await db.get('officerecords').find({ ...scope, kind: 'mandate', date: { $lte: iso(today) } });
  const mandate = mandates.find(m => (m.termination || m.end) >= iso(today));
  const manager = mandate || (await governance(condo._id)).current.find(m => m.type === 'manager');
  const end = manager?.termination || manager?.end;
  if (end && end >= iso(today) && end <= iso(limit)) deadlines.push({ type: 'mandate', ...(mandate && { office: condo.hoa, key: mandate._id }), label: manager.title || manager.name, date: end });
  return {
    ...financial, name: condo.name, ...financesData,
    reviews: condo.invoiceReviews ? await db.get('expenseReviews').count({ ...scope, state: { $in: ['pending', 'endorsed'] } }) : 0,
    meetings: await db.get('assemblies').count({ ...scope, state: 'draft' }),
    resolved: durations.length, days: durations.reduce((a, b) => a + b, 0) / 86400000,
    deadlines: deadlines.sort((a, b) => a.date.localeCompare(b.date))
  };
}
