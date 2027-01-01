import * as hoas from '../db/hoas.js';
import Joi from 'joi';
import * as models from '../db/models.js';
import * as condominiums from '../db/condominiums.js';
import db, { id } from '../db/connection.js';
import { connectors as accounts, einvoices } from '../db/connectors.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { Connectors } from './connectors.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { isSiren } from './invoice/fields.js';
import { buildInvoice, getAmounts } from './einvoice/cii.js';
import { embedInvoice, renderInvoice } from './einvoice/facturx.js';
import { change, runAlone } from './lock.js';
import { isVatLiable } from './ownerrules.js';
import { addDays, getToday, isSettlement, toDay } from './scirules.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const AUTO_DAYS = 10; // A rent which is due for longer is not sent by itself
const FOLLOWED = ['sending', 'sent', 'delivered', 'accepted', 'disputed'];
const FOLLOWED_DAYS = 400;
const RETRY = ['failed', 'rejected']; // It was never issued
// Reasons of the refusals accepted by the French platforms
export const REFUSALS = ['TX_TVA_ERR', 'MONTANTTOTAL_ERR', 'CALCUL_ERR', 'NON_CONFORME', 'DOUBLON', 'DEST_ERR', 'TRANSAC_INC', 'EMMET_INC', 'CONTRAT_TERM', 'DOUBLE_FACT', 'CMD_ERR', 'ADR_ERR', 'REF_CT_ABSENT'];
const isSame = (a, b) => String(a) === String(b);
const cut = (value, max) => (value ? String(value).slice(0, max) : undefined);

/** What the expense or the operation keeps of its invoice. The plan of this service is invoiced here too, without partner. */
const getSource = ({ partner, number, date }) => (number ? { number, date, ...(partner && { supplier: partner.name, ...(/^\d{9}/.test(partner.siren) && { siren: partner.siren.slice(0, 9) }) }) } : undefined);

/**
 * Electronic invoices, through a registered platform that the condominium or the SCI chose. It is optional: without it, nothing changes and the
 * file of an invoice can be downloaded. An SCI sends the rents with VAT of its professional tenants. Everybody receives the ones of the suppliers.
 */
