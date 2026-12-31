import { inspectContract } from './leaseimport.js';
import { readTemplate, render } from './templates.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getAidPart } from './aidrules.js';
import { getLeaseTerms, getToday, isSettlement } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const NAMES = {
  lease: 'Contrat de location', notice: "Avis d'échéance", revision: 'Révision du loyer', settlement: 'Régularisation des charges', correction: 'Avoir', formalnotice: 'Mise en demeure',
  insurance: "Demande d'attestation d'assurance", guarantee: 'Acte de cautionnement', inspection: 'État des lieux'
};
const MAX_TEXT = 5000;

const clauses = {
  preavisCourt: readTemplate('rental/fr/preavis-court').body,
  etudiant: readTemplate('rental/fr/etudiant').body,
  mobilite: readTemplate('rental/fr/mobilite').body,
  dureeMobilite: readTemplate('rental/fr/duree-mobilite').body,
  mobilier: readTemplate('rental/fr/mobilier').body,
  reconductionMeuble: readTemplate('rental/fr/reconduction-meuble').body,
  reconductionVide: readTemplate('rental/fr/reconduction-vide').body,
  travauxLogement: readTemplate('rental/fr/travaux-logement').body,
  depotMobilite: readTemplate('rental/fr/depot-mobilite').body,
  solidarite: readTemplate('rental/fr/solidarite').body,
  cheque: readTemplate('rental/fr/cheque').body,
  assurance: readTemplate('rental/fr/assurance').body,
  stationnement: readTemplate('rental/fr/stationnement').body,
  parkingIndependant: readTemplate('rental/fr/parking-independant').body,
  residenceSecondaire: readTemplate('rental/fr/residence-secondaire').body,
  inventaire: readTemplate('rental/fr/inventaire').body,
  resiliationLibre: readTemplate('rental/fr/resiliation-libre').body,
  congeProfessionnel: readTemplate('rental/fr/conge-professionnel').body,
  derogatoire: readTemplate('rental/fr/derogatoire').body,
  travauxCommerce: readTemplate('rental/fr/travaux-commerce').body,
  resiliationCommerce: readTemplate('rental/fr/resiliation-commerce').body,
  resiliationLogement: readTemplate('rental/fr/resiliation-logement').body
};

