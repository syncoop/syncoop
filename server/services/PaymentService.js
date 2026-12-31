import { createHmac, timingSafeEqual } from 'node:crypto';
import config from '../config.js';
import { getSettings } from '../modules/settings.js';
import * as condominiums from '../db/condominiums.js';
import db, { id } from '../db/connection.js';
import { payments } from '../db/connectors.js';
import * as sci from '../db/sci.js';
import { divideAmount, roundAmount } from './AccountingService.js';
import { Connectors } from './connectors.js';
import { RuleError } from './errors.js';
import { change, runAlone } from './lock.js';
import { getToday, toDay } from './scirules.js';

const MINUTE = 60000;
const DAY = 1440 * MINUTE;
const REUSE = 40 * MINUTE; // The page of a provider stays open an hour at least
const MINIMUM = 1;
// A payment is checked again, as it can be refunded or contested by the payer: [age, time between two checks]
const CHECKS = { created: [2 * DAY, 10 * MINUTE], pending: [30 * DAY, 120 * MINUTE], recent: [60 * DAY, DAY], old: [400 * DAY, 7 * DAY] };
const BATCH = 200;
const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const isEqual = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const hide = ({ _id, date, created, provider, amount, state, test, refunded }) => ({ _id, date: date || created, provider, amount, state, test, refunded });

/**
 * Payment of the calls for funds and of the rents: each payer has a page with what is needed for a bank transfer. The card is optional twice, as its
 * fees cannot be charged to the payer: the operator turns on a module for it, then the condominium or the SCI connects its own provider. The
 * money goes from the payer to the provider, then to the bank account of the condominium or the SCI: never through this service.
 * The plan of the operator is paid with the same providers: see PlanService.
 */
