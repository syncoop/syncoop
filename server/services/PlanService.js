import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pug from 'pug';
import config from '../config.js';
import * as condominiums from '../db/condominiums.js';
import db, { id } from '../db/connection.js';
import { orders, payments } from '../db/connectors.js';
import { mailings } from '../db/mail.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change, runAlone } from './lock.js';
import { providers } from './payment/providers.js';
import { CATEGORIES } from './scichart.js';
import { addDays, addMonths, getToday, toDay } from './scirules.js';
import { getTexts } from './texts.js';

const NOTICE_DAYS = 15;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Without the ones which look alike
const renderInvoice = pug.compileFile(fileURLToPath(new URL('../emails/planinvoice.pug', import.meta.url)));
const MAX_LETTERS = 5000;
// What never left does not count. A letter which is maybe sent does
const NOT_SENT = { state: { $in: ['failed', 'canceled'] }, reference: { $exists: false }, error: { $ne: 'mail_uncertain' } };
const isSame = (a, b) => String(a) === String(b);

/** Buyer of the `pro` level: an organisation, for everything it manages. It has no documents and no books here. */
export const getOrganisation = (hoa) => ({ _id: hoa._id, type: 'hoa', name: hoa.name, address: hoa.address });

/**
 * Paid plans of the service, only when the operator sets a price. A condominium or an SCI orders `premium` for itself, an organisation orders `pro`
 * for everything it manages. They order it for some months, and pay the operator with a bank transfer or a provider. The price depends on the
 * number of people, as the registered letters do: a plan includes some, and more can be bought. Nothing is renewed by itself. Once paid, the invoice is in its documents and in its books. Without the plan
 * anymore, only what costs money to the operator stops (the automatic reading of the bank, and the included letters): the data and all the rest stay available.
 */
