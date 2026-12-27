import { latefees, reminders } from '../db/management.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getHalfYear, getNextHalfYear, isPeriod, isRate } from './legalrates.js';
import { settle } from './LateService.js';
import { change, runAlone } from './lock.js';
import { addDays, countDays, getToday, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const latest = (...dates) => new Date(Math.max(...dates.filter(Boolean).map((date) => toDay(date).getTime())));
const formatShort = (date) => date.toLocaleDateString('fr-FR', { timeZone: 'UTC' });

/**
 * Interest of what was claimed by a formal notice, until it is paid. Each amount counts since the first notice which came after its due date,
 * and not before `from`. The interest does not produce interest: the lines with `fee` only use the payments.
 * The rate is the given one, or the one of each half-year. A period without known rate has none, and is in `missing`.
 */
export function getInterest({ lines, payments, notices, from, to, rate, rates }) {
  const days = notices.map((date) => getToday(date)).sort((a, b) => a - b);
  const claimed = lines.map((line) => {
    const notice = days.find((day) => day > toDay(line.duedate));
    return { ...line, start: notice && !line.fee ? latest(notice, from) : undefined };
  });
  const end = toDay(to);
  const starts = claimed.map(({ start }) => start).filter((start) => start && start < end);
  const segments = [];
  const missing = new Set();
  if (starts.length === 0) {
    return { segments, missing: [], amount: 0 };
  }
  const first = new Date(Math.min(...starts));
  const changes = [...starts, ...payments.map(({ date }) => toDay(date)), end];
  for (let day = getNextHalfYear(first); day < end; day = getNextHalfYear(day)) {
    changes.push(day);
  }
  const limits = [...new Set(changes.map((day) => day.getTime()))].filter((day) => day >= first.getTime() && day <= end.getTime()).sort((a, b) => a - b);
  for (const [index, time] of limits.slice(0, -1).entries()) {
    const day = new Date(time);
    const until = new Date(limits[index + 1]);
    const paid = sum(payments.filter(({ date }) => toDay(date) <= day).map(({ amount }) => amount));
    const base = sum(settle(claimed, paid).filter(({ start }) => start && start <= day).map(({ remaining }) => remaining));
    if (base <= 0) {
      continue;
    }
    const half = getHalfYear(day);
    const applied = rate ?? rates[half];
    if (applied === undefined) {
      missing.add(half);
    }
    const count = countDays(day, until) - 1;
    const previous = segments.at(-1);
    if (previous && previous.base === base && previous.rate === applied && previous.half === half && previous.to.getTime() === time) {
      Object.assign(previous, { to: until, days: previous.days + count });
    } else {
      segments.push({ from: day, to: until, days: count, base, rate: applied, half });
    }
  }
  const list = segments.map(({ half, ...segment }) => ({ ...segment, amount: roundAmount(segment.base * (segment.rate || 0) / 100 * segment.days / 365) }));
  return { segments: list, missing: [...missing], amount: sum(list.map(({ amount }) => amount)) };
}

/**
 * Interest and recovery costs of a late co-owner or tenant. Nothing is charged by itself: a manager checks the amount, then adds it to what
 * the person owes. The formal notice always comes first.
 */
export default class LateFeeService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid, target = undefined) {
    return latefees.getAll(condoid, target ? { target: sci.toId(target) } : {}, { date: -1, _id: -1 });
  }

  /** What the law allows. A tenant of a dwelling never pays penalties or recovery costs: law of July 6th, 1989, article 4. */
  async getRights(condo, target) {
    if (condo.type !== 'sci') {
      return { cost: true, rate: false };
    }
    const lease = await sci.leases.getById(condo._id, sci.toId(target));
    const property = lease && await sci.properties.getById(condo._id, lease.property);
    const free = !!property && property.type !== 'dwelling';
    return { cost: free, rate: free };
  }

  /** The account with the formal notices of the person who pays it now. */
  async getContext(condo, target) {
    const [account] = await this.container.get('late').getAccounts(condo, target);
    if (!account) {
      return null;
    }
    if (!account.payer) {
      throw new InvalidRequestError('Nobody pays for this estate.');
    }
    const isPayer = ({ payer }) => payer === account.payer;
    const notices = (await reminders.getAll(condo._id, { target: account.target, kind: 'formal' }, { date: 1 })).filter(isPayer).map(({ date }) => date);
    if (notices.length === 0) {
      throw new RuleError('fee_notice', 'A formal notice comes first.');
    }
    const fees = (await this.getAll(condo._id, account.target)).filter(isPayer);
    return { account, notices, fees, rights: await this.getRights(condo, target) };
  }

  /** The confirmed rates, and the other ones which can already be used: given before by a manager, or found on service-public.fr. */
  async getRates(condoid) {
    const legalrate = this.container.get('legalrate');
    const given = (await latefees.getAll(condoid, { rates: { $exists: true } }, { date: 1 })).map(({ rates }) => rates);
    const confirmed = await legalrate.getRates();
    const others = Object.entries(Object.assign({}, ...given, await legalrate.getProposed())).filter(([half]) => confirmed[half] === undefined);
    return { confirmed, unconfirmed: Object.fromEntries(others) };
  }

  /** Whether an interest used a legal rate which is still not confirmed, or whose confirmed value is another one now. */
  getRateState({ segments = [], agreed }, confirmed) {
    const entries = agreed ? [] : segments.map(({ from, rate }) => [getHalfYear(from), rate]);
    if (entries.some(([half, rate]) => confirmed[half] !== undefined && confirmed[half] !== rate)) {
      return 'changed';
    }
    return entries.some(([half]) => confirmed[half] === undefined) ? 'unconfirmed' : undefined;
  }

  readRates(values = {}) {
    const entries = Object.entries(values ?? {}).filter(([, value]) => value !== undefined && value !== null && value !== '').map(([half, value]) => [half, Number(value)]);
    if (entries.some(([half, value]) => !isPeriod(half) || !isRate(value))) {
      throw new InvalidRequestError('The rate is not valid.');
    }
    return Object.fromEntries(entries);
  }

  calculate({ account, notices, fees, rights }, { confirmed, unconfirmed }, { from, to, rate, rates } = {}) {
    const today = getToday();
    const end = to ? toDay(to) : today;
    if (Number.isNaN(end.getTime()) || end > today || (from && Number.isNaN(toDay(from).getTime()))) {
      throw new InvalidRequestError('The dates are not valid.');
    }
    const agreed = rate === undefined || rate === null || rate === '' ? undefined : Number(rate);
    if (agreed !== undefined && (!rights.rate || !isRate(agreed))) {
      throw new InvalidRequestError('The rate is not valid.');
    }
    // Never twice for the same days
    const last = fees.filter(({ kind }) => kind === 'interest').map((fee) => fee.to);
    const start = [from, ...last].filter(Boolean);
    const given = this.readRates(rates);
    const result = getInterest({ lines: account.all, payments: account.payments, notices, from: start.length > 0 ? latest(...start) : undefined, to: end, rate: agreed, rates: { ...unconfirmed, ...given, ...confirmed } });
    // The rates to check once they are confirmed
    const used = agreed === undefined ? result.segments.map((segment) => [getHalfYear(segment.from), segment.rate]).filter(([half, value]) => value !== undefined && confirmed[half] === undefined) : [];
    return { ...result, from: result.segments[0]?.from, to: end, used: Object.fromEntries(used), agreed: agreed !== undefined };
  }

  /** What could be charged now, with its details. */
  async getProposal(condo, target, values) {
    const context = await this.getContext(condo, target);
    if (!context) {
      return null;
    }
    const known = await this.getRates(condo._id);
    const { used, agreed, ...interest } = this.calculate(context, known, values);
    // With an end, it is the last step before charging it
    if (values?.to) {
      this.checkInterest(interest);
    }
    const segments = interest.segments.map((segment) => ({ ...segment, unconfirmed: used[getHalfYear(segment.from)] !== undefined }));
    return { ...interest, segments, rates: known.confirmed, proposed: known.unconfirmed, rights: context.rights, notice: context.notices[0] };
  }

  checkInterest({ missing, amount }) {
    if (missing.length > 0) {
      throw Object.assign(new RuleError('fee_rate', 'The legal rate is not known: ' + missing.join(', ')), { details: { periods: missing.join(', ') } });
    }
    if (!(amount > 0)) {
      throw new RuleError('fee_none', 'There is no interest for this period.');
    }
  }

  /** `expected` is the amount of the interest that the manager checked: it can change with a payment or a rate recorded meanwhile. */
  async create(condo, target, { kind, label, amount, expected, ...values }) {
    if (!['interest', 'cost'].includes(kind)) {
      throw new InvalidRequestError('Unknown kind of fee.');
    }
    return runAlone('late' + condo._id, () => change(condo._id, async () => {
      const context = await this.getContext(condo, target);
      if (!context) {
        return null;
      }
      const { account, rights } = context;
      const fee = { condo: condo._id, target: account.target, payer: account.payer, kind, date: getToday() };
      if (kind === 'interest') {
        const { segments, missing, used, agreed, from, to, amount: total } = this.calculate(context, await this.getRates(condo._id), values);
        this.checkInterest({ missing, amount: total });
        if (expected !== undefined && Number(expected) !== total) {
          throw new RuleError('fee_changed', 'The amount is not the same anymore.');
        }
        Object.assign(fee, { amount: total, from, to, segments, ...(agreed && { agreed }), ...(Object.keys(used).length > 0 && { rates: used }) });
        fee.label = 'Intérêts de retard du ' + formatShort(from) + ' au ' + formatShort(to);
      } else {
        if (!rights.cost) {
          throw new RuleError('fee_dwelling', 'The tenant of a dwelling does not pay the recovery costs.');
        }
        Object.assign(fee, { amount: roundAmount(Number(amount)), label: String(label ?? '').trim() && 'Frais de recouvrement - ' + String(label).trim() });
        if (!fee.label || !(fee.amount > 0)) {
          throw new InvalidRequestError('The label and the amount are required.');
        }
      }
      this.logger.info('Charging late fees on #' + account.target);
      return latefees.create({ ...fee, ...await this.write(condo, account, fee) });
    }));
  }

  /** In the account of the owner, or in the one of `payer` after a sale, or among the calls of the lease. */
  async write(condo, account, { label, amount, date }, payer = undefined) {
    if (condo.type === 'sci') {
      const { _id } = await this.container.get('rental').createFee(await sci.leases.getById(condo._id, account.target), { label, amount, date });
      return { call: _id };
    }
    const accounting = this.container.get('accounting');
    const exercise = await this.container.get('funding').findExercise(condo._id, date);
    const owner = payer || await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condo._id, account.target);
    // The account of the interest due by the co-owners
    const income = await accounting.findAccountingNumber(condo.region, 'income', '714');
    const entry = await accounting.createEntry(condo._id, exercise._id, { label, date, linked: true, splits: [{ accountnumber: owner._id, debit: amount }, { accountnumber: income._id, credit: amount }] });
    return { entry: entry._id };
  }

  /** Charged by mistake, or given up. Only the last interest can go: the next ones start from its end. */
  async remove(condo, feeid) {
    return runAlone('late' + condo._id, () => change(condo._id, async () => {
      const fee = await latefees.getById(condo._id, sci.toId(feeid));
      if (!fee) {
        return null;
      }
      if (fee.kind === 'interest' && (await this.getAll(condo._id, fee.target)).some((other) => other.kind === 'interest' && other.payer === fee.payer && other.to > fee.to)) {
        throw new RuleError('fee_last', 'Remove the last interest first.');
      }
      if (!fee.call && await this.isSeparated(condo, fee)) {
        throw new RuleError('fee_separated', 'The estate was sold, and the account of the seller was separated.');
      }
      if (fee.call) {
        await this.container.get('rental').removeFee(condo._id, fee.call);
      } else {
        await this.container.get('accounting').removeEntries(condo._id, [fee.entry]);
      }
      return latefees.remove(condo._id, { _id: fee._id });
    }));
  }

  /** After a sale with separated accounts, the account of the estate is the one of the buyer. */
  async isSeparated(condo, { target, payer }) {
    const estate = await this.container.get('estate').getById(condo._id, target);
    return (estate?.owners || []).findLast(({ user, guest }) => payer === (user ? 'user:' + user : 'guest:' + guest))?.separated === true;
  }

  forgetLease(condoid, leaseid) {
    return latefees.remove(condoid, { target: sci.toId(leaseid) });
  }
}
