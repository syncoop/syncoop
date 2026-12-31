import { policy, portfolioUnits } from './subscriptions.js';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pug from 'pug';
import config from '../config.js';
import * as condominiums from '../db/condominiums.js';
import db, { id } from '../db/connection.js';
import { orders, payments } from '../db/connectors.js';
import { mailings } from '../db/mail.js';
import { signatures } from '../db/signatures.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change, runAlone } from './lock.js';
import { CATEGORIES } from './scichart.js';
import { addDays, addMonths, getToday, toDay } from './scirules.js';
import { getTexts } from './texts.js';

const NOTICE_DAYS = 15;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Without the ones which look alike
const renderInvoice = pug.compileFile(fileURLToPath(new URL('../emails/planinvoice.pug', import.meta.url)));
const MAX_LETTERS = 5000;
/** What a plan includes, and what does not count: it never left. What is maybe sent does. */
const INCLUDED = {
  letters: { collection: mailings.collection, unsent: { state: { $in: ['failed', 'canceled'] }, reference: { $exists: false }, error: { $ne: 'mail_uncertain' } } },
  signatures: { collection: signatures.collection, unsent: { state: 'failed', reference: { $exists: false }, error: { $ne: 'signature_uncertain' } } }
};
const isSame = (a, b) => String(a) === String(b);
const isOrganisation = order => order.organisation || order.level === 'pro';

/** Organisation subscriptions have a single invoice and no automatic posting in a member's books. */
export const getOrganisation = (hoa) => ({ _id: hoa._id, type: 'hoa', name: hoa.name, address: hoa.address,
  professional: hoa.profile === 'professional', collaborators: (hoa.users?.length || 0) + (hoa.accountants?.length || 0) });