export default class EInvoiceService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.connectors = new Connectors('einvoice', container);
  }

  getProvider(provider) {
    return this.container.get('module').find('einvoice', provider);
  }

  /* ---- Accounts ---- */

  /** Only one platform: the invoices are received by the one which is in the national directory. */
  async saveAccount(condo, provider, values) {
    if ((await accounts.getAll(condo._id, { kind: 'einvoice', provider: { $ne: String(provider) } })).length > 0) {
      throw new RuleError('einvoice_platform', 'Disconnect the other platform first.');
    }
    const siren = condo.type === 'sci' ? condo.company.siren : condo.siren;
    return this.connectors.save(condo._id, provider, values, siren);
  }

  removeAccount(condo, provider) {
    return this.connectors.remove(condo._id, provider);
  }

  async getPlatform(condoid) {
    const [platform] = await this.connectors.getUsable(condoid);
    return platform;
  }

  async getAll(condo, direction) {
    return einvoices.getAll(condo._id, { ...(['in', 'out'].includes(direction) && { direction }) }, { date: -1, _id: -1 });
  }

  /* ---- Sent ---- */

  async prepareCall(condo, callid) {
    const call = await sci.rentcalls.getById(condo._id, id(callid.toString()));
    const lease = call && await sci.leases.getById(condo._id, call.lease);
    if (condo.type !== 'sci' || !lease) {
      throw new InvalidRequestError('Unknown rent.');
    }
    const { siren, address } = condo.company;
    if (!call.number || !lease.vat || !siren || !lease.business?.siren) {
      throw new RuleError('einvoice_data', 'The rent must have an invoice number and the VAT, and both companies a SIREN number.');
    }
    const property = await sci.properties.getById(condo._id, lease.property);
    const [account] = await this.container.get('bank').getAccounts(condo);
    const amount = roundAmount(call.rent + call.charges);
    let preceding;
    if (call.corrects) {
      preceding = await this.container.get('rental').getInvoice(condo._id, call.corrects);
    } else if (amount < 0) {
      // A credit note refers to the invoice it corrects: the last one of the period
      const [last] = await sci.rentcalls.getAll(condo._id, { lease: lease._id, type: 'rent', number: { $exists: true }, fromdate: { $lte: call.todate } }, { fromdate: -1 });
      preceding = last && { number: last.number, date: (await einvoices.getAll(condo._id, { call: last._id }))[0]?.date || last.fromdate };
    }
    const period = !isSettlement(call) ? call.period : 'année ' + call.period;
    const where = property?.label ? ' - ' + property.label : '';
    return {
      call, lease,
      invoice: {
        number: call.number, date: getToday(), duedate: call.duedate, from: call.covers?.fromdate || call.fromdate, to: call.covers?.todate || call.todate, rate: lease.vat, vat: call.vat || 0, iban: account?.iban, bic: account?.bic, preceding,
        seller: { name: condo.name, siren, address }, buyer: { name: lease.business.name, siren: lease.business.siren, address: property?.address },
        lines: [{ label: 'Loyer ' + period + where, amount: call.rent }, { label: (!isSettlement(call) ? 'Charges ' : 'Régularisation des charges ') + period + where, amount: call.charges }]
      }
    };
  }

  /** To check it, or to send it by hand to another platform: only the data, or a PDF with the data inside (Factur-X). */
  async getFile(condo, callid, format = undefined) {
    const { invoice } = await this.prepareCall(condo, callid);
    return format === 'pdf' ? this.createPDF(invoice) : Buffer.from(buildInvoice(invoice), 'utf8');
  }

  async createPDF(invoice) {
    return embedInvoice(await this.container.get('document').renderPDF(renderInvoice(invoice)), invoice);
  }

  send(condo, callid) {
    return runAlone('einvoice' + callid, async () => {
      const platform = await this.getPlatform(condo._id);
      if (!platform) {
        throw new RuleError('connector_missing', 'This provider is not connected.');
      }
      const { call, lease, invoice } = await this.prepareCall(condo, callid);
      return this.submit(condo, platform, invoice, { call: call._id }, { lease: lease._id });
    });
  }

  async sendFee(hoa, body, reserve, individual = false) {
    const { error, value } = Joi.object({
      number: Joi.string().trim().max(80).required(),
      label: Joi.string().trim().max(200).required(),
      from: Joi.date().iso().required(), to: Joi.date().iso().min(Joi.ref('from')).required(),
      duedate: Joi.date().iso().min(getToday()).required(),
      amount: Joi.number().positive().max(1e9).precision(2).required(),
      rate: Joi.number().positive().max(100).precision(2).required(),
      name: Joi.string().trim().max(200).required(), siren: individual ? Joi.forbidden() : Joi.string().pattern(/^\d{9}$/).required(),
      address: models.address.required()
    }).validate(body);
    if (error || !hoa.address || hoa.address.country !== 'FR' || value.address.country !== 'FR' || (!individual && !isSiren(value.siren)) || value.siren === hoa.siren || !hoa.siren || hoa.profile !== 'professional') {
      throw new InvalidRequestError('Invalid fee invoice or missing French billing address.');
    }
    const { name, siren, address, label, amount, number, from, to, duedate, rate } = value;
    const invoice = {
      number, from, to, duedate, date: getToday(), rate, vat: roundAmount(amount * rate / 100),
      seller: { name: hoa.name, siren: hoa.siren, address: hoa.address }, buyer: { name, ...(siren && { siren }), address },
      lines: [{ label, amount }]
    };
    return runAlone('fee' + hoa._id, async () => {
      if (individual) {
        const source = { fee: number, test: false };
        if (await einvoices.count(hoa._id, source)) throw new RuleError('einvoice_sent', 'This number is already reserved.');
        const pdf = await this.container.get('document').renderPDF(renderInvoice(invoice));
        return db.transaction(async () => {
          const row = await this.saveOutgoing(hoa, { provider: 'local', test: false }, invoice, source, { billing: invoice }, 'issued');
          await db.get('feepdfs').insert({ _id: row._id, hoa: hoa._id, file: pdf.toString('base64') });
          await reserve(row);
          return row;
        });
      }
      const platform = await this.getPlatform(hoa._id);
      if (!platform) throw new RuleError('connector_missing', 'This provider is not connected.');
      return this.submit(hoa, platform, invoice, { fee: number, test: platform.test }, { billing: invoice }, reserve);
    });
  }

  saveOutgoing(condo, platform, invoice, source, details, state = 'sending') {
    const { total, tax, isCredit } = getAmounts(invoice);
    return einvoices.create({
      condo: condo._id, direction: 'out', provider: platform.provider, test: platform.test, state, events: [], number: invoice.number, date: invoice.date, duedate: invoice.duedate, credit: isCredit,
      partner: { name: invoice.buyer.name, siren: invoice.buyer.siren }, total, vat: tax, ...source, ...details, collected: 0, checked: new Date()
    });
  }

  async submit(condo, platform, invoice, source, details, reserve) {
    const [previous] = await einvoices.getAll(condo._id, source);
    if (previous?.fee) throw new RuleError('einvoice_sent', 'This number is already reserved.');
    // What was sent to the test platform can be sent again for real
    if (previous && !RETRY.includes(previous.state) && !(previous.test && !platform.test)) {
      throw new RuleError('einvoice_sent', 'This invoice was already sent.');
    }
    // The platform already has it, with its date, but could not send it
    const known = previous?.state === 'failed' && previous.reference && previous.provider === platform.provider && previous.test === platform.test ? previous : undefined;
    if (known) {
      invoice.date = known.date;
    }
    if (previous) await einvoices.remove(condo._id, source);
    const save = () => this.saveOutgoing(condo, platform, invoice, source, details);
    const created = reserve && !platform.test ? await db.transaction(async () => {
      const row = await save();
      await reserve(row);
      return row;
    }) : await save();
    try {
      const { reference, state, reason } = await this.getProvider(platform.provider).send(await this.connectors.getCredentials(condo._id, platform.provider), {
        id: created._id.toString(), xml: buildInvoice(invoice), createPDF: () => this.createPDF(invoice), reference: known?.reference
      });
      await einvoices.set(condo._id, created._id, { reference, ...(state && { state }), ...(reason && { reason: cut(reason, 500) }) });
    } catch (error) {
      if (!error.code) {
        this.logger.error(error);
      }
      // Without any answer, it may have arrived: the manager checks it on the platform before sending it again
      await einvoices.set(condo._id, created._id, { state: 'failed', error: typeof error.code === 'string' ? error.code : 'mail_unreachable', ...(error.reference && { reference: error.reference }), ...(error.details?.reason && { reason: cut(error.details.reason, 500) }) });
    }
    return einvoices.getById(condo._id, created._id);
  }

  /** An invoice which was issued cannot disappear: it needs a credit note. */
  async isIssued(condoid, callid) {
    return await einvoices.count(condoid, { call: callid, test: false, state: { $nin: RETRY } }) > 0;
  }

  async getDate(condoid, callid) {
    return (await einvoices.getAll(condoid, { call: callid, state: { $nin: RETRY } }))[0]?.date;
  }

  /** What happened to it since, and the payments to declare. */
  refresh(condo, { _id }) {
    return runAlone('einvoice' + _id, async () => {
      const invoice = await einvoices.getById(condo._id, _id);
      const platform = this.getProvider(invoice.provider);
      const credentials = await this.connectors.getCredentials(condo._id, invoice.provider);
      const { state, reason, events } = await platform.getStatus(credentials, invoice.reference);
      const known = new Set(invoice.events.map(({ code, date }) => code + date.toISOString()));
      const added = events.filter(({ code, date }) => !known.has(code + date.toISOString()) && code !== invoice.events.at(-1)?.code).map((event) => ({ ...event, reason: cut(event.reason, 500) }));
      await einvoices.set(condo._id, _id, {
        state, checked: new Date(), events: [...invoice.events, ...added.map(({ reason: text, ...event }) => ({ ...event, ...(text && { reason: text }) }))].slice(-50), ...(reason && { reason: cut(reason, 500) })
      });
      if (state !== invoice.state && ['refused', 'rejected', 'disputed'].includes(state)) {
        await this.notify(condo, invoice, 'einvoice_refused');
      }
      if (['sent', 'delivered', 'accepted'].includes(state) && invoice.call && !invoice.credit) {
        await this.declarePayment(condo, invoice, platform, credentials);
      }
      return einvoices.getById(condo._id, _id);
    });
  }

  async declarePayment(condo, { _id, call: callid, lease: leaseid, collected = 0 }, platform, credentials) {
    const lease = await sci.leases.getById(condo._id, leaseid);
    const call = lease && (await this.container.get('rental').getAccount(lease)).calls.find((item) => isSame(item._id, callid));
    const amount = roundAmount((call?.paid || 0) - collected);
    if (amount > 0) {
      await platform.collect(credentials, (await einvoices.getById(condo._id, _id)).reference, { amount, date: toDay(call.lastpayment), rate: lease.vat, complete: call.remaining <= 0 });
      await einvoices.set(condo._id, _id, { collected: call.paid });
    }
  }

  /** The rents of the leases for which the manager chose it. */
  async sendAutomatically(condo) {
    for (const { _id, business } of await sci.leases.getAll(condo._id, { einvoice: true, vat: { $exists: true } })) {
      const known = new Set((await einvoices.getAll(condo._id, { lease: _id })).map(({ call }) => String(call)));
      const calls = await sci.rentcalls.getAll(condo._id, { lease: _id, number: { $exists: true }, duedate: { $gte: addDays(new Date(), -AUTO_DAYS) } }, { duedate: 1 });
      for (const call of calls.filter((item) => !known.has(item._id.toString()) && toDay(item.created) <= new Date())) {
        try {
          const { state, ...invoice } = await this.send(condo, call._id);
          if (RETRY.includes(state)) {
            await this.notify(condo, invoice, 'einvoice_refused');
          }
        } catch (error) {
          // The other invoices do not wait for this one, and the managers are told once
          this.logger.warn('The invoice ' + call.number + ' is not sent: ' + error.message);
          if (!call.einvoicenotified) {
            await sci.rentcalls.set(condo._id, call._id, { einvoicenotified: new Date() });
            await this.notify(condo, { number: call.number, partner: { name: business?.name || '?' }, direction: 'out' }, 'einvoice_refused');
          }
        }
      }
    }
  }

  /* ---- Received ---- */

  async receive(condo, { provider, test }) {
    const known = (await einvoices.getAll(condo._id, { direction: 'in', provider, test })).map(({ reference }) => reference);
    let count = 0;
    for (const { partner, duedate, ...invoice } of await this.getProvider(provider).getReceived(await this.connectors.getCredentials(condo._id, provider), known)) {
      if (known.includes(invoice.reference)) {
        continue;
      }
      const { name, ...ids } = partner;
      const created = await einvoices.create({
        condo: condo._id, direction: 'in', provider, test, state: 'received', events: [{ code: 'received', date: new Date() }], ...invoice, number: cut(invoice.number, 100) || '?', ...(duedate && { duedate }),
        partner: { name: cut(name, 300), ...Object.fromEntries(Object.entries(ids).filter(([, value]) => value).map(([key, value]) => [key, cut(value, { siren: 20, vat: 30, iban: 34 }[key])])) }
      });
      count++;
      await this.notify(condo, created, 'einvoice_received');
    }
    return count;
  }

  async getOne(condo, einvoiceid) {
    const invoice = await einvoices.getById(condo._id, id(einvoiceid.toString()));
    if (!invoice) {
      throw new InvalidRequestError('Unknown invoice.');
    }
    return invoice;
  }

  async readFile(condo, einvoiceid) {
    const { document, provider, reference, direction } = await this.getOne(condo, einvoiceid);
    if (provider === 'local') {
      const row = await db.get('feepdfs').findOne({ _id: id(einvoiceid.toString()), hoa: condo._id });
      return row && Buffer.from(row.file, 'base64');
    }
    const documents = this.container.get('document');
    if (document && await documents.getById(condo._id, document, { manager: true })) {
      return documents.readFile(condo._id, document);
    }
    if (!reference) {
      return null;
    }
    const content = await this.getProvider(provider).getPDF(await this.connectors.getCredentials(condo._id, provider), reference, direction === 'out');
    if (content.subarray(0, 5).toString('latin1') !== '%PDF-') {
      throw new RuleError('file_type', 'The platform did not give a PDF file.');
    }
    return content;
  }

  /** Keep the invoice, and expect its payment. Without `values`, only the document is kept: it is already in the books. */
  record(condo, einvoiceid, { values } = {}) {
    return runAlone('einvoice' + einvoiceid, async () => {
      const invoice = await this.getOne(condo, einvoiceid);
      if (invoice.direction !== 'in' || invoice.state !== 'received') {
        throw new RuleError('einvoice_done', 'This invoice is already done.');
      }
      if (values && invoice.credit) {
        throw new RuleError('einvoice_credit', 'A credit note is recorded with the refund of the supplier.');
      }
      const documents = this.container.get('document');
      const file = await documents.writeFile(condo._id, await this.readFile(condo, einvoiceid));
      try {
        const label = String(values?.label ?? '').trim() || invoice.partner.name + ' - ' + invoice.number;
        await change(condo._id, async () => {
          await documents.create(condo._id, file, { name: 'Facture ' + invoice.partner.name + ' ' + invoice.number, filetype: 'pdf', category: 'invoices', forusers: [] });
          const item = values && !invoice.test ? await (condo.type === 'sci' ? this.createOperation(condo, invoice, { ...values, label, document: file }) : this.createExpense(condo, invoice, { ...values, label, document: file })) : undefined;
          await einvoices.set(condo._id, invoice._id, { state: 'recorded', document: file, ...(item && { item: item._id }) });
        });
      } catch (error) {
        await documents.removeFile(condo._id, file);
        throw error;
      }
      return { recorded: 1 };
    });
  }

  /** Expected on the bank account, on its due date. */
  createOperation(condo, { total, date, duedate, vat, ...invoice }, { category, label, property, key, recoverable, document }) {
    return this.container.get('scioperation').create(condo._id, {
      date: duedate || date, category, label: label.slice(0, 200), amount: total, state: 'draft', property, key, recoverable, document, ...(vat > 0 && isVatLiable(condo.company) && { vat }), invoice: getSource({ ...invoice, date })
    });
  }

  async createExpense(condo, { total, date, ...invoice }, { category, label, division, budget, document }) {
    if (!category) {
      throw new InvalidRequestError('The category is required.');
    }
    const day = toDay(date);
    // Received after the closing of its year: an expense of today
    const isOpen = day > getToday() || await this.container.get('funding').findExercise(condo._id, day).then(() => true, () => false);
    return this.container.get('expense').createExpense(condo._id, {
      category, label, fromdate: isOpen ? day : getToday(), amount: total, frequency: { type: 'once', factor: 1 }, division: division || { type: 'fraction' }, ...(budget && { budget }), ...(document && { document: document.toString() }), invoice: getSource({ ...invoice, date })
    });
  }

  refuse(condo, einvoiceid, { code, text }) {
    return runAlone('einvoice' + einvoiceid, async () => {
      const invoice = await this.getOne(condo, einvoiceid);
      if (invoice.direction !== 'in' || invoice.state !== 'received') {
        throw new RuleError('einvoice_done', 'This invoice is already done.');
      }
      const reason = cut(String(text ?? '').trim(), 300);
      if (!REFUSALS.includes(code) || !reason) {
        throw new InvalidRequestError('The reason is required.');
      }
      await this.getProvider(invoice.provider).refuse(await this.connectors.getCredentials(condo._id, invoice.provider), invoice.reference, { code, text: reason });
      return einvoices.set(condo._id, invoice._id, { state: 'refused', reason, events: [...invoice.events, { code: 'refused', date: new Date(), reason }] });
    });
  }

  forgetDocument(condoid, docid) {
    return einvoices.collection.update({ condo: sci.toId(condoid), document: sci.toId(docid) }, { $unset: { document: '' } });
  }

  /* ---- Every hour ---- */

  async readNow(condo) {
    const platform = await this.getPlatform(condo._id);
    if (!platform) {
      throw new RuleError('connector_missing', 'This provider is not connected.');
    }
    const received = await this.receive(condo, platform);
    await this.follow(condo, platform, 0);
    return { received };
  }

  async follow(condo, { provider, test }, wait = 0) {
    const now = Date.now();
    const list = await einvoices.getAll(condo._id, {
      direction: 'out', provider, test, state: { $in: FOLLOWED }, reference: { $exists: true }, created: { $gt: new Date(now - FOLLOWED_DAYS * DAY) }, checked: { $lte: new Date(now - wait) }
    });
    for (const invoice of list) {
      try {
        await this.refresh(condo, invoice);
      } catch (error) {
        this.logger.warn('The invoice #' + invoice._id + ' is not checked: ' + error.message);
      }
    }
  }

  async runHourly() {
    for (const { condo: condoid } of await accounts.collection.find({ kind: 'einvoice' })) {
      const condo = await condominiums.getById(condoid) || await hoas.getById(condoid);
      if (condo?.owner && condo.profile !== 'professional') continue;
      const platform = condo && !condo.archived ? await this.getPlatform(condoid) : undefined;
      if (platform) {
        for (const task of [() => this.receive(condo, platform), () => condo.type === 'sci' && this.sendAutomatically(condo), () => this.follow(condo, platform, 0.9 * HOUR)]) {
          try {
            await task();
          } catch (error) {
            this.logger.warn('The electronic invoices of condominium #' + condoid + ' are not read: ' + error.message);
          }
        }
      }
    }
  }

  async notify(condo, { number, partner, direction }, type) {
    try {
      await this.container.get('notification').pushNotificationToUsers(condo.profile === 'professional' ? [String(condo.owner)] : await this.container.get('condominium').getManagers(condo), {
        title: 'notif.' + type, description: 'notif.' + type + '_descr', ...(condo.profile !== 'professional' && { condo: condo._id }), icon: type === 'einvoice_received' ? 'receipt-text-arrow-left' : 'receipt-text-remove', category: 'other',
        label: partner.name + ' - ' + number, route: condo.profile === 'professional' ? '/hoa/' + condo._id + '/settings?tab=invoices' : '/condominium/' + condo._id + '/einvoices' + (direction === 'out' ? '?tab=out' : '')
      });
    } catch (error) {
      this.logger.error(error);
    }
  }

  async getSuggestions(condo) {
    const count = await einvoices.count(condo._id, { direction: 'in', state: 'received' });
    return count > 0 ? [{ type: 'einvoices', count }] : [];
  }
}
