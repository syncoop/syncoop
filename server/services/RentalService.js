import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { addAid, getAidDate, getAidNotice, getAidPart, getArrears, getDeclaration } from './aidrules.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { checkLeaseRules, getDefaultKind, getLeaseRules } from './furnishedrules.js';
import { isVatLiable } from './ownerrules.js';
import { change, runAlone } from './lock.js';
import { addDays, addMonths, allocatePayments, countDays, getLeaseTerms, getMonth, getMonthlyCall, getMonthStart, getToday, getUsualCall, isSettlement, reviseRent, toDay } from './scirules.js';

// The next rent is called some days before the month
const CALL_DAYS = 10;
const LATE_NOTICE_DAYS = 5;
const SETTLEMENT_DAYS = 30;
const RECEIPT_DAYS = 45; // An older receipt is not sent by itself
// The rent of the dwellings with a low energy class cannot increase, for the leases signed or renewed since this day
const ENERGY_DATE = new Date('2022-08-24T00:00:00.000Z');

// A rural lease lasts nine years, and is renewed for nine others without a notice of eighteen months
const RURAL = { months: 9 * 12, notice: 18 };

const isSame = (a, b) => String(a) === String(b);
const sumOf = (calls, key) => roundAmount(calls.reduce((sum, call) => sum + (call[key] || 0), 0));
const max = (...dates) => new Date(Math.max(...dates.map((date) => toDay(date).getTime())));
const min = (...dates) => new Date(Math.min(...dates.map((date) => toDay(date).getTime())));