/** Portfolio pricing bills the organisation. Keep individual orders readable and payable for older installations. */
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

  getOffer({ type, professional }) {
    const { name, price, person = 0, pro, units } = this.getPlan();
    if (type !== 'hoa' || (units && (!professional || !pro))) {
      return { level: 'premium', name, price, person, entity: 0, ...(units && { units }) };
    }
    if (!pro) {
      throw new RuleError('plan_off', 'There is no plan on this server.');
    }
    return { level: 'pro', ...pro };
  }

  async publicPricing() {
    if (!config.plan) return { enabled: false, hosting: 'self-hosted' };
    const { months, vat, letters, signatures, trialDays, pro } = config.plan;
    const premium = { ...this.getOffer({}), trialDays };
    const offers = [premium];
    if (pro) offers.push(this.getOffer({ type: 'hoa', professional: true }));
    // Keep the original Pro fields for clients using the first version of the simulator.
    const { name, price, person, entity, extras, trialDays: trial } = pro || premium;
    return { enabled: true, checkout: (await this.billing()).checkout, hosting: 'saas', months, vat, offers, name, price, person, entity, extras, trialDays: trial,
      bank: !!await this.container.get('bank').getReader(),
      ...(config.plan.units ? { freeUnits: config.plan.freeUnits, includeAnnexes: config.plan.includeAnnexes,
        includedLetters: letters?.included || 0, includedSignatures: signatures?.count || 0 }
        : { lettersPerPerson: letters?.person || 0, signaturesPerEntity: signatures?.count || 0 }) };
  }

  /** Who the letters are for: the co-owners, or the associates and the tenants. */
  async count(target) {
    if (config.plan?.units) {
      const counts = await portfolioUnits(target._id);
      if (target.professional) {
        counts.collaborator = target.collaborators;
        const settings = await db.get('agencysettings').findOne({ _id: target._id });
        counts.activities = settings?.settings.activities || ['syndic'];
      }
      return counts;
    }
    const list = target.type === 'hoa' ? await this.container.get('hoa').getAllCondominiums(target._id) : [target];
    const people = await Promise.all(list.map(async (condo) => (await this.container.get('mail').getPeople(condo)).filter(({ ended }) => !ended).length));
    const counts = { people: people.reduce((total, value) => total + value, 0) };
    if (target.type !== 'hoa') return counts;
    counts.entities = list.length;
    const rates = config.plan?.pro?.extras;
    if (!rates) return counts;
    counts.collaborator = target.collaborators;
    if (rates.lot) counts.lot = await db.get('estates').count({ condo: { $in: list.filter(c => c.type !== 'sci').map(c => c._id) } });
    if (target.professional) {
      const settings = await db.get('agencysettings').findOne({ _id: target._id });
      counts.activities = settings?.settings.activities || ['syndic'];
      if (rates.rental && counts.activities.includes('management')) {
        const day = getToday().toISOString().slice(0, 10);
        const mandates = await db.get('agencyrecords').find({ hoa: target._id, condo: { $in: list.map(c => c._id) },
          kind: 'mandate', date: { $lte: day }, end: { $gte: day } }, { projection: { property: 1 } });
        counts.rental = new Set(mandates.map(m => String(m.property))).size;
      }
    }
    return counts;
  }

  /** What an order costs, `added` being the letters bought on top of the included ones. */
  async getQuote(target, kind = 'plan', added = 0) {
    const offer = this.getOffer(target);
    if (offer.units && target.type !== 'hoa') throw new RuleError('plan_organisation', 'Subscribe from the organisation.');
    const quote = this.quote(offer, await this.count(target), kind, added);
    if (offer.units) quote.organisation = true;
    return quote;
  }

  quote({ level, name, price: base, person = 0, entity = 0, extras: rates, units }, counts, kind = 'plan', added = 0) {
    const { vat: rate, letters, signatures: signing } = this.getPlan();
    const { people = 0, entities = 0, activities = [] } = counts;
    const only = kind === 'letters';
    const included = only ? 0 : units ? (letters?.included || 0) : Math.ceil((letters?.person || 0) * people);
    const extras = only ? [] : Object.entries(rates || {}).map(([key, unit]) => ({
      key, unit, count: counts[key] ?? Number(activities.includes(key))
    })).filter(line => line.count > 0);
    const usage = !only && units && { lot: counts.lot || 0, rental: counts.rental || 0, included: units.included };
    if (usage) {
      // Share the allowance across the portfolio, discounting the most expensive units first.
      let left = units.included;
      for (const key of ['lot', 'rental'].sort((a, b) => units[b] - units[a])) {
        const free = Math.min(left, usage[key]);
        left -= free;
        if (usage[key] > free && units[key]) extras.push({ key, count: usage[key] - free, unit: units[key] });
      }
    }
    const supplements = extras.reduce((sum, line) => sum + line.count * line.unit, 0);
    const price = roundAmount((only ? 0 : base + person * people + entity * entities + supplements) + added * (letters?.price || 0));
    const vat = roundAmount(price * rate / 100);
    return { level, kind, name, people, ...(usage && { units: usage }), ...(extras.length && { extras }),
      ...(level === 'pro' && !units && { entities }), letters: included + added,
      signatures: only || !signing ? 0 : signing.count * (level === 'pro' && !units ? entities : 1), price, rate, vat, total: roundAmount(price + vat) };
  }

  hasSeller() {
    const { seller, vat } = this.getPlan();
    return !!(seller?.name?.trim() && seller.address?.trim() && seller.siren?.trim() && (!vat || seller.vat?.trim()));
  }

  async billing() {
    const ready = this.hasSeller();
    const providers = ready ? await this.getProviders() : [];
    const iban = ready ? config.plan.iban : undefined;
    return { checkout: !!(iban || providers.length), iban, providers };
  }

  async requireCheckout() {
    const billing = await this.billing();
    if (!billing.checkout) throw new RuleError('plan_checkout', 'Subscriptions are currently unavailable.');
    return billing;
  }

  async getProviders() {
    const accounts = config.plan?.providers || {};
    return (await this.container.get('module').getActive('payment')).filter(({ id: provider }) => accounts[provider]).map(({ id: provider, name, isTest, prepareRenewal }) => ({
      provider, name, ...(config.plan.autoRenew && typeof prepareRenewal === 'function' && { recurring: true }), test: isTest?.(accounts[provider]) ?? !!accounts[provider].test
    }));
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
  async getEnd(buyerid, now = getToday()) {
    const [last] = await orders.getAll(buyerid, { kind: 'plan', state: 'paid', to: { $gt: now } }, { to: -1 });
    return last?.to;
  }

  /** Portfolio view for its owner. No payment, provider or invoice details. */
  async portfolio(hoa, entities) {
    const { trial, suspended, entities: limit, collaborators } = await policy(hoa);
    const quotas = { limit, collaborators, used: (hoa.users?.length || 0) + (hoa.accountants?.length || 0) };
    if (!config.plan) return { ...quotas, enabled: false };
    const ids = [hoa._id, ...entities.map(c => c._id)];
    const paid = await orders.collection.find({ condo: { $in: ids }, kind: 'plan', state: 'paid', to: { $gt: getToday() } },
      { sort: { to: -1 }, projection: { condo: 1, to: 1, name: 1 } });
    const ends = new Map();
    for (const order of paid) {
      const key = String(order.condo);
      if (!ends.has(key)) ends.set(key, order.to);
    }
    return { ...quotas, enabled: true, pro: !!config.plan.pro, suspended, trial: trial > new Date() ? trial : undefined,
      freeUnits: config.plan.freeUnits, sharedName: paid.find(order => isSame(order.condo, hoa._id))?.name,
      shared: ends.get(String(hoa._id)), individual: entities.filter(c => ends.has(String(c._id))).map(c => ({ id: c._id, until: ends.get(String(c._id)) })) };
  }

  /** Everything is included when the operator has no plan. */
  async isActive(condo) {
    if (!config.plan) return true;
    const { suspended, trial } = await policy(condo);
    if (suspended) return false;
    return trial > new Date() || await orders.collection.count({ condo: { $in: this.getSources(condo) }, kind: 'plan', state: 'paid', to: { $gt: getToday() } }) > 0;
  }

  async check(condo) {
    if (!await this.isActive(condo)) {
      throw new RuleError('plan_required', 'This needs the paid plan.');
    }
  }

  async getState(target, user) {
    if (!config.plan || (target.type === 'hoa' && !config.plan.pro && !config.plan.units)) {
      return { enabled: false };
    }
    const { description, terms, months, seller, letters, signatures: signing } = config.plan;
    const billing = await this.billing();
    const individual = config.plan.units && target.type !== 'hoa';
    const owner = individual && user && (await this.container.get('hoa').getById(target.hoa))?.owner;
    const { person, entity, price: base } = this.getOffer(target);
    const shared = target.hoa && await this.getEnd(id(target.hoa.toString()));
    const { suspended, trial } = await policy(target);
    return {
      suspended, trial, canRenew: billing.checkout && !!config.plan.autoRenew,
      enabled: true, description, terms, months, freeUnits: config.plan.freeUnits,
      ...(individual ? { managedBy: target.hoa, canManage: !!owner && isSame(owner, user._id) } : await this.getQuote(target)),
      base, person, entity, ...billing, bic: config.plan.bic, seller: seller.name, until: await this.getEnd(target._id), ...(shared && { shared }),
      ...(letters && { mail: { price: letters.price, pages: letters.pages, ...await this.getIncluded(target, 'letters') } }),
      ...(signing && { sign: { people: signing.people, ...await this.getIncluded(target, 'signatures') } }), bank: !!await this.container.get('bank').getReader(),
      orders: (await orders.getAll(target._id, {}, { created: -1 })).map(({ user, seller: own, payment, ...order }) => order)
    };
  }

  /* ---- Included letters and signatures ---- */

  /** What is left in each paid order, the one which ends first being used first. A condominium uses its own ones before those of its organisation. */
  async getFunds(target, what, except = undefined, now = getToday()) {
    if (!config.plan?.[what] || (await policy(target)).suspended) {
      return [];
    }
    const { collection, unsent } = INCLUDED[what];
    const sources = this.getSources(target);
    const list = await orders.collection.find({ condo: { $in: sources }, state: 'paid', [what]: { $gt: 0 }, from: { $lte: now }, to: { $gt: now } }, { sort: { to: 1, created: 1 } });
    const sent = await collection.find({ fund: { $in: list.map(({ _id }) => _id) }, $nor: [unsent], ...(except && { _id: { $ne: except } }) }, { projection: { fund: 1, units: 1 } });
    return sources.flatMap((source) => list.filter(({ condo }) => isSame(condo, source))).map(({ _id, [what]: total }) => ({
      _id, total, left: Math.max(0, total - sent.filter(({ fund }) => isSame(fund, _id)).reduce((total, { units }) => total + units, 0))
    }));
  }

  /** `what` is `letters` or `signatures`. */
  async getIncluded(target, what) {
    const funds = await this.getFunds(target, what);
    const sum = (key) => funds.reduce((total, fund) => total + fund[key], 0);
    return { total: sum('total'), left: sum('left') };
  }

  /** The task gets the order which pays for each one. Nothing else uses them before its end. */
  useIncluded(condo, what, { count, units, except }, task) {
    return runAlone('plan' + what + condo.hoa, async () => {
      const funds = await this.getFunds(condo, what, except);
      const used = [];
      for (const fund of funds) {
        for (; used.length < count && fund.left >= units; fund.left -= units) {
          used.push(fund._id);
        }
      }
      if (used.length < count) {
        throw new RuleError('plan_' + what, 'There are not enough ' + what + ' left in the plan.');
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

  getSignatureCredentials(provider) {
    const signing = config.plan?.signatures;
    if (signing?.provider !== provider) {
      throw new RuleError('signature_channel', 'This way to sign is not configured.');
    }
    return signing.credentials;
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
      await this.requireCheckout();
      if ((await policy(condo)).suspended) throw new RuleError('plan_suspended', 'Paid services are suspended.');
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

  getPage(order) {
    return (isOrganisation(order) ? '/hoa/' : '/condominium/') + order.condo + '/plan';
  }

  /** The condominium, the SCI or the organisation which ordered it. */
  async getCustomer(order) {
    const { condo } = order;
    if (!isOrganisation(order)) {
      return condominiums.getById(condo);
    }
    const hoa = await this.container.get('hoa').getById(condo);
    return hoa && getOrganisation(hoa);
  }

  async isPending(order) {
    return await payments.count(order.condo, { kind: 'plan', target: order._id, state: 'pending', test: false }) > 0;
  }

  /** Returns the address of the page of the provider. */
  pay(condo, orderid, { provider, language, recurring = false }) {
    return runAlone('plan' + condo._id, async () => {
      if ((await policy(condo)).suspended) throw new RuleError('plan_suspended', 'Paid services are suspended.');
      const order = await this.getOrder(condo._id, orderid);
      const found = (await this.requireCheckout()).providers.find((item) => item.provider === provider);
      if (!found) {
        throw new RuleError('connector_missing', 'This provider is not connected.');
      }
      if (order.state !== 'waiting' || await this.isPending(order)) {
        throw new RuleError('plan_done', 'This order does not wait for a payment.');
      }
      if (recurring !== false && (recurring !== true || !config.plan.autoRenew || !found.recurring || found.test ||
          order.kind !== 'plan' || order.months !== config.plan.months || order.total !== (await this.getQuote(condo)).total)) {
        throw new RuleError('plan_price', 'Automatic renewal is unavailable.');
      }
      return this.container.get('payment').open({
        recurring, months: order.months,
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
  async receivePayment({ _id, condo, target, provider, date, amount, recurring, refunded = 0, error }) {
    const order = await orders.getById(condo, target);
    if (['waiting', 'canceled'].includes(order.state)) {
      // Even canceled: the page of the provider was still open
      if (refunded < amount) {
        await this.receive(order, { date, method: provider, payment: _id, recurring });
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
  async receive({ _id, condo }, { date, method, payment, recurring }) {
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
        state: 'paid', ...(recurring && config.plan.autoRenew && order.state === 'waiting' && { autoRenew: true }), paid: toDay(date), method, ...(payment && { payment }), from, to, seller: this.getSeller(), invoice: { number: await this.getNumber(today), date: today }
      });
      return orders.getById(condo, _id);
    });
    await this.complete(updated);
    await this.notifyManagers(updated, 'plan_paid');
  }

  getSeller() {
    if (!this.hasSeller()) throw new RuleError('plan_checkout', 'Seller details are required for invoicing.');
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
      if (isOrganisation(order)) {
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
    const sent = await mailings.collection.find({ fund: { $exists: true }, $nor: [INCLUDED.letters.unsent] }, { projection: { fund: 1, units: 1, price: 1 } });
    const signed = await signatures.collection.find({ fund: { $exists: true }, $nor: [INCLUDED.signatures.unsent] }, { projection: { fund: 1, units: 1 } });
    return Promise.all(list.map(async ({ user, seller, ...order }) => {
      const own = sent.filter(({ fund }) => isSame(fund, order._id));
      const sum = (key) => own.reduce((total, item) => total + (item[key] || 0), 0);
      // The cost is what the provider of the letters tells: the operator can compare it with the price
      return { ...order, condoname: (await this.getCustomer(order))?.name || order.buyer.name, used: sum('units'), signed: signed.filter(({ fund }) => isSame(fund, order._id)).reduce((total, { units }) => total + units, 0), cost: roundAmount(sum('price')) };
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
    await this.requireCheckout();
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
      const pro = isOrganisation(order);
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

  stopRenewal(target, orderid) {
    return runAlone('plan' + target._id, async () => {
      const order = await this.getOrder(target._id, orderid);
      await orders.set(target._id, order._id, { autoRenew: false });
      return { stopped: true };
    });
  }

  async renewDue(now) {
    if (!config.plan?.autoRenew || !(await this.billing()).checkout) return;
    const available = (await this.getProviders()).filter(item => item.recurring && !item.test);
    const due = await orders.collection.find({ autoRenew: true, state: 'paid', to: { $lte: now } });
    for (const { condo, _id } of due) {
      try {
        await runAlone('plan' + condo, async () => {
          const old = await orders.getById(condo, _id);
          if (!old?.autoRenew || old.state !== 'paid') return;
          const provider = old.method;
          if (!available.some(item => item.provider === provider)) return;
          const target = await this.getCustomer(old);
          const stop = () => orders.set(condo, _id, { autoRenew: false });
          if (!target || target.archived || !old.user || old.to < now || (await policy(target)).suspended ||
              await this.getEnd(condo, now) || await orders.count(condo, { state: 'waiting' })) return stop();
          if (config.plan.units && target.type !== 'hoa') {
            await stop();
            return this.notifyManagers(old, 'plan_end');
          }
          const quote = await this.getQuote(target);
          const source = await payments.getById(condo, old.payment);
          const original = source?.sourcePayment ? await payments.getById(condo, source.sourcePayment) : source;
          if (!original?.recurring || original.provider !== provider || source.provider !== provider || source.test || source.state !== 'paid' || original.kind !== 'plan' || source.kind !== 'plan' || !isSame(source.target, _id) || original.test || original.state !== 'paid' || original.refunded || source.refunded ||
              old.seller?.siren !== config.plan.seller.siren || old.months !== config.plan.months || JSON.stringify(old.extras) !== JSON.stringify(quote.extras) ||
              ['level', 'name', 'total', 'rate', 'letters', 'signatures'].some(k => quote[k] !== old[k])) {
            await stop();
            return this.notifyManagers(old, 'plan_end');
          }
          if (old.category) await this.checkCategory(target, old.category);
          const buyer = await this.getBuyer(target, old.buyer.siren);
          const reference = 'PLAN' + Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
          // A unique predecessor and a pending payment are committed before contacting the provider.
          const payment = await db.transaction(async () => {
            await stop();
            const next = await orders.create({ ...quote, condo, previous: _id, reference, buyer, months: old.months,
              user: old.user, category: old.category, state: 'waiting' });
            return payments.create({ condo, kind: 'plan', target: next._id, sourcePayment: original._id, recurring: true,
              payer: 'condo', provider, test: false, state: 'pending', checked: new Date(), amount: quote.total, label: quote.name + ' - ' + reference });
          });
          const adapter = this.container.get('payment').getProvider(provider);
          const credentials = this.getCredentials(provider);
          let intent, submitted = false;
          try {
            // Some providers charge on creation. Keep an ambiguous submission pending for reconciliation.
            const prepared = await adapter.prepareRenewal(credentials, original, payment);
            submitted = typeof prepared === 'function';
            intent = submitted ? await prepared() : prepared;
            if (!intent || typeof intent !== 'string') throw new Error('Missing renewal reference');
            await payments.set(condo, payment._id, { reference: intent });
          } catch (error) {
            if (submitted) {
              await this.notifyOperator(payment, 'plan_error');
              throw error;
            }
            await payments.set(condo, payment._id, { state: 'failed' });
            await this.notifyManagers(old, 'plan_end');
            throw error;
          }
          // On an ambiguous response keep the persisted intent pending until reconciled.
          try {
            if (!submitted) await adapter.confirmRenewal(credentials, intent);
          } finally {
            await this.container.get('payment').refresh(payment);
          }
        });
      } catch (error) {
        this.logger.error(error);
      }
    }
  }

  /** With the payments: what could not be finished, and the plans which end soon. */
  async runOften(now = getToday()) {
    await this.renewDue(now);
    for (const order of await orders.collection.find({ $or: [{ state: { $in: ['paid', 'refunded'] }, 'invoice.filed': { $exists: false } }, { state: 'refunded', 'credit.filed': { $exists: false } }] })) {
      await this.complete(order);
    }
    if (!config.plan) {
      return;
    }
    for (const order of await orders.collection.find({ kind: 'plan', state: 'paid', noticed: { $exists: false }, to: { $gt: now, $lt: addDays(now, NOTICE_DAYS) } })) {
      const { matched } = await orders.collection.update({ _id: order._id, noticed: { $exists: false } }, { $set: { noticed: now } });
      if (matched && isSame((await this.getEnd(order.condo, now))?.getTime(), order.to.getTime())) {
        await this.notifyManagers(order, 'plan_end');
      }
    }
  }
}