export default class PlanService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getPlan() {
    if (!config.plan) {
      throw new RuleError('plan_off', 'There is no plan on this server.');
    }
    return config.plan;
  }

  getOffer({ type }) {
    const { name, price, person = 0, pro } = this.getPlan();
    if (type !== 'hoa') {
      return { level: 'premium', name, price, person, entity: 0 };
    }
    if (!pro) {
      throw new RuleError('plan_off', 'There is no plan on this server.');
    }
    return { level: 'pro', ...pro };
  }

  /** Who the letters are for: the co-owners, or the associates and the tenants. */
  async count(target) {
    const list = target.type === 'hoa' ? await this.container.get('hoa').getAllCondominiums(target._id) : [target];
    const people = await Promise.all(list.map(async (condo) => (await this.container.get('mail').getPeople(condo)).filter(({ ended }) => !ended).length));
    return { people: people.reduce((total, value) => total + value, 0), ...(target.type === 'hoa' && { entities: list.length }) };
  }

  /** What an order costs, `added` being the letters bought on top of the included ones. */
  async getQuote(target, kind = 'plan', added = 0) {
    const { vat: rate, letters } = this.getPlan();
    const { level, name, price: base, person, entity } = this.getOffer(target);
    const { people, entities = 0 } = await this.count(target);
    const only = kind === 'letters';
    const included = only ? 0 : Math.ceil((letters?.person || 0) * people);
    const price = roundAmount((only ? 0 : base + person * people + entity * entities) + added * (letters?.price || 0));
    const vat = roundAmount(price * rate / 100);
    return { level, kind, name, people, ...(level === 'pro' && { entities }), letters: included + added, price, rate, vat, total: roundAmount(price + vat) };
  }

  getProviders() {
    return Object.entries(config.plan?.providers || {}).map(([provider, credentials]) => ({ provider, name: providers[provider].name, test: providers[provider].isTest?.(credentials) ?? !!credentials.test }));
  }

  getCredentials(provider) {
    const credentials = config.plan?.providers[provider];
    if (!credentials) {
      throw new RuleError('connector_missing', 'This provider is not connected.');
    }
    return credentials;
  }

  /* ---- State ---- */

  /** Its own plan, and the one of its organisation. */
  getSources(target) {
    return [target._id, ...(target.hoa ? [id(target.hoa.toString())] : [])];
  }

  /** The day the plan of a buyer ends, or undefined. */
  async getEnd(buyerid, now = new Date()) {
    const [last] = await orders.getAll(buyerid, { kind: 'plan', state: 'paid', to: { $gt: now } }, { to: -1 });
    return last?.to;
  }

  /** Everything is included when the operator has no plan. */
  async isActive(condo) {
    return !config.plan || await orders.collection.count({ condo: { $in: this.getSources(condo) }, kind: 'plan', state: 'paid', to: { $gt: new Date() } }) > 0;
  }

  async check(condo) {
    if (!await this.isActive(condo)) {
      throw new RuleError('plan_required', 'This needs the paid plan.');
    }
  }

  async getState(target) {
    if (!config.plan || (target.type === 'hoa' && !config.plan.pro)) {
      return { enabled: false };
    }
    const { description, terms, months, iban, seller, letters } = config.plan;
    const { person, entity, price: base } = this.getOffer(target);
    const shared = target.hoa && await this.getEnd(id(target.hoa.toString()));
    return {
      enabled: true, description, terms, months, ...await this.getQuote(target), base, person, entity, iban, seller: seller.name, providers: this.getProviders(), until: await this.getEnd(target._id), ...(shared && { shared }),
      ...(letters && { mail: { price: letters.price, pages: letters.pages, ...await this.getLetters(target) } }), bank: this.container.get('bank').isSyncEnabled(),
      orders: (await orders.getAll(target._id, {}, { created: -1 })).map(({ user, seller: own, payment, ...order }) => order)
    };
  }

  /* ---- Included letters ---- */

  /** What is left in each paid order, the one which ends first being used first. A condominium uses its own ones before those of its organisation. */
  async getFunds(target, except = undefined, now = new Date()) {
    if (!config.plan?.letters) {
      return [];
    }
    const sources = this.getSources(target);
    const list = await orders.collection.find({ condo: { $in: sources }, state: 'paid', letters: { $gt: 0 }, from: { $lte: now }, to: { $gt: now } }, { sort: { to: 1, created: 1 } });
    const sent = await mailings.collection.find({ fund: { $in: list.map(({ _id }) => _id) }, $nor: [NOT_SENT], ...(except && { _id: { $ne: except } }) }, { projection: { fund: 1, units: 1 } });
    return sources.flatMap((source) => list.filter(({ condo }) => isSame(condo, source))).map(({ _id, letters }) => ({
      _id, letters, left: Math.max(0, letters - sent.filter(({ fund }) => isSame(fund, _id)).reduce((total, { units }) => total + units, 0))
    }));
  }

  async getLetters(target) {
    const funds = await this.getFunds(target);
    const sum = (key) => funds.reduce((total, fund) => total + fund[key], 0);
    return { total: sum('letters'), left: sum('left') };
  }

  /** The task gets the order which pays for each letter. Nothing else uses them before its end. */
  useLetters(condo, { count, units, except }, task) {
    return runAlone('planletters' + condo.hoa, async () => {
      const funds = await this.getFunds(condo, except);
      const used = [];
      for (const fund of funds) {
        for (; used.length < count && fund.left >= units; fund.left -= units) {
          used.push(fund._id);
        }
      }
      if (used.length < count) {
        throw new RuleError('plan_letters', 'There are not enough letters left in the plan.');
      }
      return task(used);
    });
  }

  getMailCredentials(provider) {
    const letters = config.plan?.letters;
    if (letters?.provider !== provider) {
      throw new RuleError('mail_channel', 'This way to send is not configured.');
    }
    return letters.credentials;
  }

  /* ---- Orders of a condominium, an SCI or an organisation ---- */

  async getOrder(condoid, orderid) {
    const order = await orders.getById(condoid, id(String(orderid)));
    if (!order) {
      throw new InvalidRequestError('Unknown order.');
    }
    return order;
  }

  async checkCategory(condo, category) {
    if (condo.type === 'hoa') {
      throw new InvalidRequestError('An organisation has no books.');
    }
    if (condo.type === 'sci') {
      const found = Object.hasOwn(CATEGORIES, category) && CATEGORIES[category];
      if (!found || found.sign !== -1 || found.needs || found.hidden) {
        throw new InvalidRequestError('Unknown category.');
      }
    } else if ((await this.container.get('expense').getCategory(category))?.region !== condo.region) {
      throw new InvalidRequestError('Unknown category.');
    }
  }

  async getBuyer(condo, number) {
    if (condo.type === 'hoa') {
      const { street, postalcode, city } = condo.address || {};
      if (number && !/^\d{9}$/.test(String(number).replace(/\s/g, ''))) {
        throw new RuleError('plan_siren', 'A SIREN number has nine digits.');
      }
      return { name: condo.name, ...(number && { siren: String(number).replace(/\s/g, '') }), ...(street && { address: street + '\n' + [postalcode, city].filter(Boolean).join(' ') }) };
    }
    const own = condo.type === 'sci';
    const address = own ? condo.company?.address : (await db.get('estatesets').findOne({ condo: condo._id, 'address.street': { $exists: true } }))?.address;
    const siren = own ? condo.company?.siren : condo.siren;
    return {
      name: own || (condo.region || 'fr') !== 'fr' ? condo.name : 'Syndicat des copropriétaires ' + condo.name, ...(siren && { siren }),
      ...(address?.street && { address: address.street + '\n' + [address.postalcode, address.city].filter(Boolean).join(' ') })
    };
  }

  /** The order is binding: the user says that they have the power to make it. */
  order(condo, { accept, category, kind = 'plan', letters = 0, total, siren }, user) {
    return runAlone('plan' + condo._id, async () => {
      const { months, letters: offer } = this.getPlan();
      this.getOffer(condo);
      if (accept !== true) {
        throw new RuleError('plan_accept', 'The order must be accepted.');
      }
      if (!['plan', 'letters'].includes(kind) || !Number.isInteger(letters) || letters < (kind === 'letters' ? 1 : 0) || letters > MAX_LETTERS || (letters > 0 && !(offer?.price > 0))) {
        throw new InvalidRequestError('This number of letters cannot be ordered.');
      }
      if (await orders.count(condo._id, { state: 'waiting' }) > 0) {
        throw new RuleError('plan_waiting', 'There is already an order to pay.');
      }
      if (kind === 'letters' && !await this.getEnd(condo._id)) {
        throw new RuleError('plan_required', 'This needs the paid plan.');
      }
      if (category) {
        await this.checkCategory(condo, String(category));
      }
      const quote = await this.getQuote(condo, kind, letters);
      if (total !== undefined && Math.abs(total - quote.total) > 0.005) {
        throw new RuleError('plan_price', 'The price changed: read it again.');
      }
      const reference = 'PLAN' + Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
      const created = await orders.create({
        condo: condo._id, reference, state: 'waiting', months, ...quote, buyer: await this.getBuyer(condo, siren), user: id(user._id.toString()), ...(category && { category: String(category) })
      });
      return { _id: created._id, reference };
    });
  }

  getPage({ level, condo }) {
    return (level === 'pro' ? '/hoa/' : '/condominium/') + condo + '/plan';
  }

  /** The condominium, the SCI or the organisation which ordered it. */
  async getCustomer({ level, condo }) {
    if (level !== 'pro') {
      return condominiums.getById(condo);
    }
    const hoa = await this.container.get('hoa').getById(condo);
    return hoa && getOrganisation(hoa);
  }

  async isPending(order) {
    return await payments.count(order.condo, { kind: 'plan', target: order._id, state: 'pending', test: false }) > 0;
  }

  /** Returns the address of the page of the provider. */
  pay(condo, orderid, { provider, language }) {
    return runAlone('plan' + condo._id, async () => {
      const order = await this.getOrder(condo._id, orderid);
      const found = this.getProviders().find((item) => item.provider === provider);
      if (!found) {
        throw new RuleError('connector_missing', 'This provider is not connected.');
      }
      if (order.state !== 'waiting' || await this.isPending(order)) {
        throw new RuleError('plan_done', 'This order does not wait for a payment.');
      }
      return this.container.get('payment').open({
        kind: 'plan', condo, target: order._id, payer: 'condo', label: order.name + ' - ' + order.reference, provider, test: found.test, amount: order.total, name: config.plan.seller.name, language,
        back: this.getPage(order)
      });
    });
  }

  /** Back from the page of the provider: only the provider knows whether it is paid. */
  async checkPayment(condo, paymentid) {
    const payment = await payments.getById(condo._id, id(String(paymentid)));
    if (payment?.kind !== 'plan') {
      return null;
    }
    const { state, test } = await this.container.get('payment').refresh(payment);
    return { state, test };
  }

  cancel(condo, orderid) {
    return runAlone('plan' + condo._id, async () => {
      const order = await this.getOrder(condo._id, orderid);
      if (order.state !== 'waiting' || await this.isPending(order)) {
        throw new RuleError('plan_done', 'This order does not wait for a payment.');
      }
      await orders.set(condo._id, order._id, { state: 'canceled' });
      return { canceled: true };
    });
  }

  /* ---- Money ---- */

  /** From a provider. It can be called many times for the same payment. */
  async receivePayment({ _id, condo, target, provider, date, amount, refunded = 0, error }) {
    const order = await orders.getById(condo, target);
    if (['waiting', 'canceled'].includes(order.state)) {
      // Even canceled: the page of the provider was still open
      if (refunded < amount) {
        await this.receive(order, { date, method: provider, payment: _id });
      }
    } else if (!isSame(order.payment, _id)) {
      if (refunded < amount && error !== 'plan_twice') {
        await this.container.get('payment').fail({ _id, condo, kind: 'plan', amount, label: order.reference, error }, 'plan_twice');
      }
    } else if (order.state === 'paid' && refunded >= amount) {
      await this.refund(order);
    }
  }

  /** The invoices of the operator have a continuous numbering for each year, with the credit notes. */
  async getNumber(date) {
    const prefix = 'P' + date.getUTCFullYear() + '-';
    const used = await orders.collection.find({ $or: ['invoice', 'credit'].map((key) => ({ [key + '.number']: { $regex: '^' + prefix } })) });
    const numbers = used.flatMap(({ invoice, credit }) => [invoice, credit]).filter((item) => item?.number.startsWith(prefix)).map(({ number }) => Number(number.slice(prefix.length)));
    return prefix + String(Math.max(0, ...numbers) + 1).padStart(4, '0');
  }

  /** A plan starts today, or after the current period. */
  async receive({ _id, condo }, { date, method, payment }) {
    const updated = await runAlone('planinvoice', async () => {
      const order = await orders.getById(condo, _id);
      if (!['waiting', 'canceled'].includes(order.state)) {
        throw new RuleError('plan_done', 'This order does not wait for a payment.');
      }
      const today = getToday();
      const end = await this.getEnd(condo);
      const only = order.kind === 'letters';
      const from = !only && end && end > today ? end : today;
      // More letters end with the plan. When it ended before the payment, they last as long as a new one
      const to = (only && end) || addMonths(from, order.months);
      await orders.set(condo, _id, {
        state: 'paid', paid: toDay(date), method, ...(payment && { payment }), from, to, seller: this.getSeller(), invoice: { number: await this.getNumber(today), date: today }
      });
      return orders.getById(condo, _id);
    });
    await this.complete(updated);
    await this.notifyManagers(updated, 'plan_paid');
  }

  getSeller() {
    return Object.fromEntries(Object.entries(this.getPlan().seller).filter(([, value]) => value));
  }

  /** The whole amount was given back: the plan ends now, with a credit note. */
  async refund({ _id, condo }) {
    const updated = await runAlone('planinvoice', async () => {
      const order = await orders.getById(condo, _id);
      if (order.state !== 'paid') {
        throw new RuleError('plan_done', 'This order is not paid.');
      }
      const today = getToday();
      await orders.set(condo, _id, { state: 'refunded', credit: { number: await this.getNumber(today), date: today } });
      return orders.getById(condo, _id);
    });
    await this.complete(updated);
    await this.notifyManagers(updated, 'plan_refunded');
  }

  /** The documents, then the books. What fails is tried again later, unless the manager has to do it. */
  complete({ _id, condo: condoid }) {
    return runAlone('plancomplete' + _id, async () => {
      const order = await orders.getById(condoid, _id);
      const condo = await this.getCustomer(order);
      if (!condo) {
        return;
      }
      if (order.level === 'pro') {
        // It has no documents: its invoices are on the page of the plan
        await orders.set(condoid, _id, { 'invoice.filed': true, ...(order.credit && { 'credit.filed': true }) });
        return;
      }
      try {
        if (order.invoice && !order.invoice.filed) {
          await this.file(condo, order, 'invoice', order.category && ((document) => this.book(condo, order, document)));
        }
        if (order.credit && !order.credit.filed) {
          await this.file(condo, order, 'credit');
        }
      } catch (error) {
        this.logger.error(error);
      }
    });
  }

  /** The document and the expense together. When the books refuse it, only the document. */
  async file(condo, order, type, book = undefined) {
    const documents = this.container.get('document');
    const file = await documents.writeFile(condo._id, await this.render(condo, order, type));
    const save = (task, values = {}) => change(condo._id, async () => {
      await documents.create(condo._id, file, { name: (type === 'credit' ? 'Avoir ' : 'Facture ') + order.seller.name + ' ' + order[type].number, filetype: 'pdf', category: 'invoices', forusers: [] });
      const item = await task?.(file);
      await orders.set(condo._id, order._id, { [type + '.filed']: true, ...values, ...(item && { item: item._id }) });
    });
    try {
      await save(book).catch((error) => {
        if (!book) {
          throw error;
        }
        this.logger.error(error);
        return save(undefined, { error: 'plan_books' });
      });
    } catch (error) {
      await documents.removeFile(condo._id, file);
      throw error;
    }
  }

  /** The expense waits for the bank transaction, as the one of any supplier. */
  book(condo, { name, kind, seller, total, vat, paid, category, invoice }, document) {
    const einvoices = this.container.get('einvoice');
    const label = (seller.name + ' - ' + name + (kind === 'letters' ? ' (courriers)' : '') + ' - ' + invoice.number).slice(0, 200);
    return condo.type === 'sci' ? einvoices.createOperation(condo, { total, date: paid, vat }, { category, label, document }) : einvoices.createExpense(condo, { total, date: paid }, { category, label, document });
  }

  render(condo, order, type = 'invoice') {
    const language = ['sci', 'hoa'].includes(condo?.type) || ['fr', undefined].includes(condo?.region) ? 'fr' : 'en';
    const texts = getTexts({ language });
    const format = (date) => date && new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(date);
    const sign = type === 'credit' ? -1 : 1;
    const html = renderInvoice({
      t: (key) => texts[key], language, order, type, number: order[type].number, date: format(order[type].date), paid: format(order.paid), from: format(order.from), to: format(addDays(order.to, -1)),
      money: (value) => new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' }).format(sign * value)
    });
    return this.container.get('document').renderPDF(html);
  }

  /* ---- Operator ---- */

  async getAllOrders() {
    const list = await orders.collection.find({}, { sort: { created: -1 }, limit: 1000 });
    const sent = await mailings.collection.find({ fund: { $exists: true }, $nor: [NOT_SENT] }, { projection: { fund: 1, units: 1, price: 1 } });
    return Promise.all(list.map(async ({ user, seller, ...order }) => {
      const own = sent.filter(({ fund }) => isSame(fund, order._id));
      const sum = (key) => own.reduce((total, item) => total + (item[key] || 0), 0);
      // The cost is what the provider of the letters tells: the operator can compare it with the price
      return { ...order, condoname: (await this.getCustomer(order))?.name || order.buyer.name, used: sum('units'), cost: roundAmount(sum('price')) };
    }));
  }

  async getAny(orderid) {
    const order = await orders.collection.findOne({ _id: id(String(orderid)) });
    if (!order) {
      throw new InvalidRequestError('Unknown order.');
    }
    return order;
  }

  /** The bank transfer is on the account of the operator. */
  async confirmTransfer(orderid, { date }) {
    this.getPlan();
    const order = await this.getAny(orderid);
    const day = date ? toDay(date) : getToday();
    if (!(day <= getToday() && day >= addDays(order.created, -1))) {
      throw new RuleError('plan_date', 'The date is not between the order and today.');
    }
    if (order.state !== 'waiting' || await this.isPending(order)) {
      throw new RuleError('plan_done', 'This order does not wait for a payment.');
    }
    await this.receive(order, { date: day, method: 'transfer' });
    return { paid: true };
  }

  /** Refunds with a provider are seen by themselves. */
  async confirmRefund(orderid) {
    this.getPlan();
    const order = await this.getAny(orderid);
    if (order.method !== 'transfer') {
      throw new RuleError('plan_refund', 'Refund it on the site of the provider.');
    }
    await this.refund(order);
    return { refunded: true };
  }

  async getFile(orderid, type, buyer = undefined) {
    const order = buyer ? await this.getOrder(buyer._id, orderid) : await this.getAny(orderid);
    return ['invoice', 'credit'].includes(type) && order[type] ? this.render(await this.getCustomer(order), order, type) : null;
  }

  /* ---- Notifications ---- */

  async notifyManagers(order, type) {
    try {
      const pro = order.level === 'pro';
      const users = pro ? [(await this.container.get('hoa').getById(order.condo)).owner] : await this.container.get('condominium').getManagers(await condominiums.getById(order.condo));
      await this.container.get('notification').pushNotificationToUsers(users, {
        title: 'notif.' + type, description: 'notif.' + type + (pro ? '_pro' : '') + '_descr', ...(!pro && { condo: order.condo }), icon: 'star-circle', category: 'other', label: order.name + ' - ' + order.reference, route: this.getPage(order)
      });
    } catch (error) {
      this.logger.error(error);
    }
  }

  async notifyOperator({ label }, type) {
    try {
      const admins = await db.get('users').find({ roles: 'ROLE_ADMIN' }, { projection: { _id: 1 } });
      await this.container.get('notification').pushNotificationToUsers(admins.map(({ _id }) => _id), { title: 'notif.' + type, description: 'notif.' + type + '_descr', icon: 'star-circle', category: 'other', label, route: '/admin/plan' });
    } catch (error) {
      this.logger.error(error);
    }
  }

  /** With the payments: what could not be finished, and the plans which end soon. */
  async runOften(now = new Date()) {
    for (const order of await orders.collection.find({ $or: [{ state: { $in: ['paid', 'refunded'] }, 'invoice.filed': { $exists: false } }, { state: 'refunded', 'credit.filed': { $exists: false } }] })) {
      await this.complete(order);
    }
    if (!config.plan) {
      return;
    }
    for (const order of await orders.collection.find({ kind: 'plan', state: 'paid', noticed: { $exists: false }, to: { $gt: now, $lt: addDays(now, NOTICE_DAYS) } })) {
      await orders.set(order.condo, order._id, { noticed: now });
      if (isSame((await this.getEnd(order.condo, now))?.getTime(), order.to.getTime())) {
        await this.notifyManagers(order, 'plan_end');
      }
    }
  }
}
