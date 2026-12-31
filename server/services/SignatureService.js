import { createHmac, randomBytes } from 'node:crypto';
import config from '../config.js';
import * as assemblies from '../db/assemblies.js';
import * as condominiums from '../db/condominiums.js';
import { id } from '../db/connection.js';
import * as sci from '../db/sci.js';
import { signatures } from '../db/signatures.js';
import { getDay } from './assemblyrules.js';
import { Connectors } from './connectors.js';
import { RuleError } from './errors.js';
import { checkCode, createCode, isEqual } from './mail/code.js';
import { decrypt, encrypt } from './mail/secrets.js';
import { sealPDF } from './mail/seal.js';
import { runAlone } from './lock.js';
import { formatDay } from './scirules.js';
import { readSignature } from './signature/image.js';
import { addSignaturePages, hash, openPDF } from './signature/page.js';
import { getTexts } from './texts.js';

const DAY = 86400000;
const DAYS = 30; // To sign
const REMINDER_DAYS = 5; // Before the end
const RECORD_HOURS = 24; // During which the record of a provider is waited for
const ACCESS_DAYS = 365; // During which the signers can read the signed document with their link
const STUCK_MINUTES = 10;
const CHECK_HOURS = 1;
const LATE_DAYS = 7; // Before giving up on a provider which does not say how it ended
const BUREAU = ['president', 'secretary', 'scrutineers'];

const isSame = (a, b) => a !== undefined && a !== null && b !== undefined && b !== null && String(a) === String(b);
const addDays = (day, count) => new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10);
const getFullName = ({ firstname, lastname }) => [firstname, lastname].filter(Boolean).join(' ');
const toKey = (name) => String(name ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const format = (date, language) => new Date(date).toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: config.timeZone });

/**
 * Electronic signature of the documents, with the own service of this server or a provider (a module) connected by the organisation. The own one is a
 * simple electronic signature (article 1367 of the civil code): a drawing, the time and how the person was recognised, in a sealed document. A judge
 * accepts it, but who relies on it has to prove that it is reliable. Only a qualified one, which needs a provider, is presumed to be.
 */