/** The leases of an SCI: the rents called every month, their payments, their revisions and the settlement of the charges. */
export default class RentalService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getTenantName({ tenants, business }) {
    return business?.name || tenants.map(({ firstname, lastname }) => firstname + ' ' + lastname).join(', ');
  }

  /* ---- Leases ---- */

  /** Group before allocating payments. Keep the same chronological order for each lease. */
  async getAccounts(condo, leases) {
    const lease = { $in: leases.map(l => l._id) };
    const byLease = row => String(row.lease);
    const calls = Map.groupBy(await sci.rentcalls.getAll(condo, { lease }, { duedate: 1, _id: 1 }), byLease);
    const operations = Map.groupBy(await sci.operations.getAll(condo, { lease, state: 'confirmed' }, { date: 1, _id: 1 }), byLease);
    return leases.map(item => this.calculateAccount(item, calls.get(String(item._id)) || [], operations.get(String(item._id)) || []));
  }

  async getAccount(lease) {
    const [account] = await this.getAccounts(lease.condo, [lease]);
    return account;
  }

  calculateAccount(lease, calls, operations) {
    const payments = operations.filter(({ category }) => ['rent', 'rent_refund'].includes(category))
      .map(({ _id, date, amount, category, payer }) => ({ _id, date, amount: category === 'rent' ? amount : -amount, ...(payer === 'aid' && { payer }) }));
    const today = getToday();
    const { list, allocation } = this.getCalls(lease, calls, payments, today);
    const deposits = operations.reduce((sum, { category, amount }) => sum + (category === 'deposit_in' ? amount : (category === 'deposit_out' ? -amount : 0)), 0);
    return {
      calls: list,
      pendingRents: this.getPendingRents(list, today),
      payments: allocation.payments,
      received: payments.map(({ date, amount }) => ({ date, amount })),
      ...(lease.aid && { aidstate: this.getAidState(lease, calls, payments, list, today) }),
      late: roundAmount(list.filter(({ late }) => late).reduce((sum, { remaining, pending = 0 }) => sum + remaining - pending, 0)),
      remaining: roundAmount(list.reduce((sum, { remaining }) => sum + remaining, 0)),
      advance: allocation.advance,
      depositpaid: roundAmount(deposits)
    };
  }

  // Payments settle the oldest balance first. Never skip fees or settlements.
  getPendingRents(calls, today) {
    const rents = [];
    for (const { _id, type, period, duedate, remaining, pending = 0 } of calls) {
      if (remaining <= 0) continue;
      if (type !== 'rent' || toDay(duedate) > today) break;
      const amount = roundAmount(remaining - pending);
      if (amount > 0) rents.push({ _id, period, duedate, amount });
      if (pending) break;
    }
    return rents;
  }

  async recordPayments(condoid, payments) {
    if (!Array.isArray(payments) || !payments.length || payments.some(item => !item?.lease)) {
      throw new InvalidRequestError('Expected rent payments.');
    }
    const accounts = new Map();
    const operations = this.container.get('scioperation');
    for (const { lease, call, amount, date, label } of payments) {
      const id = sci.toId(lease).toString();
      if (!accounts.has(id)) {
        const rental = await sci.leases.getById(condoid, sci.toId(id));
        if (!rental) throw new InvalidRequestError('Unknown lease.');
        accounts.set(id, (await this.getAccount(rental)).pendingRents);
      }
      const due = accounts.get(id).shift();
      if (!due || due._id.toString() !== call || due.amount !== amount) {
        throw new RuleError('rent_changed', 'Check the outstanding rents.');
      }
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || toDay(date).toISOString().slice(0, 10) !== date || toDay(date) > getToday()) {
        throw new InvalidRequestError('Expected a past or current payment date.');
      }
      await operations.create(condoid, { category: 'rent', payer: 'tenant', lease: id, date, amount, label });
    }
    return { count: payments.length };
  }

  /** The state of the calls on a day, with these payments. What the office will pay later is not late. */
  getCalls(lease, calls, payments, today) {
    const allocation = allocatePayments(calls, payments);
    const list = calls.map((call) => {
      const state = allocation.calls.get(call._id.toString()) || { remaining: 0, paid: 0 };
      return { ...call, total: roundAmount(call.rent + call.charges + (call.vat || 0) + (call.fees || 0)), ...state };
    });
    return { allocation, list: addAid(lease, list, payments, today).map((call) => ({ ...call, late: roundAmount(call.remaining - (call.pending || 0)) > 0 && toDay(call.duedate) < today })) };
  }

  /** What the owner has to tell to the office which pays the housing benefit. */
  getAidState(lease, calls, payments, list, today) {
    const { arrears: reported, departure } = lease.aidsteps || {};
    const getLate = (items) => items.filter(({ type, late }) => late && type !== 'fee').map(({ period, remaining, pending = 0 }) => ({ label: period, amount: roundAmount(remaining - pending) }));
    const getDebt = (day) => sumOf(getLate(this.getCalls(lease, calls.filter(({ duedate }) => toDay(duedate) <= day), payments.filter(({ date }) => toDay(date) <= day), day).list), 'amount');
    const months = getLate(list);
    const days = [...calls.map(({ duedate }) => addDays(duedate, 1)), ...payments.map(({ date }) => date), ...(lease.aid.direct ? calls.map((call) => addDays(getAidDate(call), 1)) : [])];
    const { arrears, reminder } = months.length > 0 ? getArrears(getDebt, days, today) : {};
    const isGone = lease.enddate && toDay(lease.enddate) <= today;
    const isReported = reported && (!arrears || reported >= arrears.since);
    return {
      rent: getDeclaration(lease, today), next: getDeclaration(lease, today, true),
      ...(reminder && !isReported && { reminder }),
      ...(arrears && { arrears: { ...arrears, months, ...(isReported && { reported }) } }),
      ...(reported && months.length === 0 && { settled: { reported } }),
      ...(isGone && { departure: { date: lease.enddate, done: !!departure } })
    };
  }

  /** The managers wrote it on the website of the office: nothing is sent from here. */
  async recordAidStep(condoid, leaseid, { step, done }) {
    const lease = await this.getById(condoid, leaseid);
    if (!lease) {
      return null;
    }
    const key = step === 'settled' ? 'arrears' : step;
    if (!lease.aidstate?.[step] || !['rent', 'arrears', 'settled', 'departure'].includes(step)) {
      throw new InvalidRequestError('Nothing is expected for this step.');
    }
    const { [key]: previous, ...steps } = lease.aidsteps || {};
    if (step !== 'settled' && done) {
      steps[key] = step === 'rent' ? lease.aidstate.rent.year : getToday();
    } else if (step === 'rent') {
      steps.rent = lease.aidstate.rent.year - 1;
    }
    this.logger.info('Changing the step `' + step + '` of the housing benefit of lease #' + leaseid);
    await sci.leases.set(condoid, lease._id, { aidsteps: steps });
    return steps;
  }

  /** Terms of today, with the usual payment. */
  getCurrent(lease) {
    const current = getLeaseTerms(lease, new Date());
    const usual = roundAmount(getUsualCall(lease, current) * (1 + (lease.vat || 0) / 100));
    return { current, usual, own: roundAmount(usual - getAidPart(lease, { type: 'rent', todate: getToday(), total: usual })) };
  }

  /** Next end of a rural lease, and the last day of the notice to refuse its renewal. */
  getRenewal({ kind, startdate, renewaldate, enddate }) {
    if (kind !== 'rural' || enddate) {
      return undefined;
    }
    const start = toDay(renewaldate || startdate);
    let count = 1;
    while (addMonths(start, count * RURAL.months - RURAL.notice) < getToday()) {
      ++count;
    }
    const next = addMonths(start, count * RURAL.months);
    return { enddate: addDays(next, -1), notice: addDays(addMonths(next, -RURAL.notice), -1) };
  }

  isActive({ startdate, enddate }, date = new Date()) {
    return toDay(startdate) <= toDay(date) && (!enddate || toDay(enddate) >= toDay(date));
  }

  async mapAccounts(condoid, filters, project) {
    const result = [];
    const leases = await sci.leases.getAll(condoid, filters, { num: 1 });
    const batchSize = 100;
    for (let offset = 0; offset < leases.length; offset += batchSize) {
      const batch = leases.slice(offset, offset + batchSize);
      const accounts = await this.getAccounts(condoid, batch);
      batch.forEach((lease, i) => result.push(project(lease, accounts[i])));
    }
    return result;
  }

  getAll(condoid) {
    return this.mapAccounts(condoid, {}, (lease, { late, remaining, advance, depositpaid, aidstate, pendingRents }) => ({
      ...lease, ...this.getCurrent(lease), renewal: this.getRenewal(lease), active: this.isActive(lease), late, remaining, advance, depositpaid, aidstate, pendingRents
    }));
  }

  async getById(condoid, leaseid) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease) {
      return null;
    }
    const property = await sci.properties.getById(condoid, lease.property);
    return { ...lease, ...this.getCurrent(lease), renewal: this.getRenewal(lease), active: this.isActive(lease), nextrevision: this.getNextRevision(lease, property), refs: { property }, ...await this.getAccount(lease) };
  }

  async getFirstDay(condoid) {
    const exercises = await this.container.get('accounting').getAllExercises(condoid, ['draft', 'opened']);
    if (exercises.length === 0) {
      throw new RuleError('sci_noexercise', 'There is no accounting year.');
    }
    return min(...exercises.map(({ fromdate }) => fromdate));
  }

  async prepareProperty(condoid, values) {
    const property = values.property && await sci.properties.collection.findOne({ condo: condoid, _id: sci.toId(values.property) });
    if (!property) {
      throw new InvalidRequestError('Unknown property.');
    }
    return property;
  }

  /** The length, the deposit and the charges depend on the kind of the lease. */
  async checkRules(lease, property, isNew = true) {
    if (lease.aid && property.type !== 'dwelling') {
      throw new InvalidRequestError('A housing benefit is only for a dwelling.');
    }
    const code = checkLeaseRules(lease, property, isNew);
    if (code) {
      throw new RuleError(code, 'The lease does not follow the rules of its kind.');
    }
    // Law of July 6th, 1989, articles 22 and 25-6
    const { deposit } = getLeaseRules(lease, property);
    if (deposit !== undefined && lease.deposit > roundAmount(deposit * lease.terms[0].rent)) {
      throw new RuleError('deposit_limit', 'The deposit of a dwelling is limited, according to the kind of the lease.');
    }
  }

  checkInvoicing({ einvoice, vat, business }) {
    if (einvoice && vat && !business?.siren) {
      throw new RuleError('einvoice_data', 'An electronic invoice needs the SIREN number of the tenant.');
    }
  }

  /** The dwellings are exempted. The rents of the other properties can have the VAT when the company declares it. */
  async checkVat(condoid, property, vat) {
    if (vat && property.type === 'dwelling') {
      throw new RuleError('vat_dwelling', 'The rent of a dwelling has no VAT.');
    }
    if (vat && !isVatLiable((await this.container.get('condominium').getById(condoid)).company)) {
      throw new RuleError('vat_company', 'The company does not declare the VAT.');
    }
  }

  async create(condoid, { rent, charges, callsfrom, aidsteps, ...values }) {
    const property = await this.prepareProperty(condoid, values);
    await this.checkVat(condoid, property, values.vat);
    this.checkInvoicing(values);
    const kind = values.kind || getDefaultKind(property, (await this.container.get('condominium').getById(condoid)).company.regime);
    const first = await this.getFirstDay(condoid);
    const lease = await runAlone('lease' + condoid, async () => {
      const num = Math.max(0, ...(await sci.leases.getAll(condoid)).map((other) => other.num)) + 1;
      const prepared = sci.leases.validate({
        ...values, kind, condo: condoid, num, deposit: values.deposit || 0, paymentday: values.paymentday || 1, callsfrom: callsfrom || values.startdate,
        terms: [{ date: values.startdate, rent, charges: charges || 0 }]
      });
      await this.checkRules(prepared, property);
      prepared.callsfrom = max(prepared.startdate, prepared.callsfrom, first);
      this.logger.info('Creating new lease for SCI #' + condoid);
      return sci.leases.create(prepared);
    });
    if (lease.deposit > 0 && toDay(lease.startdate) >= first) {
      await this.container.get('scioperation').createDraft({
        condo: condoid, date: lease.startdate, category: 'deposit_in', label: 'Dépôt de garantie - ' + this.getTenantName(lease), amount: lease.deposit,
        lease: lease._id, property: lease.property, source: 'deposit:' + lease._id
      });
    }
    await this.createCalls(lease);
    return lease;
  }

  /** The dates and the amounts have their own actions, as the calls depend on them. */
  async update(condoid, leaseid, values) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease) {
      return null;
    }
    const { tenants, business, paymentday, deposit, renewaldate, index, note, emails, einvoice, aid, kind = lease.kind, furnished = lease.furnished, flatcharges = lease.flatcharges } = values;
    // Its rent is for a year, and not for a month
    if ((kind === 'rural') !== (lease.kind === 'rural')) {
      throw new RuleError('lease_rural', 'A lease cannot become a rural lease, nor the opposite.');
    }
    const changed = { ...lease, tenants, business, paymentday: lease.paymentmonths ? lease.paymentday : paymentday, deposit: deposit || 0, renewaldate, index, note, emails, einvoice, aid, kind, furnished, flatcharges };
    await this.checkRules(sci.leases.validate(changed), await this.prepareProperty(condoid, lease), false);
    this.checkInvoicing({ einvoice, vat: lease.vat, business });
    this.logger.info('Updating lease #' + leaseid);
    return sci.leases.update(condoid, leaseid, changed);
  }

  async remove(condoid, leaseid) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease) {
      return { deleted: 0 };
    }
    if (await sci.operations.count(condoid, { lease: leaseid, state: 'confirmed' }) > 0) {
      throw new RuleError('lease_used', 'The lease has payments: end it instead.');
    }
    await runAlone('calls' + leaseid, async () => this.removeCalls(await sci.rentcalls.getAll(condoid, { lease: leaseid })));
    await sci.operations.remove(condoid, { lease: leaseid });
    await this.container.get('latefee').forgetLease(condoid, leaseid);
    this.logger.info('Removing lease #' + leaseid);
    await this.container.get('vault').forget({ lease: leaseid });
    return sci.leases.remove(condoid, { _id: leaseid });
  }

  /* ---- Calls ---- */

  async writeCall(lease, { _id, fromdate, rent, charges, vat = 0, fees = 0, label }, date = undefined) {
    const operations = this.container.get('scioperation');
    const day = date || fromdate;
    const exercise = await operations.getExercise(lease.condo, day);
    const entry = await operations.writeEntry(lease.condo, exercise, { label, date: day, type: 'invoice' }, [
      { code: '411', owner: { num: lease.num, name: this.getTenantName(lease) }, debit: rent + charges + vat + fees },
      { code: '706', credit: rent },
      { code: '708', credit: charges },
      { code: '44571', credit: vat },
      { code: '758', credit: fees }
    ]);
    if (entry) {
      await sci.rentcalls.set(lease.condo, _id, { entry: entry._id });
    }
  }

  getCallLabel(lease, period) {
    return 'Loyer ' + period + ' - ' + this.getTenantName(lease);
  }

  /** The call is kept with its entry, or not at all. */
  async createCall(lease, call, label, date = undefined) {
    let created;
    try {
      // The interest and the compensation of a late payment have no VAT
      const invoice = lease.vat && call.type !== 'fee' ? { vat: roundAmount((call.rent + call.charges) * lease.vat / 100), number: await this.getInvoiceNumber(lease.condo, call.type === 'correction' ? date : call.fromdate) } : {};
      created = await sci.rentcalls.create({ condo: lease.condo, lease: lease._id, ...invoice, ...call });
    } catch (error) {
      if (error.code === 11000) {
        return undefined;
      }
      throw error;
    }
    try {
      await this.writeCall(lease, { ...created, label }, date);
    } catch (error) {
      await sci.rentcalls.remove(lease.condo, { _id: created._id });
      throw error;
    }
    return created;
  }

  /** The invoices have a continuous numbering for each year. The number of an invoice which was removed before being issued is used again. */
  async getInvoiceNumber(condoid, date) {
    const prefix = toDay(date).getUTCFullYear() + '-';
    const numbers = new Set((await sci.rentcalls.getAll(condoid, { number: { $regex: '^' + prefix } })).map(({ number }) => Number(number.slice(prefix.length))));
    let next = 1;
    while (numbers.has(next)) {
      ++next;
    }
    return prefix + String(next).padStart(4, '0');
  }

  getDueDate(lease, { period, fromdate }) {
    return max(fromdate, addDays(getMonthStart(period), lease.paymentday - 1));
  }

  /** The months of the lease which are not called yet, until a day. */
  async getMissingCalls(lease, until) {
    // The last instalment of a rural lease can be after its end
    const last = getMonth(lease.paymentmonths ? until : min(until, lease.enddate || until));
    const known = new Set((await sci.rentcalls.getAll(lease.condo, { lease: lease._id, type: 'rent' })).map(({ period }) => period));
    const calls = [];
    for (let month = getMonth(lease.callsfrom); month <= last; month = getMonth(addMonths(getMonthStart(month), 1))) {
      const call = known.has(month) ? undefined : getMonthlyCall(lease, month);
      if (call && call.rent + call.charges > 0) {
        calls.push(call);
      }
    }
    return calls;
  }

  /** Create the missing calls of the lease, until the next month when it is close. */
  createCalls(lease) {
    return runAlone('calls' + lease._id, async () => {
      for (const call of await this.getMissingCalls(lease, addDays(new Date(), CALL_DAYS))) {
        await this.createCall(lease, { ...call, type: 'rent', duedate: this.getDueDate(lease, call) }, this.getCallLabel(lease, call.period));
      }
    });
  }

  /** An invoice with a document can already be with the tenant: it does not change anymore, and its number cannot be given to another one. */
  async isIssued({ _id, condo, number, noticed, receipt }) {
    return !!number && !!(noticed || receipt || await sci.letters.count(condo, { call: _id, document: { $exists: true } }) > 0 || await this.container.get('einvoice').isIssued(condo, _id));
  }

  /** Number and date of an invoice, for the one which corrects it. */
  async getInvoice(condoid, callid) {
    const call = await sci.rentcalls.getById(condoid, callid);
    const [letter] = call ? await sci.letters.getAll(condoid, { call: call._id, document: { $exists: true } }, { date: 1 }) : [];
    return call && { number: call.number, date: await this.container.get('einvoice').getDate(condoid, callid) || letter?.date || call.fromdate };
  }

  /**
   * The invoices of a period do not match the lease anymore, and the tenant has them: a credit note for what is too much, and an additional
   * invoice for what is missing. `target` has the right amounts, `calls` starts with the first invoice.
   */
  async correct(lease, calls, target) {
    const [first] = calls;
    const today = getToday();
    const day = first.type === 'rent' ? max(today, first.fromdate) : today;
    const missing = { rent: roundAmount(target.rent - sumOf(calls, 'rent')), charges: roundAmount(target.charges - sumOf(calls, 'charges')) };
    const parts = [Math.min, Math.max].map((select) => ({ rent: select(0, missing.rent), charges: select(0, missing.charges) })).filter(({ rent, charges }) => rent + charges !== 0);
    // The VAT of all the invoices of the period is the one of the right amounts, to the cent
    let vat = roundAmount(roundAmount((target.rent + target.charges) * lease.vat / 100) - sumOf(calls, 'vat'));
    const known = await sci.rentcalls.getAll(lease.condo, { lease: lease._id, type: 'correction', period: first.period });
    let rank = Math.max(0, ...known.map((call) => call.rank));
    for (const [index, { rent, charges }] of parts.entries()) {
      const isCredit = rent + charges < 0;
      const part = index === parts.length - 1 ? vat : roundAmount((rent + charges) * lease.vat / 100);
      vat = roundAmount(vat - part);
      await this.createCall(lease, {
        type: 'correction', period: first.period, rank: ++rank, corrects: first._id, ...(first.covers && { covers: first.covers }), fromdate: first.fromdate, todate: max(first.todate, target.todate || first.todate),
        duedate: isCredit ? today : max(first.duedate, addDays(today, SETTLEMENT_DAYS)), rent, charges, vat: part
      }, (isCredit ? 'Avoir ' : 'Facture complémentaire ') + first.period + ' - ' + this.getTenantName(lease), day);
    }
  }

  /** Interest or recovery costs of a late payment, due at once. */
  createFee(lease, { label, amount, date }) {
    return runAlone('calls' + lease._id, async () => {
      const known = await sci.rentcalls.getAll(lease.condo, { lease: lease._id, type: 'fee', period: getMonth(date) });
      return this.createCall(lease, {
        type: 'fee', period: getMonth(date), rank: Math.max(0, ...known.map(({ rank }) => rank)) + 1, fromdate: date, todate: date, duedate: date, rent: 0, charges: 0, fees: amount, label
      }, label + ' - ' + this.getTenantName(lease));
    });
  }

  async removeFee(condoid, callid) {
    await this.removeCalls(await sci.rentcalls.getAll(condoid, { _id: callid, type: 'fee' }));
  }

  async isClosed({ condo, entry }) {
    const { exercise } = (entry && await this.container.get('accounting').getEntryById(condo, entry)) || {};
    return !!exercise && (await this.container.get('accounting').getExercise(condo, exercise))?.state === 'closed';
  }

  async removeCalls(calls) {
    for (const call of calls) {
      if (await this.isIssued(call)) {
        throw new RuleError('invoice_issued', 'The invoice was already created or sent.');
      }
    }
    for (const { condo, _id, entry, fromdate } of calls) {
      if (entry) {
        if (await this.isClosed({ condo, entry })) {
          throw new RuleError('sci_closed', 'The accounting year is closed.');
        }
        await this.container.get('accounting').removeEntries(condo, [entry]);
      }
      this.logger.info('Removing rent call #' + _id + ' of ' + fromdate.toISOString());
      await sci.rentcalls.remove(condo, { _id });
    }
  }

  /** The dates or the amounts of the lease changed: write its calls again since the month of the given day, or correct the invoices already issued. */
  async changeLease(lease, changes, from) {
    const changed = { ...lease, ...changes };
    const removed = [];
    const corrected = [];
    const all = (await sci.rentcalls.getAll(lease.condo, { lease: lease._id, type: { $in: ['rent', 'correction'] }, period: { $gte: getMonth(from) } }, { _id: 1 })).filter((call) => !isSettlement(call));
    for (const calls of Map.groupBy(all, ({ period }) => period).values()) {
      calls.sort((a, b) => (a.rank || 0) - (b.rank || 0));
      const [first, ...corrections] = calls;
      const target = getMonthlyCall(changed, first.period);
      const { rent, charges } = target || { rent: 0, charges: 0 };
      const isRight = rent === sumOf(calls, 'rent') && charges === sumOf(calls, 'charges');
      const issued = [];
      for (const call of calls) {
        if (await this.isIssued(call) || (call.corrects && await this.isClosed(call))) {
          issued.push(call);
        }
      }
      if (issued.length > 0) {
        if (!isRight) {
          removed.push(...corrections.filter((call) => !issued.includes(call)));
          corrected.push({ calls: [first, ...corrections.filter((call) => issued.includes(call))], target: { ...target, rent, charges } });
        }
      } else if (!isRight || (corrections.length === 0 && !isSame(target?.todate.getTime(), first.todate.getTime()))) {
        removed.push(...calls);
      }
    }
    if (removed.some(({ receipt }) => receipt)) {
      throw new RuleError('call_receipted', 'The receipt of a rent which would change was already generated.');
    }
    for (const { type, fromdate } of removed) {
      if (type === 'rent') {
        await this.container.get('scioperation').getExercise(lease.condo, fromdate);
      }
    }
    const result = await sci.leases.update(lease.condo, lease._id, changed);
    const current = await sci.leases.getById(lease.condo, lease._id);
    await runAlone('calls' + lease._id, async () => {
      await this.removeCalls(removed);
      for (const { calls, target } of corrected) {
        await this.correct(current, calls, target);
      }
    });
    await this.createCalls(current);
    return result;
  }

  async end(condoid, leaseid, enddate) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease) {
      return null;
    }
    const day = enddate ? toDay(enddate) : undefined;
    if (day && !(day >= toDay(lease.startdate))) {
      throw new InvalidRequestError('The end is before the start.');
    }
    const { maxmonths } = getLeaseRules(lease, await sci.properties.getById(condoid, lease.property));
    if (maxmonths && (!day || day > addDays(addMonths(toDay(lease.startdate), maxmonths), -1))) {
      throw new RuleError('lease_duration', 'This kind of lease cannot last longer.');
    }
    this.logger.info('Ending lease #' + leaseid);
    // When it goes on, the last month was not entirely called
    const from = [day, lease.enddate].filter(Boolean);
    return this.changeLease(lease, { enddate: day }, from.length > 0 ? min(...from) : lease.startdate);
  }

  /** Change agreed with the tenant, such as another provision for the charges. */
  async changeTerms(condoid, leaseid, { date, rent, charges }) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease) {
      return null;
    }
    const day = toDay(date);
    if (!(day >= toDay(lease.startdate)) || !(Number(rent) >= 0) || !(Number(charges) >= 0)) {
      throw new InvalidRequestError('The date, the rent and the charges are required.');
    }
    const terms = [...lease.terms.filter((term) => !isSame(toDay(term.date).getTime(), day.getTime())), { date: day, rent: roundAmount(Number(rent)), charges: roundAmount(Number(charges)) }];
    this.logger.info('Changing the terms of lease #' + leaseid);
    return this.changeLease(lease, { terms }, day);
  }

  /* ---- Revision of the rent ---- */

  // Skipping a reminder does not affect the date from which a manual revision is possible.
  getRevisionReminder(lease, property, today) {
    if (!this.isActive(lease, today)) return undefined;
    let next = this.getNextRevision(lease, property);
    if (!next) return undefined;
    while (lease.skippedRevision && next <= lease.skippedRevision) {
      next = addMonths(next, 12);
    }
    if (lease.enddate && next > toDay(lease.enddate)) return undefined;
    return next <= addDays(today, 30) ? next : undefined;
  }

  async skipRevision(condoid, leaseid, date) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease) return null;
    const property = await sci.properties.getById(condoid, lease.property);
    const next = this.getRevisionReminder(lease, property, getToday());
    if (!next || next.toISOString() !== date) {
      throw new RuleError('revision_changed', 'This revision reminder is no longer current.');
    }
    await sci.leases.set(condoid, leaseid, { skippedRevision: next });
    return { skippedRevision: next };
  }

  /** Undefined when the lease has no index, or when the law forbids the increase. */
  getNextRevision(lease, property) {
    if (!lease.index || this.isEnergyBlocked(lease, property)) {
      return undefined;
    }
    const last = [...lease.terms].reverse().find(({ index }) => index)?.date || lease.startdate;
    const next = addMonths(last, 12);
    return lease.enddate && toDay(lease.enddate) < next ? undefined : next;
  }

  isEnergyBlocked(lease, property) {
    return property?.type === 'dwelling' && ['F', 'G'].includes(property.energyclass) && toDay(lease.renewaldate || lease.startdate) >= ENERGY_DATE;
  }

  /** What a manager needs to update the rent and the charges: the published index, and what the charges of the last year cost. */
  async getAdjustment(condoid, leaseid) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease) {
      return null;
    }
    const property = await sci.properties.getById(condoid, lease.property);
    const blocked = !!lease.index && this.isEnergyBlocked(lease, property);
    const date = this.getNextRevision(lease, property);
    const index = date && await this.container.get('rentindex').getNext(lease.index);
    const year = getToday().getUTCFullYear() - 1;
    const { items } = await this.getChargeStatement(condoid, leaseid, year);
    // For the whole year, even if the tenant came later
    const costs = roundAmount(items.reduce((sum, { amount }) => sum + amount, 0));
    return {
      blocked, ...(date && { date, late: addMonths(date, 12) <= getToday() }), ...(index && { index }),
      ...(costs > 0 && !lease.flatcharges && { charges: { year, costs, provision: roundAmount(lease.kind === 'rural' ? costs : costs / 12) } })
    };
  }

  /** Once a year, and never for the past. The new rent starts with the next whole month. The charges can change with it. */
  async revise(condoid, leaseid, { quarter, value, date, charges }) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease) {
      return null;
    }
    if (!lease.index) {
      throw new RuleError('revision_index', 'The lease has no reference index.');
    }
    if (this.isEnergyBlocked(lease, await sci.properties.getById(condoid, lease.property))) {
      throw new RuleError('revision_energy', 'The rent of a dwelling with the energy class F or G cannot increase.');
    }
    const day = toDay(date || new Date());
    const next = this.getNextRevision(lease, undefined);
    if (!(day >= getToday()) || !next || day < next) {
      throw new RuleError('revision_early', 'The rent can be revised once a year, and not for the past.');
    }
    const index = Number(value);
    if (!/^\d{4}(-T[1-4])?$/.test(quarter) || !(index > 0) || quarter.slice(4) !== lease.index.quarter.slice(4) || quarter <= lease.index.quarter) {
      throw new RuleError('revision_quarter', 'The new index must be the one of the same quarter, of a later year.');
    }
    if (charges !== undefined && charges !== null && !(Number(charges) >= 0)) {
      throw new InvalidRequestError('The charges are not valid.');
    }
    const current = getLeaseTerms(lease, day);
    const rent = reviseRent(current.rent, lease.index.value, index);
    this.logger.info('Revising the rent of lease #' + leaseid);
    const terms = [...lease.terms.filter((term) => toDay(term.date) < day), { date: day, rent, charges: roundAmount(Number(charges ?? current.charges)), index: { quarter, value: index } }];
    await this.changeLease(lease, { terms, index: { ...lease.index, quarter, value: index } }, day);
    return { rent, previous: current.rent };
  }

  /* ---- Charges ---- */

  /** What the tenant paid in advance for the charges of a year, and what they cost while the tenant was there. */
  async getChargeStatement(condoid, leaseid, year) {
    const lease = await sci.leases.getById(condoid, leaseid);
    if (!lease || !(Number(year) >= 2000)) {
      return null;
    }
    return this.chargeStatement(lease, await this.chargeInputs(condoid, year, leaseid));
  }

  async chargeInputs(condoid, year, leaseid) {
    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year, 11, 31));
    const filter = leaseid ? { lease: leaseid } : {};
    const calls = await sci.rentcalls.getAll(condoid, { ...filter, type: { $in: ['rent', 'correction'] }, fromdate: { $gte: start, $lte: end } });
    const settled = await sci.rentcalls.getAll(condoid, { ...filter, type: 'settlement', period: String(year), canceled: { $exists: false } });
    const operations = await sci.operations.getAll(condoid, { state: 'confirmed', recoverable: { $gt: 0 }, date: { $gte: start, $lte: end } }, { date: 1 });
    const { getPart } = await this.container.get('sharekey').getDivider(condoid);
    const byLease = row => String(row.lease);
    return { start, end, year, operations, getPart, grouped: Map.groupBy(calls.filter(call => !isSettlement(call)), byLease), settled: new Set(settled.map(byLease)) };
  }

  chargeStatement(lease, { start, end, year, operations, getPart, grouped, settled }) {
    const fromdate = max(start, lease.startdate);
    const todate = min(end, lease.enddate || end);
    const days = countDays(fromdate, todate);
    const total = countDays(start, end);
    const calls = grouped.get(String(lease._id)) || [];
    const items = [];
    for (const operation of operations) {
      const recoverable = getPart(operation, lease.property, operation.recoverable);
      if (recoverable > 0) {
        items.push({ operation: operation._id, date: operation.date, label: operation.label, amount: recoverable, part: roundAmount(recoverable * days / total) });
      }
    }
    const sum = (values) => roundAmount(values.reduce((result, value) => result + value, 0));
    const provisions = sum(calls.map(({ charges }) => charges));
    const costs = sum(items.map(({ part }) => part));
    const done = settled.has(String(lease._id));
    return { year: Number(year), fromdate, todate, days, total, provisions, items, costs, balance: roundAmount(costs - provisions), done };
  }

  /** The recoverable expenses of the year are known, and differ from what the tenant paid in advance. */
  isSettlementExpected(lease, inputs) {
    if (lease.flatcharges || !lease.terms.some(({ charges }) => charges > 0)) {
      return false;
    }
    const { days, items, balance, done } = this.chargeStatement(lease, inputs);
    return days > 0 && items.length > 0 && balance !== 0 && !done;
  }

  async settleCharges(condoid, leaseid, { year, costs }) {
    const statement = await this.getChargeStatement(condoid, leaseid, year);
    if (!statement) {
      return null;
    }
    if (statement.days === 0 || !(Number(costs ?? statement.costs) >= 0)) {
      throw new InvalidRequestError('The year or the costs are not valid.');
    }
    // Only once by year: what comes next would never be settled. After the departure of the tenant, nothing else is expected
    if (statement.todate >= getToday()) {
      throw new RuleError('settlement_early', 'The year is not over, and the tenant is still there.');
    }
    if ((await sci.leases.getById(condoid, leaseid)).flatcharges) {
      throw new RuleError('settlement_flat', 'The charges of this lease have a fixed amount.');
    }
    const balance = roundAmount(Number(costs ?? statement.costs) - statement.provisions);
    if (statement.done || balance === 0) {
      throw new RuleError('settlement_refused', 'The charges of the year are already settled, or there is no difference.');
    }
    const lease = await sci.leases.getById(condoid, leaseid);
    this.logger.info('Settling the charges ' + year + ' of lease #' + leaseid);
    const canceled = await sci.rentcalls.count(condoid, { lease: leaseid, type: 'settlement', period: String(statement.year) });
    const created = await this.createCall(lease, {
      type: 'settlement', period: String(statement.year), ...(canceled > 0 && { rank: canceled }), fromdate: statement.fromdate, todate: statement.todate, duedate: addDays(new Date(), balance > 0 ? SETTLEMENT_DAYS : 0), rent: 0, charges: balance
    }, 'Régularisation des charges ' + year + ' - ' + this.getTenantName(lease), getToday());
    if (!created) {
      throw new RuleError('settlement_refused', 'The charges of the year are already settled.');
    }
    return created;
  }

  async removeSettlement(condoid, callid) {
    const call = await sci.rentcalls.getById(condoid, callid);
    if (!call || call.type !== 'settlement' || call.canceled) {
      return null;
    }
    if (await this.isIssued(call)) {
      await this.correct(await sci.leases.getById(condoid, call.lease), [call], { rent: 0, charges: 0 });
      await sci.rentcalls.set(condoid, callid, { canceled: new Date() });
    } else {
      await this.removeCalls([call]);
    }
    return { deleted: 1 };
  }

  /* ---- Receipts and reminders ---- */

  /** A call with everything its document needs. */
  async getCall(condoid, callid) {
    const call = await sci.rentcalls.getById(condoid, callid);
    const lease = call && await this.getById(condoid, call.lease);
    const { credited, ...found } = lease?.calls.find(({ _id }) => isSame(_id, callid)) || {};
    // Without what a credit note removed from it
    const reduced = credited && Object.fromEntries(Object.entries(credited).map(([key, amount]) => [key, roundAmount((found[key] || 0) - amount)]));
    return lease && { ...found, ...found.covers, ...(reduced && { ...reduced, total: sumOf([reduced], 'rent') + sumOf([reduced], 'charges') + sumOf([reduced], 'vat') }), lease: { _id: lease._id, tenants: lease.tenants, business: lease.business, ...(lease.aid && { office: lease.aid.office }) }, property: lease.refs.property };
  }

  canReceipt(call) {
    return call.type === 'rent' && call.remaining <= 0 && !call.awaiting && call.paid > 0;
  }

  /** Only for a rent entirely paid: the law forbids a receipt otherwise. Only the managers see the document. */
  async receiptCall(condo, callid) {
    const call = await this.getCall(condo._id, callid);
    if (!call) {
      return null;
    }
    if (!this.canReceipt(call)) {
      throw new RuleError('receipt_unpaid', 'The rent is not entirely paid.');
    }
    return call;
  }

  async generateReceipt(condo, callid) {
    return runAlone('receipt' + callid, async () => {
      const call = await this.receiptCall(condo, callid);
      if (!call) return null;
      const documents = this.container.get('document');
      const existing = call.receipt && await documents.getById(condo._id, call.receipt, { manager: true });
      if (existing) return { receipt: existing._id };
      const user = await this.container.get('fundraising').getManagerUser(condo);
      const doc = await documents.generatePDF(condo._id, 'receipt', { condoid: condo._id, callid: call._id }, { ...user, language: 'fr' }, '#receipt');
      await documents.create(condo._id, doc._id, {
        name: 'Quittance ' + call.period + ' - ' + this.getTenantName(call.lease), filetype: doc.filetype, category: 'rentals', forusers: []
      });
      await sci.rentcalls.set(condo._id, call._id, { receipt: doc._id });
      return { receipt: doc._id };
    });
  }

  /** Every day: what the managers chose to send by itself, when the tenants have an address. */
  async sendAutomatically(condo, lease) {
    const wanted = lease.emails || {};
    if (!(wanted.notices || wanted.receipts) || !lease.tenants.some(({ email }) => email) || !this.container.get('externalcontact').canSend()) {
      return;
    }
    const letters = this.container.get('leaseletter');
    const today = getToday();
    const { calls } = await this.getAccount(lease);
    for (const call of calls.filter(({ type, total }) => type === 'rent' && total > 0)) {
      if (wanted.notices && !call.noticed && !call.receipt && call.remaining > 0 && toDay(call.duedate) >= today) {
        // The one of a previous attempt which was not sent
        const letter = await sci.letters.collection.findOne({ condo: condo._id, call: call._id, kind: 'notice', document: { $exists: true }, sent: { $exists: false } })
          || await letters.create(condo, lease._id, { kind: 'notice', call: call._id });
        await letters.send(condo, letter._id);
        await sci.rentcalls.set(condo._id, call._id, { noticed: new Date() });
      } else if (wanted.receipts && (!call.receipt || call.receiptpending) && call.remaining === 0 && !call.awaiting && call.lastpayment >= addDays(today, -RECEIPT_DAYS)) {
        await sci.rentcalls.set(condo._id, call._id, { receiptpending: true });
        const { receipt } = await this.generateReceipt(condo, call._id);
        await letters.sendDocument(condo, lease, receipt, 'receipt', call.period);
        await sci.rentcalls.unset(condo._id, call._id, 'receiptpending');
      }
    }
  }

  forgetDocument(condoid, docid) {
    return sci.rentcalls.collection.update({ condo: sci.toId(condoid), receipt: sci.toId(docid) }, { $unset: { receipt: '' } });
  }

  /* ---- Overview ---- */

  async getLateSummary(condoid) {
    const leases = await this.getAll(condoid);
    const late = leases.filter((lease) => lease.late > 0);
    return { late: roundAmount(late.reduce((sum, lease) => sum + lease.late, 0)), latecount: late.length, leases: leases.filter(({ active }) => active).length };
  }

  async getSuggestions(condoid) {
    const suggestions = [];
    const today = getToday();
    const properties = new Map((await sci.properties.getAll(condoid)).map(property => [String(property._id), property]));
    const inputs = await this.chargeInputs(condoid, today.getUTCFullYear() - 1);
    for (const lease of await this.getAll(condoid)) {
      const values = { label: this.getTenantName(lease), target: lease._id };
      const next = this.getRevisionReminder(lease, properties.get(String(lease.property)), today);
      if (next) {
        suggestions.push({ type: 'rent_revision', ...values, date: next });
      }
      if (this.isSettlementExpected(lease, inputs)) {
        suggestions.push({ type: 'rent_charges', ...values, label: values.label + ' (' + (today.getUTCFullYear() - 1) + ')', date: new Date(Date.UTC(today.getUTCFullYear(), 11, 31)) });
      }
      const { rent, arrears, reminder, settled, departure } = lease.aidstate || {};
      if (rent && !rent.done) {
        suggestions.push({ type: 'aid_rent', ...values, date: rent.limit });
      }
      if (reminder) {
        suggestions.push({ type: reminder, ...values, ...(reminder === 'aid_arrears' && lease.aid.direct && { date: arrears.limit }) });
      }
      if (settled) {
        suggestions.push({ type: 'aid_settled', ...values, date: addDays(today, 30) });
      }
      if (departure && !departure.done) {
        suggestions.push({ type: 'aid_departure', ...values, date: addDays(departure.date, 30) });
      }
      // Two months at most to give the deposit back
      if (lease.enddate && toDay(lease.enddate) < today && lease.depositpaid > 0) {
        suggestions.push({ type: 'rent_deposit', ...values, date: addMonths(lease.enddate, 2) });
      }
    }
    return suggestions;
  }

  async runDaily(condo) {
    for (const lease of await sci.leases.getAll(condo._id)) {
      await change(condo._id, async () => this.createCalls(await sci.leases.getById(condo._id, lease._id))).catch((error) => this.logger.error(error));
      await this.sendAutomatically(condo, lease).catch((error) => this.logger.error(error));
      const { calls, aidstate } = await this.getAccount(lease);
      const notify = async (key) => this.container.get('notification').pushNotificationToUsers(await this.container.get('condominium').getManagers(condo), {
        title: 'notif.' + key, description: 'notif.' + key + '_descr', condo: condo._id, icon: 'cash-clock', category: 'other', label: this.getTenantName(lease),
        route: '/condominium/' + condo._id + '/lease/' + lease._id
      });
      const { arrears } = aidstate || {};
      const notice = lease.aid?.direct && getAidNotice(arrears, lease.aidsteps?.noticed, getToday());
      if (notice) {
        await notify(notice);
        await sci.leases.set(condo._id, lease._id, { 'aidsteps.noticed': getToday() });
      }
      const late = calls.filter((call) => (!lease.aid || call.type === 'fee') && call.late && !call.latenotified && addDays(call.duedate, LATE_NOTICE_DAYS) <= getToday());
      if (late.length > 0) {
        await notify('laterent');
        for (const { _id } of late) {
          await sci.rentcalls.set(condo._id, _id, { latenotified: new Date() });
        }
      }
    }
  }
}