export default class PaymentService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.connectors = new Connectors('payment', container);
  }

  getProvider(provider) {
    return this.container.get('module').find('payment', provider);
  }

  /* ---- Accounts ---- */

  /** What is already connected stays followed when the operator stops to allow it: a payment can still be refunded. */
  async getProviders(condoid) {
    const list = await this.connectors.getUsable(condoid);
    return list.filter(({ provider }) => getSettings(provider).charges);
  }

  /** Can the charges be paid by card on this server? */
  async isOnline() {
    return (await this.container.get('module').getActive('payment')).some((module) => getSettings(module.id).charges);
  }

  async saveAccount(condo, provider, values) {
    if (!await this.isOnline()) {
      throw new RuleError('payment_off', 'The online payment of the charges is disabled on this server.');
    }
    if (condo.type !== 'sci' && !await this.container.get('accounting').findAccountingNumber(condo.region, 'thirdparty', '461')) {
      throw new RuleError('payment_region', 'The accounts of this region do not allow it.');
    }
    return this.connectors.save(condo._id, provider, values);
  }

  async removeAccount(condo, provider) {
    if (await payments.count(condo._id, { kind: 'charge', provider: String(provider), state: { $in: ['created', 'pending'] }, created: { $gt: new Date(Date.now() - 2 * DAY) } }) > 0) {
      throw new RuleError('payment_waiting', 'Some payments are not over.');
    }
    return this.connectors.remove(condo._id, provider);
  }

  /* ---- Links ---- */

  /** Not stored. The link of an estate stops working with its owner. */
  getToken(condo, target, payer) {
    return target + '-' + this.paymentSignature(condo, target, payer);
  }

  paymentSignature(condo, target, payer) {
    return createHmac('sha256', config.tokenSecret).update(['pay', condo._id, target, payer].join(':')).digest('hex');
  }

  async getTargets(condo, only = undefined, userid) {
    const sci = condo.type === 'sci';
    const dues = await this.container.get('late').getDues(condo, new Date(), sci ? only : undefined, { userid, includeHolding: true });
    const groups = new Map();
    for (const [target, { num, label, due, owner, holding }] of dues) {
      const payer = sci ? 'lease' : owner;
      const key = sci ? target : holding;
      if (!payer || !key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ target, num, due, payer, label });
    }
    const list = [];
    for (const [key, lots] of groups) {
      const first = lots[0];
      if (only && !isSame(first.target, only)) continue;
      const group = lots.length > 1;
      const num = group ? lots.map(row => row.num).join(', ') : first.num;
      const label = group ? (num + first.label.slice(String(first.num).length)).slice(0, 200) : first.label;
      // Changing the composition invalidates the link and isolates the former payment history.
      const identity = group || key.includes('|') ? this.paymentSignature(condo, first.target, key + ':' + lots.map(row => row.target).join(',')) : first.payer;
      list.push({ target: first.target, num, label, due: sum(lots.map(row => row.due)), payer: identity, lots, token: this.getToken(condo, first.target, identity) });
    }
    return list;
  }

  /** Something to give to the payers: a provider, or at least an IBAN. */
  async isUsable(condo) {
    return (await this.getProviders(condo._id)).length > 0 || !!(await this.getTransferDetails(condo)).iban;
  }

  async getLinks(condo) {
    return (await this.getTargets(condo)).map(({ payer, lots, ...item }) => item);
  }

  /** The ones of a co-owner. */
  async getOwn(condo, userid) {
    if (!userid || condo.type === 'sci' || !await this.isUsable(condo)) {
      return [];
    }
    return (await this.getTargets(condo, undefined, userid)).map(({ target, num, due, token }) => ({ target, num, due, token }));
  }

  /** For the emails to a tenant, only when the page tells them how to pay. */
  async getLeaseLink(condo, leaseid) {
    return await this.isUsable(condo) ? config.websiteRoot + '/pay/' + this.getToken(condo, leaseid, 'lease') : undefined;
  }

  async getByToken(token) {
    const [, target] = String(token ?? '').match(/^([0-9a-f]{24})-[0-9a-f]{64}$/) || [];
    const owner = target && (await sci.leases.collection.findOne({ _id: id(target) }) || await db.get('estates').findOne({ _id: id(target) }));
    const condo = owner && await condominiums.getById(owner.condo);
    const [found] = condo && !condo.archived ? await this.getTargets(condo, id(target)) : [];
    if (!found || !isEqual(String(token), found.token)) {
      throw new RuleError('link_invalid', 'This link is not valid anymore.');
    }
    return { condo, ...found };
  }

  async getTransferDetails(condo) {
    const [account] = await this.container.get('bank').getAccounts(condo);
    const { iban, bic } = (account?.iban ? account : await this.container.get('sepa').getCreditor(condo)) || {};
    return { iban, bic };
  }

  /** What the payer sees. */
  async getPage({ condo, target, payer, label, due }) {
    const own = await payments.getAll(condo._id, { kind: 'charge', target: id(target), payer }, { created: -1 });
    const pending = sum(own.filter(({ state, test }) => state === 'pending' && !test).map(({ amount }) => amount));
    return {
      name: condo.name, type: condo.type || 'condominium', label, due, pending, payable: Math.max(0, roundAmount(due - pending)), ...await this.getTransferDetails(condo),
      providers: (await this.getProviders(condo._id)).map(({ provider, name, test }) => ({ provider, name, test })),
      payments: own.filter(({ state }) => ['pending', 'paid'].includes(state)).slice(0, 10).map(hide)
    };
  }

  /* ---- Payments ---- */

  /** Returns the address of the page of the provider. */
  start({ condo, target, payer, label, token }, { provider, amount: value, language }) {
    return runAlone('pay' + target, async () => {
      const [found] = (await this.getProviders(condo._id)).filter((item) => item.provider === provider);
      if (!found) {
        throw new RuleError('connector_missing', 'This provider is not connected.');
      }
      const current = await this.getByToken(token);
      const { payable } = await this.getPage(current);
      const amount = roundAmount(Number(value));
      if (!(amount >= Math.min(MINIMUM, payable)) || !(amount > 0) || amount > payable) {
        throw new RuleError('payment_amount', 'The amount is not between 1 € and what is due.');
      }
      const parts = divideAmount(amount, current.lots.map(row => row.due));
      const allocations = condo.type === 'sci' ? undefined : current.lots.map((row, i) => ({ target: id(row.target), payer: row.payer, amount: parts[i] })).filter(row => row.amount > 0);
      return this.open({ kind: 'charge', allocations, condo, target: id(target), payer, label, provider, test: found.test, amount, name: condo.name, language, back: '/pay/' + token });
    });
  }

  /** Ask a provider for its page. The caller already checked everything, and only runs once at a time for the same target. */
  async open({ kind, condo, target, payer, allocations, label, provider, test, amount, name, language, back, months, recurring = false }) {
    const values = { kind, target, payer, provider, amount, test, state: 'created', ...(allocations && { allocations }) };
    if (recurring) values.recurring = true;
    const [recent] = await payments.getAll(condo._id, { ...values, recurring: recurring || { $ne: true }, created: { $gt: new Date(Date.now() - REUSE) } }, { created: -1 });
    if (recent?.url) {
      return { url: recent.url };
    }
    const payment = await payments.create({ ...values, condo: condo._id, label, checked: new Date() });
    const address = config.websiteRoot + back + '?payment=' + payment._id;
    try {
      const { reference, url } = await (await this.container.get('module').check('payment', provider)).create(await this.getCredentials(payment), {
        id: payment._id.toString(), recurring, months, amount, name, label: (name + ' - ' + label).slice(0, 200), language: language === 'fr' ? 'fr' : 'en', returnUrl: address, cancelUrl: address
      });
      if (!reference || !/^https:\/\//.test(url)) {
        throw new Error('The provider gave no page for the payment #' + payment._id);
      }
      await payments.set(condo._id, payment._id, { reference, url });
      return { url };
    } catch (error) {
      // Nobody has the address of this page: it cannot be paid
      await payments.remove(condo._id, { _id: payment._id });
      throw error;
    }
  }

  /** The plan is paid to the operator, with its own account. */
  getCredentials({ kind, condo, provider }) {
    return kind === 'plan' ? this.container.get('plan').getCredentials(provider) : this.connectors.getCredentials(condo, provider);
  }

  /** When the payer comes back: only the provider knows whether it is paid. */
  async check({ condo, target, payer }, paymentid) {
    const payment = await payments.getById(condo._id, id(String(paymentid)));
    if (!payment || payment.kind !== 'charge' || !isSame(payment.target, target) || payment.payer !== payer) {
      return null;
    }
    return hide(await this.refresh(payment));
  }

  async getAll(condo) {
    const list = await payments.getAll(condo._id, { kind: 'charge' }, { created: -1 });
    return list.filter(({ state, created }) => state !== 'created' || Date.now() - created < 2 * DAY).slice(0, 500).map(({ url, payer, allocations, checked, links, ...payment }) => payment);
  }

  async refreshById(condo, paymentid) {
    const payment = await payments.getById(condo._id, id(paymentid.toString()));
    if (payment?.kind !== 'charge') {
      return null;
    }
    const { url, payer, allocations, checked, links, ...result } = await this.refresh(payment);
    return result;
  }

  refresh({ _id, condo: condoid }) {
    return runAlone('payment' + _id, async () => {
      const payment = await payments.getById(condoid, _id);
      if (!payment.reference || ['failed', 'canceled', 'expired'].includes(payment.state)) {
        return payment;
      }
      const status = await this.getProvider(payment.provider).getStatus(await this.getCredentials(payment), payment.reference, _id.toString());
      const values = { checked: new Date() };
      if (status.id !== _id.toString() || !status.state) {
        throw new Error('The answer of `' + payment.provider + '` is not about the payment #' + _id);
      }
      if (status.state === 'paid' && (status.currency !== 'EUR' || status.amount !== payment.amount)) {
        // Never expected: somebody has to look at it
        await this.fail(payment, 'payment_mismatch', values);
        return payments.getById(condoid, _id);
      }
      // What was paid stays paid: a refund is an amount
      if (payment.state !== 'paid') {
        values.state = payment.sourcePayment && status.state === 'created' ? 'pending' : status.state;
      }
      for (const key of ['date', 'method', 'fee', 'refunded', 'reason']) {
        if (status[key] !== undefined) {
          values[key] = status[key];
        }
      }
      await payments.set(condoid, _id, values);
      const updated = { ...payment, ...values };
      if (updated.sourcePayment && updated.state === 'failed') {
        const plan = this.container.get('plan');
        await plan.notifyManagers(await plan.getOrder(condoid, updated.target), 'plan_end');
      }
      if (updated.state === 'paid') {
        await this.record(updated, payment.state !== 'paid');
      }
      return payments.getById(condoid, _id);
    });
  }

  /** In the books, once. The fees and the refunds can come later. */
  async record(payment, isNew) {
    if (payment.test) {
      return;
    }
    if (payment.kind === 'plan') {
      await this.container.get('plan').receivePayment(payment);
      return;
    }
    try {
      const { refunded } = await change(payment.condo, () => this.write(payment));
      if (payment.error) {
        await payments.unset(payment.condo, payment._id, 'error');
      }
      if (isNew || refunded) {
        await this.notify(payment, refunded ? 'refund' : 'payment');
      }
    } catch (error) {
      if (!error.code) {
        this.logger.error(error);
      }
      await this.fail(payment, typeof error.code === 'string' ? error.code : 'payment_books');
    }
  }

  async fail(payment, code, values = {}) {
    await payments.set(payment.condo, payment._id, { ...values, error: code });
    if (payment.error !== code) {
      await (payment.kind === 'plan' ? this.container.get('plan').notifyOperator(payment, 'plan_error') : this.notify(payment, 'payment_error'));
    }
  }

  async write({ _id, condo: condoid }) {
    const payment = await payments.getById(condoid, _id);
    const condo = await condominiums.getById(condoid);
    const { booked, amount, date, fee = 0, refunded = 0 } = payment;
    const moves = { paid: booked ? 0 : amount, fee: roundAmount(fee - (booked?.fee || 0)), refunded: roundAmount(refunded - (booked?.refunded || 0)) };
    if (!moves.paid && !moves.fee && !moves.refunded) {
      return {};
    }
    const links = await this[condo.type === 'sci' ? 'writeOperations' : 'writeEntries'](condo, payment, moves, booked ? new Date() : date);
    await payments.set(condoid, _id, { booked: { amount, fee, refunded }, links: [...(payment.links || []), ...links] });
    return { refunded: moves.refunded > 0 };
  }

  /** The provider owes the money until its transfer: account 461. */
  async writeEntries(condo, { target, provider, label, payer, allocations, booked }, { paid, fee, refunded }, date) {
    const accounting = this.container.get('accounting');
    const { name } = this.getProvider(provider);
    const find = async (nclass, code) => (await accounting.findAccountingNumber(condo.region, nclass, code))._id;
    const [transit, costs] = [await find('thirdparty', '461'), await find('expense', '662')];
    const funding = this.container.get('funding');
    // The year of the payment can be closed since
    const { exercise, day } = await funding.findExercise(condo._id, date).then((found) => ({ exercise: found, day: toDay(date) }))
      .catch(async () => ({ exercise: await funding.findExercise(condo._id, new Date()), day: getToday() }));
    const links = [];
    const write = async (text, debit, credit, amount) => {
      if (amount !== 0) {
        const [from, to] = amount > 0 ? [debit, credit] : [credit, debit];
        const entry = await accounting.createEntry(condo._id, exercise._id, { label: (text + ' ' + name + ' - ' + label).slice(0, 200), date: day, type: 'payment', linked: true, splits: [{ accountnumber: from, debit: Math.abs(amount) }, { accountnumber: to, credit: Math.abs(amount) }] });
        links.push(entry._id);
      }
    };
    // Apply cumulative refunds against the original amounts, even after a sale.
    // Without a breakdown the full movement belongs to the single payer, including refund-only updates.
    const lots = allocations || [{ target, payer, amount: paid }];
    const weights = allocations ? allocations.map(lot => lot.amount) : [1];
    const previous = booked?.refunded || 0;
    const before = divideAmount(previous, weights);
    const after = divideAmount(roundAmount(previous + refunded), weights);
    for (const [index, lot] of lots.entries()) {
      if (!paid && before[index] === after[index]) continue;
      const owner = await this.container.get('estatesale').getPayerNumber(condo, lot.target, lot.payer);
      if (paid) await write('Paiement en ligne', transit, owner, lot.amount);
      await write('Remboursement', owner, transit, roundAmount(after[index] - before[index]));
    }
    await write('Frais', costs, transit, fee);
    return links;
  }

  /** The same for an SCI, with the account 467. */
  async writeOperations(condo, { _id, target, provider, label }, { paid, fee, refunded }, date) {
    const operations = this.container.get('scioperation');
    const { name } = this.getProvider(provider);
    const day = await operations.getExercise(condo._id, date).then(() => toDay(date)).catch(() => getToday());
    const { property } = await sci.leases.getById(condo._id, target);
    const links = [];
    const create = async (category, text, amount, values) => {
      if (amount > 0) {
        links.push((await operations.createOnline(condo._id, { date: day, category, label: (text + ' ' + name + ' - ' + label).slice(0, 200), amount, ...values }, 'online:' + _id))._id);
      }
    };
    await create('rent', 'Paiement en ligne', paid, { lease: target });
    await create('bank_fees', 'Frais', fee, { property });
    // Some fees are given back
    await create('other_income', 'Remboursement de frais', -fee, { property });
    await create('rent_refund', 'Remboursement', refunded, { lease: target });
    // A dispute which is won: the money comes back
    await create('rent', 'Remboursement annulé', -refunded, { lease: target });
    return links;
  }

  async notify(payment, type) {
    try {
      const condo = await condominiums.getById(payment.condo);
      await this.container.get('notification').pushNotificationToUsers(await this.container.get('condominium').getManagers(condo), {
        title: 'notif.' + type, description: 'notif.' + type + '_descr', condo: condo._id, icon: type === 'payment' ? 'credit-card-check' : 'credit-card-refund', category: 'other',
        label: payment.label + ' - ' + payment.amount.toFixed(2) + ' €', route: '/condominium/' + condo._id + '/payments'
      });
    } catch (error) {
      this.logger.error(error);
    }
  }

  /** Every few minutes: no address has to be given to the providers, and nothing is lost when the payer closes the page. */
  async runOften(now = Date.now()) {
    const waiting = Object.entries(CHECKS).map(([kind, [age, every]]) => ({
      state: ['recent', 'old'].includes(kind) ? 'paid' : kind, ...(kind === 'recent' && { created: { $gt: new Date(now - age) } }), ...(kind === 'old' && { created: { $gt: new Date(now - age), $lte: new Date(now - CHECKS.recent[0]) } }),
      checked: { $lt: new Date(now - every) }
    }));
    const list = await payments.collection.find({ reference: { $exists: true }, $or: waiting }, { sort: { checked: 1 }, limit: BATCH });
    for (const payment of list) {
      const { _id, condo, kind, state, created } = payment;
      try {
        // The plan of an organisation has no condominium
        if (kind !== 'plan' && !(await condominiums.getById(condo))) {
          await payments.set(condo, _id, { state: 'expired' });
          continue;
        }
        const age = state === 'paid' ? 0 : (now - created) / CHECKS[state][0];
        // It can be paid since the last check: a provider which does not answer has as much time again
        const last = await this.refresh(payment).catch((error) => {
          if (age <= 2) {
            throw error;
          }
          return payment;
        });
        if (!payment.sourcePayment && age > 1 && last.state === state) {
          await payments.set(condo, _id, { state: 'expired' });
        }
      } catch (error) {
        this.logger.warn('The payment #' + _id + ' is not checked: ' + error.message);
        await payments.set(condo, _id, { checked: new Date(now) });
      }
    }
    return list.length;
  }
}
