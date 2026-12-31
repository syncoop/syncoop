import * as budgets from '../db/budgets.js';
import * as expenses from '../db/expenses.js';
import { latefees, reminders } from '../db/management.js';
import * as fundraisings from '../db/fundraisings.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { getAidDate, getAidPart } from './aidrules.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { currentOwner, ownerKey, getPeople } from './owners.js';
import { runAlone } from './lock.js';
import { maskMobile } from './phones.js';
import { addDays, getToday, isSettlement, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const latest = (a, b) => (a > b ? a : b);

/** Days before each step. The law only gives the last one: the other calls for funds of the year can be claimed 30 days after the formal notice. */
const DELAYS = { before: 10, friendly: 7, formal: 15, legal: 30 };
const CHANNELS = ['email', 'sms'];
const EVERY = 5; // The same person is not reminded twice in these days

/** What stays unpaid of each amount: the payments are used for the oldest ones first. */
export function settle(lines, paid) {
  let left = roundAmount(paid);
  return [...lines].sort((a, b) => a.duedate - b.duedate || a.date - b.date).map((line) => {
    const used = Math.min(line.amount, Math.max(0, left));
    left = roundAmount(left - used);
    return { ...line, remaining: roundAmount(line.amount - used) };
  });
}

/**
 * What the co-owners or the tenants have to pay, and the reminders. Nothing is sent by itself: the next step is only proposed to the managers.
 */
export default class LateService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /* ---- What is due ---- */

  /** One account for each estate or lease: { target, num, label, payer, lines, credit }, with everything which was due or paid in `all` and `payments`, for the interest. The lines are not all due yet. */
  async getAccounts(condo, only = undefined, userid) {
    const isWanted = ({ _id }) => !only || isSame(_id, only);
    return condo.type === 'sci' ? this.getLeaseAccounts(condo, isWanted) : this.getEstateAccounts(condo, isWanted, userid);
  }

  async getLeaseAccounts(condo, isWanted) {
    const rentals = this.container.get('rental');
    const list = [];
    for (const lease of (await sci.leases.getAll(condo._id, {}, { num: 1 })).filter(isWanted)) {
      const { calls, received, payments, advance } = await rentals.getAccount(lease);
      const all = calls.map(({ type, label, period, date, duedate, total, remaining, pending = 0, credited }) => ({
        type: type === 'fee' ? 'fee' : (isSettlement({ period }) ? 'settlement' : 'rent'), label: type === 'fee' ? label : period, date: date || duedate, duedate: toDay(duedate), amount: total, remaining: roundAmount(remaining - pending), credited: sum(Object.values(credited || {})), ...(type === 'fee' && { fee: true })
      }));
      list.push({
        target: lease._id, label: rentals.getTenantName(lease), payer: 'lease', credit: advance || 0,
        lines: all.filter(({ remaining }) => remaining > 0).map(({ credited, ...line }) => line),
        // What a credit note cancels was never due. Only the rest of it is used as a payment
        // The part of the housing benefit office is only due when it pays
        all: all.flatMap(({ credited, ...line }, index) => {
          const amount = roundAmount(line.amount - credited);
          const part = Math.min(getAidPart(lease, calls[index]), Math.max(0, amount));
          return [{ ...line, amount: roundAmount(amount - part) }, { ...line, amount: part, duedate: getAidDate(calls[index]) }];
        }).filter(({ amount }) => amount > 0),
        payments: [...received, ...payments.filter(({ credit }) => credit).map(({ date, amount }) => ({ date, amount }))]
      });
    }
    return list;
  }

  // Amounts past due on open years, with the same allocation of payments as reminders.
  getArrears(condo, date = getToday()) {
    return this.getEstateAccounts(condo, () => true, undefined, date);
  }

  async getEstateAccounts(condo, isWanted, userid, summaryDate) {
    const accounting = this.container.get('accounting');
    const years = await this.container.get('closing').getOpenYears(condo._id);
    const calls = (await fundraisings.getAll(condo._id)).flatMap(({ splits }) => splits.flatMap(({ duedate, entries }) => entries.map(({ accountingentries }) => ({ duedate, ids: accountingentries.map(String) }))));
    const duedates = new Map(calls.flatMap(({ duedate, ids }) => ids.map((entry) => [entry, duedate])));
    const refunds = new Set(calls.flatMap(({ ids }) => ids.slice(1)));
    const closed = (await accounting.getAllExercises(condo._id, ['closed'])).sort((a, b) => a.fromdate - b.fromdate);
    const finished = new Map((await budgets.getAll(condo._id)).filter((budget) => budget.finished).map((budget) => [budget._id.toString(), toDay(budget.finished)]));
    const works = new Map((await expenses.getAll(condo._id, true)).filter(({ budget }) => finished.has(String(budget))).map(({ _id, budget }) => [_id.toString(), finished.get(String(budget))]));
    const charged = await latefees.getAll(condo._id);
    const fees = new Set(charged.map(({ entry }) => String(entry)));
    const list = [];
    const estates = (await this.container.get('condominium').getAllEstates(condo._id)).filter(isWanted).sort((a, b) => a.num - b.num);
    // For portfolio totals read each year once, preserving the order of entries within each account.
    const accounts = new Map();
    const byYear = new Map();
    if (summaryDate && estates.length) {
      const parent = await accounting.findAccountingNumber(condo.region, 'thirdparty', '450');
      const numbers = await accounting.getAllAccountingNumbers(parent.region, parent.nclass, parent._id, condo._id);
      for (const number of numbers.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))) {
        if (!accounts.has(String(number.estate))) accounts.set(String(number.estate), number);
      }
    }
    const entriesFor = async (year, number) => {
      if (!summaryDate) return accounting.getAllEntriesOnExercise(condo._id, year._id, number._id);
      if (!byYear.has(year)) {
        const index = new Map();
        for (const entry of await accounting.getAllEntriesOnExercise(condo._id, year._id)) {
          for (const key of new Set(entry.splits.map(s => String(s.accountnumber)))) {
            if (!index.has(key)) index.set(key, []);
            index.get(key).push(entry);
          }
        }
        byYear.set(year, index);
      }
      return byYear.get(year).get(String(number._id)) || [];
    };
    for (const estate of estates) {
      const owner = currentOwner(estate);
      if (userid && !getPeople(owner).some(person => person.user && isSame(person.user, userid))) continue;
      const { contact } = (!summaryDate && owner && (owner.user ? await this.container.get('user').getPerson(owner.user, condo._id) : await this.container.get('guest').getById(owner.guest))) || {};
      const number = accounts.get(String(estate._id)) || await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condo._id, estate._id);
      let called = false;
      const read = async (year) => {
        const entries = (await entriesFor(year, number)).filter(({ state }) => state !== 'canceled');
        // With calls for funds, the expenses are only charged once the accounts of the year are closed or the works finished, against the calls which are given back
        called ||= entries.some(({ type }) => type === 'fundraising');
        const isWaiting = ({ _id, type, expense, settled = [] }) => (type === 'detail' && !works.has(String(expense)) && !settled.some((item) => isSame(item, number._id))) || (type === 'closing' && refunds.has(_id.toString()));
        // A canceled entry and the one which cancels it are neither due nor paid
        return entries.filter((entry) => !entry.reversal && !entry.reversedby && (!called || !isWaiting(entry))).flatMap(({ _id, label, date, type, state, expense, splits }) => {
          const duedate = toDay(duedates.get(String(_id)) || date);
          // Written with an older date, but nobody could pay it before the works were finished or the previous year was closed
          const since = (type === 'detail' && called && works.get(String(expense))) || (type === 'opening' && getToday(_id.getTimestamp()));
          return splits.filter(({ accountnumber }) => isSame(accountnumber, number._id)).map(({ debit = 0, credit = 0 }) => ({
            type, label, state, ...(fees.has(String(_id)) && { fee: true }), date, duedate, claimdate: since ? latest(duedate, since) : duedate, amount: roundAmount(debit - credit)
          }));
        });
      };
      // The balance of a closed year does not say anymore which part of it is fees: they never give interest
      let carried = 0;
      const split = (list) => list.flatMap((item) => {
        const fee = item.type === 'opening' && item.amount > 0 ? Math.min(carried, item.amount) : 0;
        return fee > 0 ? [{ ...item, amount: roundAmount(item.amount - fee) }, { ...item, amount: fee, fee: true }].filter(({ amount }) => amount > 0) : [item];
      });
      const own = charged.filter(({ target, entry }) => entry && isSame(target, estate._id)).map(({ date }) => date);
      for (const year of closed.filter(({ todate }) => own.some((date) => toDay(date) <= toDay(todate)))) {
        const known = split(await read(year)).filter(({ state }) => state === 'confirmed');
        carried = sum(settle(known.filter(({ amount }) => amount > 0), -sum(known.filter(({ amount }) => amount < 0).map(({ amount }) => amount))).filter(({ fee }) => fee).map(({ remaining }) => remaining));
      }
      called = false;
      const items = [];
      for (const year of years) {
        items.push(...split(await read(year)));
      }
      const today = getToday();
      const confirmed = items.filter(({ state }) => state === 'confirmed');
      const known = confirmed.filter(({ amount }) => amount > 0);
      const payments = confirmed.filter(({ amount }) => amount < 0).map(({ date, amount }) => ({ date, amount: -amount }));
      const lines = settle(known, sum(payments.map(({ amount }) => amount))).filter(({ remaining }) => remaining > 0);
      if (summaryDate) {
        const overdue = line => line.duedate < summaryDate;
        list.push({ target: estate._id, num: estate.num, due: sum(known.filter(overdue).map(l => l.amount)), late: sum(lines.filter(overdue).map(l => l.remaining)) });
        continue;
      }
      // The next calls are not in the balance yet
      const next = items.filter(({ state, type, amount, date }) => state === 'draft' && type === 'fundraising' && amount > 0 && toDay(date) > today).map((line) => ({ ...line, remaining: line.amount, next: true }));
      list.push({
        target: estate._id, num: estate.num, holding: ownerKey(owner), payer: owner && (owner.user ? 'user:' + owner.user : 'guest:' + owner.guest), label: [estate.num, contact && contact.firstname + ' ' + contact.lastname].filter(Boolean).join(' - '),
        credit: Math.max(0, -sum(confirmed.map(({ amount }) => amount))), lines: [...lines, ...next].map(({ state, claimdate, ...line }) => line), all: known.map(({ claimdate, ...line }) => ({ ...line, duedate: claimdate })), payments
      });
    }
    return list;
  }

  /** What each owner or tenant has to pay on the given day, by identifier of the estate or the lease. */
  async getDues(condo, date = new Date(), only = undefined, { userid, includeHolding = false } = {}) {
    const result = new Map();
    for (const { target, num, label, payer, holding, lines, credit } of await this.getAccounts(condo, only, userid)) {
      const isDue = ({ duedate, next }) => !next && (condo.type !== 'sci' || duedate <= toDay(date));
      const due = Math.max(0, roundAmount(sum(lines.filter(isDue).map(({ remaining }) => remaining)) - (condo.type === 'sci' ? credit : 0)));
      result.set(target.toString(), { ...(num !== undefined && { num }), ...(condo.type !== 'sci' && { owner: payer, ...(includeHolding && { holding }) }), label, due });
    }
    return result;
  }

  /* ---- Follow-up ---- */

  /** What to do next: `before` the due date, then `friendly`, `formal`, and `legal` when only a court is left. */
  getStep({ late, since, upcoming, history }, today = getToday()) {
    const last = (kind, from) => history.find((reminder) => reminder.kind === kind && (!from || reminder.date >= from));
    if (late > 0) {
      const formal = last('formal', since);
      if (formal) {
        return toDay(addDays(formal.date, DELAYS.legal)) <= today ? 'legal' : undefined;
      }
      const friendly = last('friendly', since);
      if (friendly) {
        return toDay(addDays(friendly.date, DELAYS.formal)) <= today ? 'formal' : undefined;
      }
      return addDays(since, DELAYS.friendly) <= today ? 'friendly' : undefined;
    }
    return upcoming.length > 0 && upcoming[0].duedate <= addDays(today, DELAYS.before) && !last('before', addDays(upcoming[0].duedate, -DELAYS.before)) ? 'before' : undefined;
  }

  async getAll(condo, only = undefined) {
    const today = getToday();
    const history = await reminders.getAll(condo._id, only ? { target: sci.toId(only) } : {}, { date: -1, _id: -1 });
    const latefee = this.container.get('latefee');
    const fees = await latefee.getAll(condo._id, only);
    const confirmed = await this.container.get('legalrate').getRates();
    const list = (await this.getAccounts(condo, only)).map(({ target, num, label, payer, lines, credit }) => {
      const open = lines.filter(({ remaining }) => remaining > 0);
      const late = open.filter(({ duedate }) => duedate < today);
      const item = {
        target, num, label, payer, credit, lines: open, late: sum(late.map(({ remaining }) => remaining)), since: late[0]?.duedate, upcoming: open.filter(({ duedate }) => duedate >= today),
        history: history.filter((reminder) => isSame(reminder.target, target) && reminder.payer === payer),
        fees: fees.filter((fee) => isSame(fee.target, target) && fee.payer === payer).map((fee) => ({ _id: fee._id, kind: fee.kind, label: fee.label, date: fee.date, amount: fee.amount, rate: latefee.getRateState(fee, confirmed) }))
      };
      return { ...item, step: payer ? this.getStep(item, today) : undefined };
    });
    // After a formal notice, the managers can add the interest and the costs
    for (const item of list.filter(({ history: own }) => own.some(({ kind }) => kind === 'formal'))) {
      item.rights = await this.container.get('latefee').getRights(condo, item.target);
    }
    return list;
  }

  /** The people who receive the messages and the letter. */
  async getPeople(condo, item) {
    return this.pickPeople(await this.container.get('mail').getPeople(condo), item);
  }

  pickPeople(people, { target, payer }) {
    return people.filter(({ key, lease }) => (payer === 'lease' ? isSame(lease, target) : key === payer));
  }

  /** Who can receive a text message: the end of their numbers, by estate or lease. Without `provider`, the organisation did not connect one. */
  async getMobiles(condo) {
    const account = await this.container.get('sms').getAccount(condo);
    const people = await this.container.get('mail').getPeople(condo);
    const targets = {};
    for (const { target, payer } of await this.getAccounts(condo)) {
      const mobiles = [...new Set(this.pickPeople(people, { target, payer }).map(({ mobile }) => mobile).filter(Boolean))];
      if (mobiles.length > 0) {
        targets[target] = mobiles.map(maskMobile);
      }
    }
    return { provider: account?.name, targets };
  }

  /** Only the managers start it, for one person or for several ones. A failure does not stop the other ones. */
  async remind(condo, { targets, kind, channels = ['email'] }, user) {
    if (!['before', 'friendly', 'formal'].includes(kind) || !Array.isArray(targets) || targets.length === 0 || targets.length > 500) {
      throw new InvalidRequestError('Choose a reminder and its recipients.');
    }
    if (!Array.isArray(channels) || channels.length === 0 || channels.some((channel) => !CHANNELS.includes(channel))) {
      throw new InvalidRequestError('Choose how to send it.');
    }
    return runAlone('late' + condo._id, async () => {
      const known = new Map((await this.getAll(condo)).map((item) => [String(item.target), item]));
      const done = [];
      const failed = [];
      for (const target of new Set(targets.map(String))) {
        const item = known.get(target);
        try {
          if (!item?.payer) {
            throw new InvalidRequestError('Unknown estate or lease.');
          }
          done.push(await this.remindOne(condo, item, kind, user, [...new Set(channels)]));
        } catch (error) {
          if (!error.status) {
            this.logger.error(error);
          }
          failed.push({ target, label: item?.label, code: error.code, message: error.status ? error.message : 'Unexpected error.' });
        }
      }
      if (done.length === 0 && failed.length === 1) {
        const [{ code, message }] = failed;
        throw code ? new RuleError(code, message) : new InvalidRequestError(message);
      }
      return { done, failed };
    });
  }

  async remindOne(condo, item, kind, user, channels) {
    const lines = kind === 'before' ? item.upcoming : item.lines.filter(({ duedate }) => duedate < getToday());
    if (lines.length === 0) {
      throw new RuleError('reminder_none', 'Nothing is late.');
    }
    if (item.history.some((reminder) => reminder.kind === kind && reminder.date > addDays(new Date(), -EVERY))) {
      throw new RuleError('reminder_recent', 'The same reminder was already made in the last days.');
    }
    const amount = sum(lines.map(({ remaining }) => remaining));
    const document = kind === 'formal' ? await this.createNotice(condo, item, lines, amount) : undefined;
    const used = document ? undefined : await this.sendMessages(condo, item, { kind, lines, total: amount }, channels);
    const reminder = await reminders.create({ condo: condo._id, target: item.target, payer: item.payer, kind, date: new Date(), amount, since: lines[0].duedate, ...(document ? { document } : { channels: used }), user: user?._id });
    return { _id: reminder._id, target: item.target, kind, amount, document, channels: used };
  }

  /** With several ways, one is enough. Returns the ones which worked. */
  async sendMessages(condo, item, values, channels) {
    const used = [];
    let failure;
    for (const channel of channels) {
      try {
        await (channel === 'sms' ? this.sendSms(condo, item, values) : this.sendEmail(condo, item, values));
        used.push(channel);
      } catch (error) {
        failure ??= error;
      }
    }
    if (used.length === 0) {
      throw failure;
    }
    return used;
  }

  async sendSms(condo, item, { kind, lines, total }) {
    const sms = this.container.get('sms');
    const language = await this.container.get('hoa').getLanguage(condo);
    const text = sms.getText(condo, 'sms_' + kind, language, {
      amount: total.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { minimumFractionDigits: 2 }), date: lines[0].duedate, what: sms.getText(condo, item.payer === 'lease' ? 'sms_rent' : 'sms_estate', language, { num: item.num })
    });
    await sms.send(condo, (await this.getPeople(condo, item)).map(({ mobile }) => mobile).filter(Boolean), text);
  }

  async sendEmail(condo, item, values) {
    const contact = this.container.get('externalcontact');
    const people = (await this.getPeople(condo, item)).filter(({ email }) => email);
    if (people.length === 0 || !contact.canSend()) {
      throw new RuleError('reminder_unsent', 'This person has no email address, or the emails are not configured.');
    }
    const isLease = item.payer === 'lease';
    const link = isLease ? await this.container.get('payment').getLeaseLink(condo, item.target) : undefined;
    const language = await this.container.get('hoa').getLanguage(condo);
    const sent = await Promise.all(people.map((person) => contact.sendPaymentReminder(person, { ...values, isLease, condoname: condo.name, num: item.num, link }, language)));
    if (!sent.some(Boolean)) {
      throw new RuleError('reminder_unsent', 'The email cannot be sent.');
    }
  }

  /** The formal notice is only prepared: the manager sends it as a registered letter from the page of the document. */
  async createNotice(condo, item, lines, total) {
    if (item.payer === 'lease') {
      return (await this.container.get('leaseletter').create(condo, item.target, { kind: 'formalnotice', values: { days: 8 } })).document;
    }
    const [person] = await this.getPeople(condo, item);
    if (!person) {
      throw new InvalidRequestError('Unknown owner.');
    }
    return (await this.container.get('letter').createNotice(condo, person, { num: item.num, lines, total })).document;
  }

  /** Even when everything was already done about it. */
  async hasLate(condo) {
    const today = getToday();
    return (await this.getAccounts(condo)).some(({ lines }) => lines.some(({ remaining, duedate }) => remaining > 0 && duedate < today));
  }

  async getSuggestions(condo) {
    const list = await this.getAll(condo);
    return ['friendly', 'formal', 'legal', 'before'].map((step) => ({ type: 'late_' + step, count: list.filter((item) => item.step === step).length })).filter(({ count }) => count > 0);
  }

  forgetDocument(condoid, docid) {
    return reminders.collection.updateAll({ condo: sci.toId(condoid), document: sci.toId(docid) }, { $unset: { document: '' } });
  }
}