/** Contracts, letters and inspections of a lease: the figures come from the lease, and stay as they were on that day. */
export default class LeaseLetterService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid, leaseid) {
    return sci.letters.getAll(condoid, { lease: leaseid }, { created: -1 });
  }

  /** Everything the page of the document needs. */
  async getById(condo, letterid) {
    const letter = await sci.letters.getById(condo._id, letterid);
    if (!letter) {
      return null;
    }
    const lease = await sci.leases.getById(condo._id, letter.lease);
    const property = lease && await sci.properties.getById(condo._id, lease.property);
    const inspection = letter.inspection && await sci.inspections.getById(condo._id, letter.inspection);
    const previous = inspection?.type === 'out' && (await sci.inspections.getAll(condo._id, { lease: letter.lease, type: 'in' }, { date: -1 }))[0];
    const result = { ...letter, lease, property, inspection, previous: previous || undefined };
    if (letter.kind === 'lease') {
      const depot = lease.kind === 'mobility' ? '' : ', ou pour non-versement du dépôt de garantie';
      result.clauses = { ...clauses, resiliationLogement: render(clauses.resiliationLogement, { depot }) };
    }
    return result;
  }

  /** The texts written by the user, and nothing else. */
  cleanValues(values) {
    const result = {};
    for (const [key, value] of Object.entries(values || {})) {
      if (/^[a-z_]{1,40}$/.test(key) && ['string', 'number', 'boolean'].includes(typeof value) && String(value).length <= MAX_TEXT) {
        result[key] = value;
      }
    }
    return result;
  }

  async getFigures(condo, lease, { kind, call: callid }) {
    const { current, calls } = lease;
    const find = (type) => {
      const call = calls.find(({ _id }) => isSame(_id, callid)) || (callid ? undefined : calls.findLast((item) => item.type === type));
      if (!call || call.type !== type) {
        throw new RuleError('letter_call', 'There is no call for this document.');
      }
      return call;
    };
    const pick = ({ type, period, label, fromdate, todate, covers, duedate, rent, charges, vat, number, total, remaining }) => ({ type, period, label, fromdate, todate, duedate, rent, charges, vat, number, total, remaining, ...covers });
    if (kind === 'notice') {
      const call = find('rent');
      const aid = getAidPart(lease, call);
      return { call: call._id, figures: { ...pick(call), vatrate: lease.vat, late: lease.late, advance: lease.advance, ...(aid > 0 && { aid, office: lease.aid.office }) } };
    }
    if (kind === 'settlement') {
      const call = find('settlement');
      return { call: call._id, figures: { ...pick(call), vatrate: lease.vat, statement: await this.container.get('rental').getChargeStatement(condo._id, lease._id, call.period) } };
    }
    if (kind === 'correction') {
      const call = find('correction');
      const corrects = await this.container.get('rental').getInvoice(condo._id, call.corrects);
      return { call: call._id, figures: { ...pick(call), vatrate: lease.vat, corrects } };
    }
    if (kind === 'revision') {
      const terms = [...lease.terms].sort((a, b) => a.date - b.date);
      const position = terms.findLastIndex(({ index }) => index);
      if (position < 1) {
        throw new RuleError('letter_revision', 'The rent was not revised yet.');
      }
      const first = terms.slice(0, position).findLast(({ index }) => index);
      return { figures: { type: lease.index?.type, date: terms[position].date, rent: terms[position].rent, charges: terms[position].charges, previous: terms[position - 1].rent, index: terms[position].index, before: first?.index } };
    }
    if (kind === 'formalnotice') {
      const late = calls.filter((call) => call.late);
      if (late.length === 0) {
        throw new RuleError('reminder_none', 'Nothing is late.');
      }
      return { figures: { total: lease.late, calls: late.map((call) => ({ ...pick(call), remaining: roundAmount(call.remaining - (call.pending || 0)), type: call.type === 'fee' ? 'fee' : (isSettlement(call) ? 'settlement' : 'rent') })) } };
    }
    return { figures: { ...(current || getLeaseTerms(lease, new Date())), deposit: lease.deposit } };
  }

  /** The lessors in joint ownership: all of them are in the contract, and sign it. */
  async getOwners(condo) {
    if (condo.company.regime !== 'bic') {
      return [];
    }
    const associates = await this.container.get('sci').getAssociates(condo._id);
    const isPlain = associates.every(({ usufruct, bare }) => usufruct === bare);
    return associates.filter(({ usufruct }) => usufruct > 0).map(({ _id, name, usufruct, total }) => ({ associate: _id, name, ...(isPlain && { quota: usufruct / total }) }));
  }

  async importContract(condo, leaseid, content) {
    const lease = await sci.leases.getById(condo._id, leaseid);
    if (!lease) return null;
    const suggestions = await inspectContract(content);
    const letter = await sci.letters.create({
      condo: condo._id, lease: lease._id, kind: 'lease', imported: true, date: getToday(), values: { suggestions }
    });
    const documents = this.container.get('document');
    let doc;
    try {
      doc = await documents.upload(condo, content, {
        name: NAMES.lease + ' - ' + this.container.get('rental').getTenantName(lease), category: 'rentals', readers: []
      });
      await sci.letters.set(condo._id, letter._id, { document: doc._id });
      return { ...letter, document: doc._id };
    } catch (error) {
      await sci.letters.remove(condo._id, { _id: letter._id });
      if (doc) await documents.remove(condo._id, doc._id);
      throw error;
    }
  }

  async create(condo, leaseid, { kind, values, call, inspection }) {
    const lease = await this.container.get('rental').getById(condo._id, sci.toId(leaseid));
    if (!lease) {
      return null;
    }
    if (!(kind in NAMES)) {
      throw new InvalidRequestError('Unknown document.');
    }
    // Its rules depend on the department, and most of them cannot be changed by the contract
    if (kind === 'lease' && lease.kind === 'rural') {
      throw new RuleError('letter_rural', 'The contract of a rural lease is not written here.');
    }
    let visit;
    if (kind === 'inspection') {
      visit = inspection && await sci.inspections.getById(condo._id, sci.toId(inspection));
      if (!visit || !isSame(visit.lease, lease._id)) {
        throw new InvalidRequestError('Unknown inspection.');
      }
    }
    const { figures, call: callid } = await this.getFigures(condo, lease, { kind, call });
    const owners = await this.getOwners(condo);
    const letter = await sci.letters.create({
      condo: condo._id, lease: lease._id, kind, date: getToday(), values: { ...this.cleanValues(values), figures, ...(owners.length > 1 && { owners }) }, ...(callid && { call: callid }), ...(visit && { inspection: visit._id })
    });
    try {
      const documents = this.container.get('document');
      const user = await this.container.get('fundraising').getManagerUser(condo);
      const doc = await documents.generatePDF(condo._id, 'letter', { condoid: condo._id, letterid: letter._id }, { ...user, language: 'fr' }, '#letter');
      // Only for the managers, as the receipts
      await documents.create(condo._id, doc._id, {
        name: [kind === 'correction' && figures.total > 0 ? 'Facture complémentaire' : NAMES[kind], figures.period, this.container.get('rental').getTenantName(lease)].filter(Boolean).join(' - '), filetype: doc.filetype, category: 'rentals', forusers: []
      });
      await sci.letters.set(condo._id, letter._id, { document: doc._id });
      return { ...letter, document: doc._id };
    } catch (error) {
      await sci.letters.remove(condo._id, { _id: letter._id });
      throw error;
    }
  }

  async send(condo, letterid) {
    const letter = await this.getById(condo, letterid);
    if (!letter?.document) {
      return null;
    }
    const result = await this.sendDocument(condo, letter.lease, letter.document, letter.kind, letter.values.figures?.period);
    await sci.letters.collection.update({ condo: condo._id, _id: letter._id }, { $push: { sent: new Date() } });
    return result;
  }

  async sendDocument(condo, lease, documentid, kind, period) {
    const contact = this.container.get('externalcontact');
    const documents = this.container.get('document');
    const doc = await documents.getById(condo._id, documentid, { manager: true });
    const tenants = lease.tenants.filter(({ email }) => email);
    if (!doc || tenants.length === 0 || !contact.canSend()) {
      throw new RuleError('reminder_unsent', 'The tenant has no email address, or the emails are not configured.');
    }
    const property = await sci.properties.getById(condo._id, lease.property);
    const file = { filename: doc.name.replace(/[^\p{L}\p{N} .-]+/gu, ' ') + '.pdf', path: documents.getPath(doc) };
    const link = kind === 'notice' ? await this.container.get('payment').getLeaseLink(condo, lease._id) : undefined;
    const sent = await Promise.all(tenants.map((tenant) => contact.sendLeaseDocument(tenant, { kind, link, period, file, condoname: condo.name, property: property?.label, documentname: doc.name })));
    if (!sent.some(Boolean)) {
      throw new RuleError('reminder_unsent', 'The email cannot be sent.');
    }
    return { sent: tenants.length };
  }

  /** The document itself stays in the documents. */
  remove(condoid, letterid) {
    return sci.letters.remove(condoid, { _id: letterid });
  }

  forgetDocument(condoid, docid) {
    return sci.letters.collection.update({ condo: sci.toId(condoid), document: sci.toId(docid) }, { $unset: { document: '', 'values.suggestions': '' } });
  }

  /* ---- Inspections ---- */

  getInspections(condoid, leaseid) {
    return sci.inspections.getAll(condoid, { lease: leaseid }, { date: 1 });
  }

  async saveInspection(condoid, values, inspectionid = undefined) {
    const previous = inspectionid && await sci.inspections.getById(condoid, inspectionid);
    if (inspectionid && !previous) {
      return null;
    }
    const inspection = sci.inspections.validate({ meters: [], keys: [], rooms: [], ...values, lease: previous?.lease || values.lease, condo: condoid });
    if (!await sci.leases.getById(condoid, inspection.lease)) {
      throw new InvalidRequestError('Unknown lease.');
    }
    // It is signed on paper: what was generated does not change anymore
    if (previous && await sci.letters.count(condoid, { inspection: inspectionid, document: { $exists: true } }) > 0) {
      throw new RuleError('inspection_used', 'The document of this inspection already exists.');
    }
    return previous ? sci.inspections.update(condoid, inspectionid, inspection) : sci.inspections.create(inspection);
  }

  async removeInspection(condoid, inspectionid) {
    if (await sci.letters.count(condoid, { inspection: inspectionid, document: { $exists: true } }) > 0) {
      throw new RuleError('inspection_used', 'The document of this inspection already exists.');
    }
    return sci.inspections.remove(condoid, { _id: inspectionid });
  }
}
