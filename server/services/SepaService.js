import { XMLBuilder } from 'fast-xml-parser';
import { id } from '../db/connection.js';
import { batches, creditors, mandates } from '../db/bank.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { cleanIban, getMod97, isIban } from './bankformats.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change } from './lock.js';
import { addDays, addMonths, getToday, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const UNUSED_MONTHS = 36; // A mandate without any direct debit during this time is over
const NAMESPACE = 'urn:iso:std:iso:20022:tech:xsd:pain.008.001.08';

/** Only the basic Latin characters are accepted by every bank. */
export const toBasicText = (value, max) => String(value ?? '').replace(/œ/g, 'oe').replace(/Œ/g, 'Oe').replace(/æ/g, 'ae').replace(/Æ/g, 'Ae').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'")
  .replace(/[^a-zA-Z0-9/\-?:().,'+ ]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\/+|\/\/+/g, '').slice(0, max).trim();
/** The identifier of a creditor, given by its bank: the three characters after its key are not a part of the check. */
export const isCreditorId = (value) => /^[A-Z]{2}\d{2}[A-Z0-9]{3}[A-Z0-9]{1,28}$/.test(value) && getMod97(value.slice(7) + value.slice(0, 4)) === 1;
const isBic = (value) => /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(value);

const getAddress = ({ postalcode, city, country }) => ({ ...(postalcode && { PstCd: toBasicText(postalcode, 16) }), TwnNm: toBasicText(city, 35), Ctry: country });
const getAgent = (bic) => ({ FinInstnId: bic ? { BICFI: bic } : { Othr: { Id: 'NOTPROVIDED' } } });

/** The file that the bank of the creditor expects: ISO 20022 pain.008, version 2019. */
export function buildDirectDebits({ creditor, batch, created = new Date() }) {
  const total = sum(batch.lines.map(({ amount }) => amount)).toFixed(2);
  const reference = 'DD' + batch._id.toString() + '-' + batch.num;
  const document = {
    '?xml': { '@version': '1.0', '@encoding': 'UTF-8' },
    Document: {
      '@xmlns': NAMESPACE,
      CstmrDrctDbtInitn: {
        GrpHdr: { MsgId: reference, CreDtTm: created.toISOString().slice(0, 19), NbOfTxs: batch.lines.length, CtrlSum: total, InitgPty: { Nm: toBasicText(creditor.name, 70) } },
        PmtInf: {
          PmtInfId: reference, PmtMtd: 'DD', BtchBookg: 'true', NbOfTxs: batch.lines.length, CtrlSum: total,
          PmtTpInf: { SvcLvl: { Cd: 'SEPA' }, LclInstrm: { Cd: 'CORE' }, SeqTp: 'RCUR' },
          ReqdColltnDt: batch.date.toISOString().slice(0, 10),
          Cdtr: { Nm: toBasicText(creditor.name, 70), PstlAdr: getAddress(creditor) },
          CdtrAcct: { Id: { IBAN: creditor.iban } }, CdtrAgt: getAgent(creditor.bic), ChrgBr: 'SLEV',
          CdtrSchmeId: { Id: { PrvtId: { Othr: { Id: creditor.ics, SchmeNm: { Prtry: 'SEPA' } } } } },
          DrctDbtTxInf: batch.lines.map(({ amount, details }, index) => ({
            PmtId: { EndToEndId: toBasicText('E' + batch._id.toString().slice(-12) + '-' + batch.num + '-' + (index + 1), 35) },
            InstdAmt: { '@Ccy': 'EUR', '#text': amount.toFixed(2) },
            DrctDbtTx: { MndtRltdInf: { MndtId: details.reference, DtOfSgntr: new Date(details.signed).toISOString().slice(0, 10) } },
            DbtrAgt: getAgent(details.bic),
            Dbtr: { Nm: toBasicText(details.name, 70), PstlAdr: getAddress(details) },
            DbtrAcct: { Id: { IBAN: details.iban } },
            RmtInf: { Ustrd: toBasicText(batch.label, 140) }
          }))
        }
      }
    }
  };
  return new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@', format: true, suppressEmptyNode: true }).build(document);
}

/** Direct debits of the owners of a condominium, or of the tenants of an SCI, with their written agreement. */
export default class SepaService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  clean(values, field) {
    const iban = cleanIban(values.iban);
    const bic = String(values.bic ?? '').replace(/\s+/g, '').toUpperCase() || undefined;
    if (!iban || !isIban(iban)) {
      throw new RuleError('iban', 'The IBAN is not valid.');
    }
    if (bic && !isBic(bic)) {
      throw new RuleError('bic', 'The BIC is not valid.');
    }
    if (!toBasicText(values.name, 70) || !toBasicText(values.city, 35)) {
      throw new InvalidRequestError('The name and the city are required.');
    }
    return { ...field, name: values.name, iban, bic, city: values.city, postalcode: values.postalcode, country: String(values.country || 'FR') };
  }

  async getCreditor(condo) {
    const [creditor] = await creditors.getAll(condo._id);
    return creditor || null;
  }

  async saveCreditor(condo, values) {
    const ics = String(values.ics ?? '').replace(/\s+/g, '').toUpperCase();
    if (!isCreditorId(ics)) {
      throw new RuleError('ics', 'The SEPA creditor identifier is not valid.');
    }
    const creditor = this.clean(values, { ics, condo: condo._id });
    const previous = await this.getCreditor(condo);
    return previous ? creditors.update(condo._id, previous._id, creditor) : creditors.create(creditor);
  }

  /* ---- Mandates ---- */

  isUsable({ revoked, used, signed }) {
    return !revoked && addMonths(used || signed, UNUSED_MONTHS) > new Date();
  }

  async getMandates(condo) {
    const dues = await this.container.get('late').getDues(condo);
    return (await mandates.getAll(condo._id)).map((mandate) => {
      const target = dues.get(mandate.target.toString());
      return { ...mandate, usable: this.isUsable(mandate) && !!target, label: target?.label, due: target?.due ?? 0 };
    });
  }

  async saveMandate(condo, values, mandateid = undefined) {
    const previous = mandateid && await mandates.getById(condo._id, id(mandateid.toString()));
    if (mandateid && !previous) {
      return null;
    }
    const target = previous?.target || (values.target && id(values.target.toString()));
    const targets = await this.container.get('late').getDues(condo);
    if (!target || !targets.has(target.toString())) {
      throw new InvalidRequestError('Unknown estate or lease.');
    }
    if (!(toDay(values.signed) <= getToday())) {
      throw new RuleError('mandate_signed', 'The date of the signature is required, and is not in the future.');
    }
    return change(condo._id, async () => {
      const all = await mandates.getAll(condo._id);
      if (!previous && all.some((other) => isSame(other.target, target) && !other.revoked)) {
        throw new RuleError('mandate_exists', 'There is already a mandate: revoke it first.');
      }
      // The tenant or the owner has this reference on what they signed
      const next = Math.max(0, ...all.map(({ reference }) => Number(reference.match(/-(\d+)$/)?.[1]) || 0)) + 1;
      const reference = toBasicText(values.reference || previous?.reference || condo._id.toString().slice(-8).toUpperCase() + '-' + next, 35).replace(/\s/g, '');
      if (all.some((other) => other.reference === reference && !isSame(other._id, previous?._id))) {
        throw new RuleError('mandate_reference', 'The reference is already used.');
      }
      const mandate = this.clean(values, { condo: condo._id, target, reference, signed: toDay(values.signed), revoked: previous?.revoked, used: previous?.used });
      return previous ? mandates.update(condo._id, previous._id, mandate) : mandates.create(mandate);
    });
  }

  revoke(condo, mandateid) {
    return mandates.set(condo._id, id(mandateid.toString()), { revoked: new Date() });
  }

  revokeAll(condoid, target) {
    return mandates.collection.update({ condo: condoid, target, revoked: { $exists: false } }, { $set: { revoked: new Date() } });
  }

  /* ---- Files ---- */

  async getBatches(condo) {
    return (await batches.getAll(condo._id, {}, { num: -1 })).map((batch) => ({ ...batch, total: sum(batch.lines.map(({ amount }) => amount)) }));
  }

  async getBatch(condo, batchid) {
    const batch = await batches.getById(condo._id, id(batchid.toString()));
    if (!batch) {
      throw new InvalidRequestError('Unknown direct debits.');
    }
    return { ...batch, total: sum(batch.lines.map(({ amount }) => amount)) };
  }

  /** What each mandate would pay on a day, without what the previous files already ask. */
  async getProposal(condo, date) {
    const dues = await this.container.get('late').getDues(condo, date || new Date());
    const asked = (await batches.getAll(condo._id, { state: 'created' })).flatMap(({ lines }) => lines);
    return (await mandates.getAll(condo._id)).filter((mandate) => this.isUsable(mandate) && dues.has(mandate.target.toString())).map(({ _id, target, reference, name }) => {
      const { label, due } = dues.get(target.toString());
      return { mandate: _id, reference, name, label, amount: Math.max(0, roundAmount(due - sum(asked.filter((line) => isSame(line.target, target)).map(({ amount }) => amount)))) };
    });
  }

  createBatch(condo, { date, label, lines }) {
    return change(condo._id, async () => {
      if (!await this.getCreditor(condo)) {
        throw new RuleError('sepa_creditor', 'The creditor is not configured.');
      }
      const day = toDay(date);
      if (!(day > getToday()) || day > addDays(new Date(), 90)) {
        throw new RuleError('sepa_date', 'The date must be in the next three months.');
      }
      const known = (await mandates.getAll(condo._id)).filter((mandate) => this.isUsable(mandate));
      // The owner can change before the bank pays
      const dues = condo.type === 'sci' ? new Map() : await this.container.get('late').getDues(condo);
      const selected = (lines || []).filter(({ amount }) => Number(amount) > 0).map(({ mandate: mandateid, amount }) => {
        const mandate = known.find(({ _id }) => isSame(_id, mandateid));
        if (!mandate) {
          throw new InvalidRequestError('Unknown mandate.');
        }
        const { _id, target, reference, signed, name, iban, bic, city, postalcode, country } = mandate;
        // As they are today: the file can be downloaded again later
        const payer = dues.get(target.toString())?.owner;
        return { mandate: _id, target, ...(payer && { payer }), amount: roundAmount(Number(amount)), details: { reference, signed, name, iban, ...(bic && { bic }), city, ...(postalcode && { postalcode }), country } };
      });
      if (selected.length === 0 || new Set(selected.map(({ mandate }) => mandate.toString())).size < selected.length || !toBasicText(label, 100)) {
        throw new InvalidRequestError('The label and different mandates are required.');
      }
      const num = Math.max(0, ...(await batches.getAll(condo._id)).map((batch) => batch.num)) + 1;
      this.logger.info('Creating direct debits ' + num + ' of condominium #' + condo._id);
      return batches.create({ condo: condo._id, num, date: day, label, state: 'created', lines: selected });
    });
  }

  async getFile(condo, batchid) {
    const batch = await this.getBatch(condo, batchid);
    const creditor = await this.getCreditor(condo);
    if (!creditor) {
      throw new RuleError('sepa_creditor', 'The creditor is not configured.');
    }
    return { filename: 'prelevements-' + batch.date.toISOString().slice(0, 10) + '-' + batch.num + '.xml', content: buildDirectDebits({ creditor, batch }) };
  }

  /** The bank paid: write it in the books. A payment refused afterwards is a debit of the bank account, for the same person. */
  collect(condo, batchid, { date, number } = {}) {
    return change(condo._id, async () => {
      const batch = await this.getBatch(condo, batchid);
      if (batch.state !== 'created') {
        throw new RuleError('sepa_collected', 'These direct debits are already in the books.');
      }
      const day = toDay(date || batch.date);
      const links = [];
      if (condo.type === 'sci') {
        for (const { target, amount } of batch.lines) {
          links.push((await this.container.get('scioperation').create(condo._id, { date: day, category: 'rent', label: batch.label, amount, lease: target }))._id);
        }
      } else {
        const accounting = this.container.get('accounting');
        const exercise = await this.container.get('funding').findExercise(condo._id, day);
        const bank = number || (await accounting.findAccountingNumberCondoChild(condo.region, 'financial', '512', condo._id))._id;
        const splits = [{ accountnumber: bank, debit: batch.total }];
        for (const { target, amount, payer } of batch.lines) {
          splits.push({ accountnumber: await this.container.get('estatesale').getPayerNumber(condo, target, payer), credit: amount });
        }
        links.push((await accounting.createEntry(condo._id, exercise._id, { label: batch.label, date: day, type: 'payment', linked: true, splits }))._id);
      }
      await batches.set(condo._id, batch._id, { state: 'collected', links });
      for (const { mandate } of batch.lines) {
        await mandates.set(condo._id, mandate, { used: batch.date });
      }
      return { total: batch.total, links };
    });
  }

  /** The operation of an SCI only changes with its direct debits, like the linked entries. */
  async checkOperation(condoid, operationid) {
    if ((await batches.getAll(condoid, { links: operationid })).length > 0) {
      throw new RuleError('operation_debit', 'The operation changes with its direct debits.');
    }
  }

  cancel(condo, batchid) {
    return change(condo._id, async () => {
      const batch = await this.getBatch(condo, batchid);
      await batches.set(condo._id, batch._id, { state: 'created' });
      const result = await batches.unset(condo._id, batch._id, 'links');
      if (condo.type === 'sci') {
        for (const link of batch.links || []) {
          await this.container.get('scioperation').remove(condo._id, link);
        }
      } else {
        await this.container.get('accounting').removeEntries(condo._id, batch.links || []);
      }
      return result;
    });
  }

  async removeBatch(condo, batchid) {
    const { state, _id } = await this.getBatch(condo, batchid);
    if (state !== 'created') {
      throw new RuleError('sepa_collected', 'These direct debits are already in the books.');
    }
    return batches.remove(condo._id, { _id });
  }
}