export default class SignatureService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    // Of the organisation, shared by what it manages
    this.connectors = new Connectors('signature', container, 'signature_channel');
  }

  getProvider(channel) {
    return this.container.get('module').find('signature', channel);
  }

  /** `fund` is the order of the plan which includes the request: it is sent with the account of the operator. */
  async getCredentials(condo, { channel, fund }) {
    if (fund) {
      return this.container.get('plan').getSignatureCredentials(channel);
    }
    return this.connectors.getCredentials(id(condo.hoa.toString()), channel);
  }

  /** How a document can be signed now. */
  async getChannels(condo) {
    const included = await this.getIncluded(condo);
    return [
      { channel: 'own', email: this.container.get('externalcontact').canSend() },
      ...(included ? [included] : []),
      ...(await this.connectors.getUsable(id(condo.hoa.toString()))).map(({ provider, name, test }) => ({ channel: provider, name, test, email: true }))
    ];
  }

  /** The signatures of the paid plan, when some are left. */
  async getIncluded(condo) {
    const { left } = await this.container.get('plan').getIncluded(condo, 'signatures');
    if (left === 0) {
      return undefined;
    }
    const { provider, credentials, people } = config.plan.signatures;
    const module = (await this.container.get('module').getActive('signature')).find((item) => item.id === provider);
    return module && { channel: 'included', provider, name: module.name, test: credentials.test, email: true, left, people };
  }

  /* ---- Who signs ---- */

  /** Members, tenants and managers. */
  async getPeople(condo) {
    const people = (await this.container.get('mail').getPeople(condo)).map(({ key, group, firstname, lastname, company, email, lease, ended }) => ({ key, group, firstname, lastname, company, email, lease, ended }));
    for (const userid of await this.container.get('condominium').getManagers(condo)) {
      const contact = (await this.container.get('user').getById(id(userid)))?.contact;
      if (contact) {
        people.push({ key: 'manager:' + userid, group: 'manager', firstname: contact.firstname, lastname: contact.lastname, email: contact.email });
      }
    }
    return people;
  }

  /** Those who are expected to sign, from what the document is. */
  async getSuggestions(condo, document, people) {
    const [assembly] = (await assemblies.getAllByCondo(condo._id)).filter((item) => ['minutes', 'convocation', 'attendancesheet'].some((key) => isSame(item[key], document._id)));
    if (assembly && !isSame(assembly.minutes, document._id)) {
      throw new RuleError('signature_document', 'This document is not signed this way.');
    }
    const find = (name) => people.find((person) => toKey(getFullName(person)) === toKey(name));
    if (assembly) {
      return BUREAU.flatMap((role) => String(assembly.bureau?.[role] ?? '').split(/[,;\n]/).map((name) => name.trim()).filter(Boolean).map((name) => {
        const { firstname, lastname, email } = find(name) || { firstname: name.split(' ')[0], lastname: name.split(' ').slice(1).join(' ') };
        return { role, firstname, lastname, email };
      }));
    }
    const [letter] = condo.type === 'sci' ? await sci.letters.getAll(condo._id, { document: document._id }) : [];
    if (letter?.kind === 'guarantee') {
      throw new RuleError('signature_guarantee', 'The guarantor has to write a mention: this document is signed on paper.');
    }
    if (['lease', 'inspection'].includes(letter?.kind)) {
      const owners = letter.kind === 'lease' ? (letter.values.owners || []).map(({ name }) => find(name)).filter(Boolean) : [];
      const linked = condo.company?.managerAssociate;
      const associate = linked && await sci.associates.getById(condo._id, linked);
      const lessor = linked
        ? associate && (await this.container.get('mail').getPerson(condo._id, associate.user || associate.guest))?.contact
        : (condo.company?.manager && find(condo.company.manager)) || people.find(({ group }) => group === 'manager');
      return [
        ...(owners.length > 0 ? owners : [lessor].filter(Boolean)).map(({ firstname, lastname, email }) => ({ role: 'lessor', firstname, lastname, email })),
        ...people.filter(({ lease }) => isSame(lease, letter.lease)).map(({ firstname, lastname, email }) => ({ role: 'tenant', firstname, lastname, email }))
      ];
    }
    return [];
  }

  async getDocument(condo, docid) {
    const document = await this.container.get('document').getById(condo._id, docid, { manager: true });
    if (document && document.filetype !== 'pdf') {
      throw new RuleError('signature_type', 'Only the PDF documents can be signed.');
    }
    return document;
  }

  async getOptions(condo, docid) {
    const document = await this.getDocument(condo, docid);
    if (!document) {
      return null;
    }
    const people = await this.getPeople(condo);
    return { document: { _id: document._id, name: document.name }, people: people.filter(({ ended }) => !ended), signers: await this.getSuggestions(condo, document, people), channels: await this.getChannels(condo) };
  }

  /* ---- Requests ---- */

  /** Without what is only for the server. */
  prepare(request) {
    const { codes, file, claimed, checked, proof, signers, fund, ...values } = request;
    return { ...values, late: request.state === 'waiting' && this.isLate(request), record: !!proof, ...(fund && { included: true }), signers: signers.map(({ image, ip, ...signer }) => signer) };
  }

  async getAll(condo, docid = undefined) {
    const names = Object.fromEntries((await this.container.get('module').getStates('signature')).map(({ module }) => [module.id, module.name]));
    const list = await signatures.getAll(condo._id, docid ? { document: sci.toId(docid) } : {}, { created: -1 });
    return { services: names, requests: list.map((request) => this.prepare(request)) };
  }

  find(condo, requestid) {
    return signatures.getById(condo._id, sci.toId(requestid));
  }

  readSigners(list, needsEmail) {
    if (!Array.isArray(list) || list.length === 0) {
      throw new RuleError('signature_signers', 'Choose who signs.');
    }
    return list.map(({ role, firstname, lastname, email }) => {
      if (!String(firstname ?? '').trim() || (needsEmail && (!email || !String(lastname ?? '').trim()))) {
        throw new RuleError('signature_people', 'The name or the email address of a signer is missing.');
      }
      return { key: randomBytes(6).toString('hex'), role, firstname, lastname, email: email || undefined, state: 'waiting' };
    });
  }

  async create(condo, user, { document: docid, channel, signers: list }) {
    const document = docid && await this.getDocument(condo, docid);
    if (!document) {
      return null;
    }
    await this.checkDocument(condo._id, document._id);
    await this.getSuggestions(condo, document, []);
    const target = (await this.getChannels(condo)).find((item) => item.channel === channel);
    if (!target) {
      throw new RuleError('signature_channel', 'This way to sign is not configured.');
    }
    const signers = this.readSigners(list, channel !== 'own');
    const documents = this.container.get('document');
    const content = await documents.readFile(condo._id, document._id);
    await openPDF(content);
    const language = await this.container.get('hoa').getLanguage(condo);
    const file = await documents.writeFile(condo._id, content);
    const isOwn = channel === 'own';
    const save = (paid = {}) => signatures.create({
      condo: condo._id, document: document._id, name: document.name, current: true, channel: target.provider || channel, state: isOwn ? 'waiting' : 'sending', language, user: user._id, signers, file, hash: hash(content), claimed: new Date(),
      deadline: addDays(getDay(new Date()), DAYS), ...(target.test && { test: true }), ...paid
    });
    let request;
    try {
      if (channel === 'included') {
        const units = Math.ceil(signers.length / target.people);
        request = await this.container.get('plan').useIncluded(condo, 'signatures', { count: 1, units }, ([fund]) => save({ fund, units }));
      } else {
        request = await save();
      }
    } catch (error) {
      await documents.removeFile(condo._id, file);
      throw error?.code === 11000 ? new RuleError('document_signing', 'This document is already signed, or being signed.') : error;
    }
    this.logger.info('Asking for ' + signers.length + ' signatures of document #' + document._id + ' with ' + request.channel);
    if (isOwn) {
      for (const signer of request.signers) {
        await this.invite(condo, request, signer).catch((error) => this.logger.error(error));
      }
    } else {
      await this.sendWithProvider(condo, request, content);
    }
    return this.prepare(await this.find(condo, request._id));
  }

  async sendWithProvider(condo, request, content) {
    const { _id, channel, name, deadline, language, signers } = request;
    try {
      const provider = await this.container.get('module').check('signature', channel);
      const { content: prepared, places } = await this.addPages(request, content, (signer) => ({ lines: [getFullName(signer), signer.email] }));
      const { reference } = await provider.send(await this.getCredentials(condo, request), {
        id: _id.toString(), name, file: prepared, filename: (name.normalize('NFD').replace(/[^\w .-]+/g, '').trim() || 'document') + '.pdf', deadline, language, signers: signers.map(({ firstname, lastname, email }, index) => ({ firstname, lastname, email, place: places[index] }))
      });
      await signatures.collection.update({ _id }, { $set: { reference, state: 'waiting' } });
    } catch (error) {
      await this.end(request, 'sending', 'failed', { error: error.uncertain ? 'signature_uncertain' : (error instanceof RuleError && error.code) || 'signature_failed', ...(error.details?.reason && { reason: error.details.reason }) });
      throw error;
    }
  }

  isLate({ deadline }) {
    return getDay(new Date()) > deadline;
  }

  /** Nothing more can happen: the document can be signed again. */
  async end({ _id, condo }, from, state, values = {}) {
    const { matched } = await signatures.collection.update({ _id, state: from }, { $set: { ...values, state, ended: new Date() }, $unset: { current: '', codes: '', 'signers.$[].image': '' } });
    if (matched && state !== 'canceled') {
      await this.notifyManagers(await signatures.getById(condo, _id));
    }
    return { matched };
  }

  /* ---- Own service ---- */

  /** Not stored: the link works as long as the request exists. */
  getToken(requestid, key) {
    return [requestid, key, createHmac('sha256', config.tokenSecret).update('signature:' + requestid + ':' + key).digest('hex')].join('-');
  }

  async getByToken(token) {
    const [, requestid, key] = String(token ?? '').match(/^([0-9a-f]{24})-([0-9a-f]{12})-[0-9a-f]{64}$/) || [];
    const request = requestid && isEqual(String(token), this.getToken(requestid, key)) ? await signatures.collection.findOne({ _id: id(requestid), channel: 'own' }) : null;
    const signer = request?.signers.find((item) => item.key === key);
    if (!signer || ['canceled', 'failed'].includes(request.state)) {
      throw new RuleError('link_invalid', 'This link is not valid anymore.');
    }
    return { request, signer };
  }

  async invite(condo, request, signer, kind = 'invitation') {
    const contact = this.container.get('externalcontact');
    if (!signer.email || !contact.canSend()) {
      return undefined;
    }
    const { name: sender } = await this.container.get('mail').getSender(condo);
    return contact.sendSignature(signer, { token: this.getToken(request._id, signer.key), kind, document: request.name, sender, deadline: formatDay(request.deadline, request.language) }, request.language);
  }

  /** What a signer sees with their link: not the addresses of the other ones. */
  async prepareForLink({ request, signer }) {
    const condo = await condominiums.getById(request.condo);
    const { name: sender } = await this.container.get('mail').getSender(condo);
    const { name, state, language, deadline, signers } = request;
    return {
      name, sender, language, deadline, state: state === 'waiting' && this.isLate(request) ? 'expired' : state, readable: this.isReadable(request), signer: { name: getFullName(signer), role: signer.role, state: signer.state, date: signer.date, email: signer.email },
      signers: signers.map((item) => ({ name: getFullName(item), role: item.role, state: item.state }))
    };
  }

  isReadable({ state, ended }) {
    return ['waiting', 'completing'].includes(state) || (state === 'signed' && Date.now() - ended < ACCESS_DAYS * DAY);
  }

  /** The document to sign, then the signed one. */
  readForLink({ request }) {
    if (!this.isReadable(request)) {
      throw new RuleError('link_invalid', 'This link is not valid anymore.');
    }
    return this.container.get('document').readFile(request.condo, request.state === 'signed' ? request.document : request.file);
  }

  checkOpen(request, signer) {
    if (request.channel !== 'own' || request.state !== 'waiting' || signer?.state !== 'waiting' || this.isLate(request)) {
      throw new RuleError('signature_closed', 'It is too late, or already signed.');
    }
  }

  /** Who signs with a link has access to the mailbox of the signer. */
  async sendCode({ request, signer }) {
    this.checkOpen(request, signer);
    const code = await createCode(signatures.collection, { _id: request._id, state: 'waiting' }, 'codes.' + signer.key);
    if (!code || !await this.container.get('externalcontact').sendSignatureCode(signer, code, request.language)) {
      throw new RuleError('mail_unsent', 'The email cannot be sent.');
    }
    return { sent: true };
  }

  async checkCode({ request, signer }, code) {
    if (!await checkCode(signatures.collection, { _id: request._id, state: 'waiting' }, 'codes.' + signer.key, code)) {
      throw new RuleError('delivery_code', 'The code is not valid, or expired.');
    }
  }

  /** On the device of a manager, in front of them. */
  async signOnDevice(condo, requestid, key, user, { image, agreed }) {
    const request = await this.find(condo, requestid);
    const signer = request?.signers.find((item) => item.key === key);
    if (!signer) {
      return null;
    }
    const contact = (await this.container.get('user').getById(id(user._id.toString()))).contact;
    return this.prepare(await this.sign(request, signer, { image, agreed }, { method: 'device', witness: getFullName(contact) }));
  }

  async signWithLink(link, { image, agreed, code }, ip) {
    this.checkOpen(link.request, link.signer);
    await readSignature(image);
    await this.checkCode(link, code);
    const request = await this.sign(link.request, link.signer, { image, agreed }, { method: 'link', ip });
    return this.prepareForLink({ request, signer: request.signers.find(({ key }) => key === link.signer.key) });
  }

  async sign(request, signer, { image, agreed }, how) {
    this.checkOpen(request, signer);
    if (agreed !== true) {
      throw new RuleError('signature_agreed', 'The signer has to accept the content of the document.');
    }
    const drawing = encrypt((await readSignature(image)).toString('base64'));
    const changes = Object.fromEntries(Object.entries({ ...how, state: 'signed', date: new Date(), image: drawing }).filter(([, value]) => value !== undefined).map(([key, value]) => ['signers.$.' + key, value]));
    const { matched } = await signatures.collection.update({ _id: request._id, state: 'waiting', signers: { $elemMatch: { key: signer.key, state: 'waiting' } } }, { $set: changes, $unset: { ['codes.' + signer.key]: '' } });
    if (!matched) {
      throw new RuleError('signature_closed', 'It is too late, or already signed.');
    }
    // Only the last one makes the document, even when two people sign together
    const last = await signatures.collection.update({ _id: request._id, state: 'waiting', signers: { $not: { $elemMatch: { state: { $ne: 'signed' } } } } }, { $set: { state: 'completing' }, $unset: { claimed: '' } });
    if (last.matched) {
      // Everybody signed: a document which fails is made later
      await this.complete(await signatures.getById(request.condo, request._id)).catch((error) => this.logger.error(error));
    }
    return signatures.getById(request.condo, request._id);
  }

  async refuse(link, { reason, code }) {
    const { request, signer } = link;
    this.checkOpen(request, signer);
    await this.checkCode(link, code);
    const { matched } = await signatures.collection.update({ _id: request._id, state: 'waiting', signers: { $elemMatch: { key: signer.key, state: 'waiting' } } }, { $set: { 'signers.$.state': 'refused', 'signers.$.date': new Date(), 'signers.$.reason': String(reason ?? '').trim().slice(0, 500) } });
    if (!matched) {
      throw new RuleError('signature_closed', 'It is too late, or already signed.');
    }
    await this.end(request, 'waiting', 'refused');
    const updated = await signatures.getById(request.condo, request._id);
    return this.prepareForLink({ request: updated, signer: updated.signers.find(({ key }) => key === signer.key) });
  }

  addPages(request, content, getSigner) {
    const texts = getTexts({ language: request.language });
    return addSignaturePages(content, {
      title: texts.signature_page, name: request.name, details: [texts.signature_hash + ' ' + request.hash, texts.signature_reference + ' ' + request._id],
      signers: request.signers.map((signer) => ({ title: texts['signature_role_' + signer.role] || signer.role || texts.signature_signer, ...getSigner(signer) })),
      notice: request.channel === 'own' ? texts.signature_notice.replace('{operator}', config.seal.name) : texts.signature_notice_provider.replace('{provider}', this.getProvider(request.channel)?.name || request.channel)
    });
  }

  /** The signed document replaces the first one, sealed: any change shows. */
  async complete(request) {
    const { matched } = await signatures.collection.update({ _id: request._id, state: 'completing', $or: [{ claimed: { $exists: false } }, { claimed: { $lt: new Date(Date.now() - STUCK_MINUTES * 60000) } }] }, { $set: { claimed: new Date() } });
    if (!matched) {
      return;
    }
    const texts = getTexts({ language: request.language });
    const getHow = ({ method, witness, email }) => texts['signature_method_' + method].replace('{name}', witness || '').replace('{email}', email || '');
    const images = new Map(request.signers.map(({ key, image }) => [key, decrypt(image)]));
    const original = await this.container.get('document').readFile(request.condo, request.file).catch((error) => {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    });
    if (!original || [...images.values()].some((image) => !image)) {
      // The file is lost, or the key of the server changed: trying again changes nothing
      this.logger.error('The signatures of the request #' + request._id + ' cannot be read');
      await this.end(request, 'completing', 'failed', { error: 'signature_unreadable' });
      return;
    }
    const { content } = await this.addPages(request, original, (signer) => ({
      lines: [getFullName(signer), format(signer.date, request.language), getHow(signer), signer.ip && texts.proof_ip + ' ' + signer.ip], image: Buffer.from(images.get(signer.key), 'base64')
    }));
    const { content: sealed } = await sealPDF(content, texts.signature_page, await this.container.get('module').getFirst('timestamp'));
    await this.finish(request, 'completing', sealed);
    const condo = await condominiums.getById(request.condo);
    for (const signer of request.signers) {
      await this.invite(condo, request, signer, 'done').catch((error) => this.logger.error(error));
    }
  }

  /** With a test account, nothing was really signed: the document does not change and can still be signed. */
  async finish(request, from, content, proof = undefined) {
    if (!request.test) {
      await this.container.get('document').replaceFile(request.condo, request.document, content);
    }
    const { matched } = await signatures.collection.update({ _id: request._id, state: from }, { $set: { state: 'signed', ended: new Date(), ...(proof && { proof }) }, $unset: { codes: '', 'signers.$[].image': '', ...(request.test && { current: '' }) } });
    if (matched) {
      await this.notifyManagers(await signatures.getById(request.condo, request._id));
    }
  }

  /* ---- Following ---- */

  async remind(condo, requestid, key) {
    const request = await this.find(condo, requestid);
    const signer = request?.signers.find((item) => item.key === key);
    if (!signer) {
      return null;
    }
    this.checkOpen(request, signer);
    if (!await this.invite(condo, request, signer, 'reminder')) {
      throw new RuleError('mail_unsent', 'The email cannot be sent.');
    }
    return { sent: true };
  }

  /** One at a time for a request: the hourly job and a manager can ask the provider together. */
  cancel(condo, requestid) {
    return runAlone('signature' + requestid, () => this.cancelAlone(condo, requestid));
  }

  async cancelAlone(condo, requestid) {
    const request = await this.find(condo, requestid);
    if (!request) {
      return null;
    }
    if (request.state !== 'waiting') {
      throw new RuleError('signature_state', 'This request cannot be canceled anymore.');
    }
    let told = true;
    if (request.reference) {
      try {
        await this.getProvider(request.channel).cancel(await this.getCredentials(condo, request), request.reference);
      } catch (error) {
        if (error.uncertain) {
          throw error;
        }
        // The account was removed or changed: the document must not stay blocked
        this.logger.warn('The request #' + request._id + ' is only canceled here: ' + error.message);
        told = false;
      }
    }
    return this.end(request, 'waiting', 'canceled', told ? {} : { error: 'signature_untold' });
  }

  /** Before the condominium is removed: nobody is asked to sign anymore. */
  async cancelAll(condo) {
    for (const { _id } of await signatures.getAll(condo._id, { state: 'waiting', reference: { $exists: true } })) {
      await this.cancel(condo, _id).catch((error) => this.logger.error(error));
    }
  }

  refresh(condo, requestid) {
    return runAlone('signature' + requestid, () => this.refreshAlone(condo, requestid));
  }

  async refreshAlone(condo, requestid) {
    const request = await this.find(condo, requestid);
    if (!request) {
      return null;
    }
    const provider = request.reference && request.state === 'waiting' && this.getProvider(request.channel);
    if (provider && !(request.checked > new Date(Date.now() - (provider.interval || 0) * 60000))) {
      const credentials = await this.getCredentials(condo, request);
      await this.applyStatus(request, await provider.getStatus(credentials, request.reference), provider, credentials);
    }
    return this.prepare(await this.find(condo, requestid));
  }

  async applyStatus(request, { state, signers }, provider, credentials) {
    // Two people can have the same address, the order is the one of the request
    const found = [...signers];
    const list = request.signers.map((signer) => {
      const index = found.findIndex(({ email }) => toKey(email) === toKey(signer.email));
      const [known] = index === -1 ? [] : found.splice(index, 1);
      return !known || known.state === signer.state ? signer : { ...signer, state: known.state, ...(known.state !== 'waiting' && { date: new Date(), method: 'provider' }), ...(known.reason && { reason: String(known.reason).slice(0, 500) }) };
    });
    await signatures.collection.update({ _id: request._id, state: 'waiting' }, { $set: { signers: list, checked: new Date() } });
    if (state === 'signed') {
      const content = await provider.getFile(credentials, request.reference);
      const recent = list.some(({ date }) => date > new Date(Date.now() - RECORD_HOURS * 3600000));
      let isLater = false;
      const record = await provider.getProof?.(credentials, request.reference).catch((error) => {
        isLater = !!error.later && recent;
        this.logger.warn(error.message);
      });
      if (isLater) {
        // Tried again at the next check
        return;
      }
      await this.finish(request, 'waiting', content, record && await this.container.get('document').writeFile(request.condo, record));
    } else if (['refused', 'expired', 'canceled'].includes(state)) {
      await this.end(request, 'waiting', state);
    }
  }

  /** The document before the signatures, or the record of the provider. */
  async readFile(condo, requestid, type) {
    const request = await this.find(condo, requestid);
    const file = request?.[type === 'record' ? 'proof' : 'file'];
    return file ? this.container.get('document').readFile(condo._id, file) : null;
  }

  /** What is signed must be kept, and what is being signed must not change. */
  async checkDocument(condoid, docid) {
    if (await signatures.count(id(condoid.toString()), { document: id(docid.toString()), current: true }) > 0) {
      throw new RuleError('document_signing', 'This document is signed, or being signed.');
    }
  }

  async notifyManagers({ condo: condoid, state, name, document }) {
    try {
      const condo = await condominiums.getById(condoid);
      await this.container.get('notification').pushNotificationToUsers(await this.container.get('condominium').getManagers(condo), {
        title: 'notif.signature_' + (state === 'signed' ? 'signed' : 'ended'), description: 'notif.signature_' + (state === 'signed' ? 'signed' : 'ended') + '_descr', condo: condo._id, icon: 'draw', category: 'document', label: name.slice(0, 200), route: '/condominium/' + condo._id + '/document/' + document
      });
    } catch (error) {
      this.logger.error(error);
    }
  }

  async runHourly() {
    const { collection } = signatures;
    const before = (delay) => new Date(Date.now() - delay);
    // The process stopped just after the last signature, or a refusal
    await collection.updateAll({ state: 'waiting', channel: 'own', signers: { $not: { $elemMatch: { state: { $ne: 'signed' } } } } }, { $set: { state: 'completing' }, $unset: { claimed: '' } });
    for (const request of await collection.find({ state: 'waiting', channel: 'own', 'signers.state': 'refused' })) {
      await this.end(request, 'waiting', 'refused');
    }
    for (const request of await collection.find({ state: 'completing' })) {
      await this.complete(request).catch((error) => this.logger.error(error));
    }
    // The process stopped in the middle: the provider maybe received it
    for (const request of await collection.find({ state: 'sending', claimed: { $lt: before(STUCK_MINUTES * 60000) } })) {
      await this.end(request, 'sending', 'failed', { error: 'signature_uncertain' });
    }
    const today = getDay(new Date());
    for (const request of await collection.find({ state: 'waiting', channel: 'own' })) {
      if (this.isLate(request)) {
        await this.end(request, 'waiting', 'expired');
      } else if (!request.reminded && today >= addDays(request.deadline, -REMINDER_DAYS)) {
        const { matched } = await collection.update({ _id: request._id, state: 'waiting', reminded: { $exists: false } }, { $set: { reminded: new Date() } });
        if (!matched) {
          continue;
        }
        const condo = await condominiums.getById(request.condo);
        for (const signer of request.signers.filter(({ state }) => state === 'waiting')) {
          await this.invite(condo, request, signer, 'reminder').catch((error) => this.logger.error(error));
        }
      }
    }
    for (const request of await collection.find({ state: 'waiting', reference: { $exists: true }, $or: [{ checked: { $exists: false } }, { checked: { $lt: before(CHECK_HOURS * 3600000 - 60000) } }] })) {
      await this.refresh(await condominiums.getById(request.condo), request._id).catch((error) => this.logger.error(error));
      if (today > addDays(request.deadline, LATE_DAYS)) {
        await this.end(request, 'waiting', 'expired');
      }
    }
  }
}
