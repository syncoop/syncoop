import { createHash, randomBytes } from 'node:crypto';
import { getDocumentProxy } from 'unpdf';
import config from '../config.js';
import { id } from '../db/connection.js';
import * as condominiums from '../db/condominiums.js';
import { choices, connections, ENDS, KINDS, mailings } from '../db/mail.js';
import * as sci from '../db/sci.js';
import * as assemblies from '../db/assemblies.js';
import { getResults } from './AssemblyService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getName } from './mail/http.js';
import { providers } from './mail/providers.js';
import { decrypt, encrypt } from './mail/secrets.js';
import { getToday, toDay } from './scirules.js';

const HOUR = 3600000;
const CHECK_HOURS = 6;
const STUCK_MINUTES = 30;
const MAX_FILE = 10 * 1024 * 1024;
/** They start a delay, or are the proof of a request: the law wants a registered letter, or its electronic equivalent. */
export const REGISTERED = ['convocation', 'minutes', 'formalnotice'];
const LETTER_KINDS = { formalnotice: 'formalnotice', notice: 'notice', lease: 'lease' };
const PROBLEMS = ['refused', 'unclaimed', 'undeliverable', 'failed'];
const ORDER = ['sending', 'waiting', 'deposited', 'presented'];

const isSame = (a, b) => a !== undefined && a !== null && b !== undefined && b !== null && String(a) === String(b);
const hash = (content) => createHash('sha256').update(content).digest('hex');
const hasAddress = (address) => !!(address?.street && address.city && address.postalcode);

/** The price of a registered letter depends on its number of pages. */
async function countPages(content) {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(content));
    const { numPages } = pdf;
    await pdf.cleanup();
    return numPages;
  } catch {
    throw new RuleError('mail_pages', 'The pages of this document cannot be counted.');
  }
}

/**
 * Letters of a condominium or an SCI to its members and tenants, with what happened to each one. They are sent by hand, by this server, or by a
 * provider with the account of the organisation. Only the letters included in a paid plan are sent with the account of the operator (`included`).
 */
export default class MailService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /* ---- Accounts of the providers ---- */

  async getConnections(hoaid) {
    const known = new Map((await connections.find({ hoa: hoaid })).map((connection) => [connection.provider, connection]));
    return Object.entries(providers).map(([provider, { name, website, methods, qualified, fields }]) => {
      const connection = known.get(provider);
      const values = connection && decrypt(connection.credentials);
      return {
        provider, name, website, methods, qualified, choice: !providers[provider].isTest, fields: fields.map(({ key, secret, live }) => ({ key, secret: !!secret, live: !!live })),
        ...(connection && { connected: connection.updated, test: connection.test, broken: !values, values: Object.fromEntries(fields.filter(({ secret }) => !secret).map(({ key }) => [key, values?.[key]])) })
      };
    });
  }

  async saveConnection(hoaid, provider, values) {
    const target = Object.hasOwn(providers, provider) ? providers[provider] : undefined;
    if (!target) {
      return null;
    }
    const previous = await connections.findOne({ hoa: hoaid, provider });
    const known = previous && decrypt(previous.credentials);
    const credentials = { test: values.test === true };
    for (const { key, live } of target.fields) {
      // A secret which is not given again stays the same
      credentials[key] = String(values[key] ?? '').trim().slice(0, 1000) || known?.[key];
      if (!credentials[key] && !(live && credentials.test)) {
        throw new InvalidRequestError('The field `' + key + '` is missing.');
      }
    }
    credentials.test = target.isTest ? target.isTest(credentials) : credentials.test;
    target.checkFields?.(credentials);
    await target.check(credentials);
    await connections.update({ hoa: hoaid, provider }, { $set: { credentials: encrypt(credentials), test: credentials.test, updated: new Date() } }, { upsert: true });
    return { saved: true, test: credentials.test };
  }

  removeConnection(hoaid, provider) {
    return connections.remove({ hoa: hoaid, provider: String(provider) });
  }

  async getCredentials(condo, provider, fund = undefined) {
    if (fund) {
      return this.container.get('plan').getMailCredentials(provider);
    }
    const connection = await connections.findOne({ hoa: id(condo.hoa.toString()), provider });
    const credentials = connection && decrypt(connection.credentials);
    if (!credentials) {
      throw new RuleError('mail_channel', 'This way to send is not configured.');
    }
    return credentials;
  }

  /** How the letters can be sent now. */
  async getChannels(condo) {
    const list = [{ channel: 'manual', methods: ['registered', 'hand', 'simple'] }];
    if (this.container.get('delivery').isEnabled()) {
      list.push({ channel: 'tracked', methods: ['electronic'] });
    }
    const { left } = await this.container.get('plan').getLetters(condo);
    if (left > 0) {
      const { provider, credentials, pages } = config.plan.letters;
      list.push({ channel: 'included', provider, name: providers[provider].name, methods: ['registered'], test: credentials.test, left, pages });
    }
    for (const { provider, name, methods, qualified, connected, broken, test } of await this.getConnections(id(condo.hoa.toString()))) {
      if (connected && !broken) {
        list.push({ channel: provider, name, methods, qualified, test, code: !!providers[provider].code });
      }
    }
    return list;
  }

  /* ---- People ---- */

  async getPerson(condoid, personid) {
    const user = await this.container.get('user').getPerson(personid, condoid);
    const person = user || await this.container.get('guest').getById(personid);
    return person && { type: user ? 'user' : 'guest', contact: person.contact };
  }

  /** Owners or associates, then tenants, with how each one wants to be written to. */
  async getPeople(condo, assembly = undefined) {
    const { participants } = assembly || await this.container.get('assembly').buildParticipants(condo._id, condo.region);
    const people = [];
    for (const { owner } of participants) {
      const { type, contact } = await this.getPerson(condo._id, owner) || {};
      if (contact) {
        const { firstname, lastname, email, address } = contact;
        people.push({ key: type + ':' + owner, group: condo.type === 'sci' ? 'associate' : 'owner', owner, firstname, lastname, email, address: hasAddress(address) ? address : undefined });
      }
    }
    if (condo.type === 'sci' && !assembly) {
      const now = new Date();
      for (const lease of await sci.leases.getAll(condo._id)) {
        const property = await sci.properties.getById(condo._id, lease.property);
        const address = hasAddress(property?.address) ? property.address : undefined;
        const shared = { group: 'tenant', lease: lease._id, address, ended: !!lease.enddate && lease.enddate < now };
        if (lease.business) {
          people.push({ ...shared, key: 'tenant:' + lease._id + ':business', company: lease.business.name, firstname: lease.tenants[0].firstname, lastname: lease.tenants[0].lastname, email: lease.tenants[0].email });
        } else {
          for (const { firstname, lastname, email } of lease.tenants) {
            people.push({ ...shared, key: 'tenant:' + lease._id + ':' + hash((firstname + ' ' + lastname).toLowerCase()).slice(0, 12), firstname, lastname, email: email || undefined });
          }
        }
      }
    }
    const known = new Map((await choices.getAll(condo._id)).map((choice) => [choice.key, choice]));
    return people.map((person) => {
      const { paper = false, consent = false, date, note } = known.get(person.key) || {};
      return { ...person, name: getName(person), paper, consent, choicedate: date, note };
    });
  }

  async saveChoice(condo, { key, paper, consent, date, note }) {
    if (!(await this.getPeople(condo)).some((person) => person.key === key)) {
      return null;
    }
    const choice = choices.validate({ condo: condo._id, key, paper: paper === true, consent: consent === true && paper !== true, date, note });
    if (choice.date && toDay(choice.date) > getToday()) {
      throw new InvalidRequestError('The date is in the future.');
    }
    const previous = (await choices.getAll(condo._id, { key }))[0];
    return previous ? choices.update(condo._id, previous._id, choice) : choices.create(choice);
  }

  /** The law only asks for the minutes to be sent to those who were against a decision, or absent. */
  getOpponents(assembly) {
    const { items } = getResults(assembly);
    return assembly.participants.filter((participant) => (!participant.attend && !participant.procuration && !participant.correspondence) ||
      items.some(({ agendaitem, adopted }) => participant.votes[agendaitem.toString()] === (adopted ? 'refused' : 'voted'))).map(({ owner }) => owner);
  }

  /** What the document is, and for whom. */
  async getContext(condo, docid) {
    const document = await this.container.get('document').getById(condo._id, docid, { manager: true });
    if (!document) {
      return null;
    }
    if (document.filetype !== 'pdf') {
      throw new RuleError('mail_type', 'Only the PDF documents can be sent as letters.');
    }
    const [assembly] = await assemblies.getAllByCondo(condo._id).then((list) => list.filter(({ convocation, minutes }) => isSame(convocation, document._id) || isSame(minutes, document._id)));
    if (assembly) {
      const kind = isSame(assembly.convocation, document._id) ? 'convocation' : 'minutes';
      const people = await this.getPeople(condo, assembly);
      const targets = kind === 'convocation' ? assembly.participants.map(({ owner }) => owner) : this.getOpponents(assembly);
      return { document, kind, fixed: true, assembly, people, selected: people.filter(({ owner }) => targets.some((target) => isSame(target, owner))).map(({ key }) => key) };
    }
    const written = await this.container.get('letter').getByDocument(condo._id, document._id);
    if (written) {
      return { document, kind: written.kind, people: await this.getPeople(condo), selected: [written.key] };
    }
    const letter = condo.type === 'sci' ? (await sci.letters.getAll(condo._id, { document: document._id }))[0] : undefined;
    const people = await this.getPeople(condo);
    if (letter) {
      return { document, kind: LETTER_KINDS[letter.kind] || 'other', people, selected: people.filter(({ lease }) => isSame(lease, letter.lease)).map(({ key }) => key) };
    }
    return { document, kind: document.category === 'fundraisings' ? 'fundraising' : 'other', people, selected: [] };
  }

  async getOptions(condo, docid) {
    const context = await this.getContext(condo, docid);
    if (!context) {
      return null;
    }
    const { document, kind, fixed, assembly, people, selected } = context;
    const channels = await this.getChannels(condo);
    const included = channels.find(({ channel }) => channel === 'included');
    if (included) {
      // Without them, this document cannot be sent this way
      included.units = await this.getUnits(await this.container.get('document').readFile(condo._id, document._id), this.getLetterCount(kind, assembly)).catch(() => undefined);
    }
    return {
      document: { _id: document._id, name: document.name }, kind, fixed: !!fixed, kinds: KINDS.filter((name) => fixed ? name === kind : !['convocation', 'minutes'].includes(name)), registered: REGISTERED, people, selected, channels: channels.filter(({ channel, units }) => channel !== 'included' || units),
      ...(assembly && { assembly: { date: assembly.date, closedate: assembly.closedate, region: assembly.region } })
    };
  }

  /** The convening letters of everybody are in the same document. */
  getLetterCount(kind, assembly) {
    return kind === 'convocation' ? Math.max(1, assembly.participants.length) : 1;
  }

  /** How many included letters a document counts for. */
  async getUnits(content, letters = 1) {
    return Math.ceil(Math.ceil(await countPages(content) / letters) / config.plan.letters.pages);
  }

  /* ---- Letters ---- */

  /** Without what is only for the server. */
  prepare(mailing) {
    const { auth, code, file, claimed, fund, price, ...values } = mailing;
    // What an included letter costs is only for the operator
    return { ...values, ...(fund ? { included: true } : price !== undefined && { price }), proofs: mailing.proofs.map(({ type, date, stamped, file: proof }) => ({ type, date, stamped, _id: proof })) };
  }

  async getAll(condo) {
    return { mailings: (await mailings.getAll(condo._id, {}, { created: -1, _id: 1 })).map((mailing) => this.prepare(mailing)), people: await this.getPeople(condo), channels: await this.getChannels(condo) };
  }

  async getSender(condo) {
    const hoa = await this.container.get('hoa').getById(condo.hoa);
    const { contact } = await this.container.get('user').getById(hoa.owner);
    const own = condo.type === 'sci';
    const address = own ? condo.company?.address : hoa.address;
    return { name: own ? condo.name : hoa.name, email: contact.email, ...(hasAddress(address) && { address }) };
  }

  /** Some reasons depend on the law, the other ones on what is known about the person. */
  checkRecipient(person, { channel, method }) {
    const fail = (code, message) => {
      throw Object.assign(new RuleError(code, message + ' (' + person.name + ')'), { details: { name: person.name } });
    };
    if (method === 'electronic') {
      if (!person.email) {
        fail('mail_noemail', 'This person has no email address.');
      }
      if (person.paper) {
        fail('mail_paper', 'This person asked for the paper.');
      }
      // Since the law of April 9th, 2024, the co-owners receive everything electronically, unless they refuse. The other ones must accept it
      if (channel !== 'tracked' && !person.company && !person.consent && person.group !== 'owner') {
        fail('mail_consent', 'This person did not accept the electronic registered letters.');
      }
    } else if (channel !== 'manual' && !person.address) {
      fail('mail_noaddress', 'This person has no address.');
    }
  }

  async create(condo, { document: docid, kind, channel, method, recipients, acknowledged, code }) {
    const context = docid && await this.getContext(condo, docid);
    if (!context) {
      return null;
    }
    const { document, assembly, people } = context;
    if (!KINDS.includes(kind) || (context.fixed ? kind !== context.kind : ['convocation', 'minutes'].includes(kind))) {
      throw new InvalidRequestError('This document cannot be sent as this kind of letter.');
    }
    const target = (await this.getChannels(condo)).find((item) => item.channel === channel);
    if (!target?.methods.includes(method)) {
      throw new RuleError('mail_channel', 'This way to send is not configured.');
    }
    const chosen = Array.isArray(recipients) ? people.filter(({ key }) => recipients.includes(key)) : [];
    if (chosen.length === 0 || chosen.length !== new Set(recipients).size) {
      throw new RuleError('mail_recipients', 'Choose the recipients.');
    }
    chosen.forEach((person) => this.checkRecipient(person, { channel, method }));
    // Our own delivery has not the value of a registered letter, neither does an ordinary one: the sender has to know it
    const registered = method === 'registered' || method === 'hand' || (method === 'electronic' && target.qualified === true);
    if (REGISTERED.includes(kind) && !registered && acknowledged !== true) {
      throw new RuleError('mail_notregistered', 'The law asks for a registered letter: this one has not its value.');
    }
    const sender = await this.getSender(condo);
    if (!['manual', 'tracked'].includes(channel) && method !== 'electronic' && !sender.address) {
      throw new RuleError('mail_noaddress', 'The sender has no address.');
    }
    let auth;
    if (target.code) {
      if (!code) {
        throw new RuleError('mail_code', 'The one-time code of the sender is missing.');
      }
      auth = encrypt(await providers[channel].authorize(await this.getCredentials(condo, channel), String(code).trim()));
    }
    const documents = this.container.get('document');
    const content = await documents.readFile(condo._id, document._id);
    const batch = id();
    const createAll = async (funds = [], units = undefined) => {
      const created = [];
      for (const [index, { key, firstname, lastname, company, email, address, owner }] of chosen.entries()) {
        // Each convening letter is made just before it is sent
        const own = kind === 'convocation';
        const file = own ? undefined : await documents.writeFile(condo._id, content);
        created.push(await mailings.create({
          condo: condo._id, batch, kind, subject: document.name.slice(0, 200), document: document._id, ...(assembly && { assembly: assembly._id, owner }), sender,
          recipient: { key, firstname, lastname, company, email, address }, channel: target.provider || channel, method, language: condo.region === 'fr' || condo.type === 'sci' ? 'fr' : 'en',
          state: channel === 'manual' ? 'prepared' : 'queued', events: [], proofs: [], ...(auth && { auth }), ...(REGISTERED.includes(kind) && !registered && { acknowledged: true }), ...(target.test && { test: true }), ...(funds[index] && { fund: funds[index], units }),
          ...(channel === 'tracked' && { number: 'S' + new Date().toISOString().slice(0, 10).replaceAll('-', '') + '-' + randomBytes(6).toString('hex').toUpperCase() }), ...(file && { file, hash: hash(content) })
        }));
      }
      this.logger.info('Sending document #' + document._id + ' to ' + created.length + ' people with ' + channel);
      this.start(created);
      return { batch, count: created.length };
    };
    if (channel === 'included') {
      const units = await this.getUnits(content, this.getLetterCount(kind, assembly));
      return this.container.get('plan').useLetters(condo, { count: chosen.length, units }, (funds) => createAll(funds, units));
    }
    return createAll();
  }

  /** In the background: the job continues when the server stops. */
  start(list) {
    this.running = Promise.resolve(this.running).then(() => this.process(list)).catch((error) => this.logger.error(error));
    return this.running;
  }

  /** One letter at a time: the documents and the providers are slow. Each one is only taken by a single process. */
  async process(list) {
    for (const { _id, condo: condoid } of list) {
      // The manual ones only need their own convening letter
      const { matched } = await mailings.collection.update({ _id, state: 'queued' }, { $set: { state: 'sending', claimed: new Date() } });
      const mailing = await mailings.getById(condoid, _id);
      if (!matched && !(mailing?.state === 'prepared' && !mailing.file)) {
        continue;
      }
      try {
        const condo = await condominiums.getById(condoid);
        await this.prepareFile(mailing);
        if (matched) {
          await (mailing.channel === 'tracked' ? this.container.get('delivery').send(mailing) : this.sendWithProvider(condo, mailing));
        }
      } catch (error) {
        this.logger.error(error);
        if (matched) {
          await this.fail(mailing, error);
        }
      }
    }
  }

  async fail({ _id, condo }, error) {
    const code = error.uncertain ? 'mail_uncertain' : (error instanceof RuleError && error.code) || 'mail_failed';
    // Never sent again by itself: it could cost twice
    await mailings.collection.update({ _id, state: 'sending' }, { $set: { state: 'failed', error: code, ...(error.details?.reason && { reason: error.details.reason }) }, $unset: { auth: '' } });
    await this.notifyManagers(await mailings.getById(condo, _id));
  }

  async prepareFile(mailing) {
    if (mailing.file) {
      return;
    }
    const documents = this.container.get('document');
    const user = await this.container.get('assembly').getSyndic(mailing.condo);
    const { _id: file } = await documents.generatePDF(mailing.condo, 'convocationletter', { condoid: mailing.condo, assemblyid: mailing.assembly, owner: mailing.owner }, user, '#convocation');
    Object.assign(mailing, { file, hash: hash(await documents.readFile(mailing.condo, file)) });
    await mailings.set(mailing.condo, mailing._id, { file, hash: mailing.hash });
  }

  async sendWithProvider(condo, mailing) {
    const { _id, channel, method, sender, recipient, subject, auth, fund } = mailing;
    const credentials = await this.getCredentials(condo, channel, fund);
    const file = await this.container.get('document').readFile(condo._id, mailing.file);
    const result = await providers[channel].send(credentials, {
      id: _id.toString(), method, sender, recipient, subject, file, filename: (subject.normalize('NFD').replace(/[^\w .-]+/g, '').trim() || 'document') + '.pdf', auth: auth && decrypt(auth)
    });
    await mailings.collection.update({ _id }, { $set: { reference: result.reference, state: result.waiting ? 'waiting' : 'deposited' }, $unset: { auth: '' }, $push: { events: { state: result.waiting ? 'waiting' : 'deposited', date: new Date(), source: 'service' } } });
    // It is sent, whatever happens now
    await this.applyStatus(await mailings.getById(condo._id, _id), result).catch((error) => this.logger.error(error));
  }

  /** The providers give everything they know each time. The state never goes back. */
  async applyStatus(mailing, { events = [], proofs = [], number, price, failed, canceled, waiting }) {
    const fresh = events.filter(({ state, date }) => !Number.isNaN(date.getTime()) && !mailing.events.some((event) => event.state === state && event.source === 'provider')).sort((a, b) => a.date - b.date);
    const states = [mailing.state, ...(mailing.state === 'waiting' && !waiting ? ['deposited'] : []), ...events.map(({ state }) => state)];
    const end = states.find((state) => ENDS.includes(state));
    let state = end || states.reduce((last, item) => ORDER.indexOf(item) > ORDER.indexOf(last) ? item : last);
    if (!end && (failed || canceled)) {
      state = canceled ? 'canceled' : 'failed';
    }
    const values = { state, checked: new Date(), ...(number && { number }), ...(price !== undefined && { price }), ...(failed && { error: 'mail_provider', reason: String(failed).slice(0, 500) }) };
    await mailings.collection.update({ _id: mailing._id }, { $set: values, ...(fresh.length > 0 && { $push: { events: { $each: fresh.map((event) => ({ state: event.state, date: event.date, source: 'provider' })) } } }) });
    if (state !== mailing.state && PROBLEMS.includes(state)) {
      await this.notifyManagers({ ...mailing, state });
    }
    for (const proof of proofs.filter(({ type }) => !mailing.proofs.some((known) => known.type === type))) {
      try {
        const content = await providers[mailing.channel].getProof(await this.getCredentials(await condominiums.getById(mailing.condo), mailing.channel, mailing.fund), proof, mailing.reference);
        await this.addProof(mailing, proof.type, content);
      } catch (error) {
        // Not ready yet, or the provider does not answer: the next time
        this.logger.warn('No proof `' + proof.type + '` for the letter #' + mailing._id + ': ' + error.message);
      }
    }
    return mailings.getById(mailing.condo, mailing._id);
  }

  async addProof({ _id, condo }, type, content) {
    const documents = this.container.get('document');
    const file = await documents.writeFile(condo, content);
    const { matched } = await mailings.collection.update({ _id, ...(type !== 'other' && { 'proofs.type': { $ne: type } }) }, { $push: { proofs: { type, file, date: new Date(), hash: hash(content) } } });
    if (!matched) {
      await documents.removeFile(condo, file);
    }
    return { matched };
  }

  async refresh(condo, mailingid) {
    const mailing = await mailings.getById(condo._id, sci.toId(mailingid));
    if (!mailing) {
      return null;
    }
    if (!mailing.reference || !providers[mailing.channel]) {
      return this.prepare(mailing);
    }
    return this.prepare(await this.applyStatus(mailing, await providers[mailing.channel].getStatus(await this.getCredentials(condo, mailing.channel, mailing.fund), mailing.reference)));
  }

  /** What the user knows about a letter they sent themselves. */
  async recordEvent(condo, mailingid, { state, date, number, price }) {
    const mailing = await mailings.getById(condo._id, sci.toId(mailingid));
    if (!mailing) {
      return null;
    }
    const allowed = { prepared: ['deposited', 'received'], deposited: ['presented', ...ENDS], presented: ENDS }[mailing.state];
    if (mailing.channel !== 'manual' || !allowed?.includes(state) || (state === 'received' && mailing.state === 'prepared' && mailing.method !== 'hand')) {
      throw new RuleError('mail_state', 'This letter cannot change this way.');
    }
    const day = new Date(date);
    if (Number.isNaN(day.getTime()) || (day > new Date() && toDay(day) > getToday()) || (mailing.events.at(-1)?.date > day)) {
      throw new RuleError('mail_date', 'The date is missing, in the future, or before the previous one.');
    }
    const cost = Number(price);
    const res = await mailings.collection.update({ _id: mailing._id, state: mailing.state }, {
      $set: { state, ...(number && { number: String(number).trim().slice(0, 100) }), ...(price !== undefined && price !== null && price !== '' && Number.isFinite(cost) && cost >= 0 && { price: cost }) }, $push: { events: { state, date: day, source: 'user' } }
    });
    return res;
  }

  /** The scan of a receipt. */
  async uploadProof(condo, mailingid, content) {
    const mailing = await mailings.getById(condo._id, sci.toId(mailingid));
    if (!mailing) {
      return null;
    }
    if (mailing.channel !== 'manual' || content.subarray(0, 5).toString('latin1') !== '%PDF-' || content.length > MAX_FILE) {
      throw new RuleError('file_type', 'Only the PDF files are accepted.');
    }
    return this.addProof(mailing, 'other', content);
  }

  /** Before it leaves, or once it failed. */
  async cancel(condo, mailingid) {
    const mailing = await mailings.getById(condo._id, sci.toId(mailingid));
    if (!mailing) {
      return null;
    }
    const { matched } = await mailings.collection.update({ _id: mailing._id, state: { $in: ['prepared', 'queued', 'failed'] } }, { $set: { state: 'canceled' }, $unset: { auth: '' } });
    if (!matched) {
      throw new RuleError('mail_state', 'This letter cannot change this way.');
    }
    return { matched };
  }

  async retry(condo, mailingid, { code }) {
    const mailing = await mailings.getById(condo._id, sci.toId(mailingid));
    if (!mailing) {
      return null;
    }
    // With a reference, the provider already has it
    if (mailing.state !== 'failed' || mailing.reference || mailing.events.length > 0) {
      throw new RuleError('mail_state', 'This letter cannot change this way.');
    }
    const provider = providers[mailing.channel];
    if (provider?.code && !code) {
      throw new RuleError('mail_code', 'The one-time code of the sender is missing.');
    }
    const auth = provider?.code && encrypt(await provider.authorize(await this.getCredentials(condo, mailing.channel), String(code).trim()));
    const update = (fund) => mailings.collection.update({ _id: mailing._id, state: 'failed' }, { $set: { state: 'queued', ...(auth && { auth }), ...(fund && { fund }) }, $unset: { error: '', reason: '' } });
    // An included letter which failed was given back
    const { matched } = mailing.fund ? await this.container.get('plan').useLetters(condo, { count: 1, units: mailing.units, except: mailing._id }, ([fund]) => update(fund)) : await update();
    if (matched) {
      this.start([mailing]);
    }
    return { matched };
  }

  async readFile(condo, mailingid, fileid = undefined) {
    const mailing = await mailings.getById(condo._id, sci.toId(mailingid));
    const file = fileid ? mailing?.proofs.find((proof) => isSame(proof.file, fileid))?.file : mailing?.file;
    return file ? this.container.get('document').readFile(condo._id, file) : null;
  }

  /** What was sent must stay as it was. */
  async checkDocument(condoid, docid) {
    if (await mailings.count(id(condoid.toString()), { document: id(docid.toString()), state: { $ne: 'canceled' } }) > 0) {
      throw new RuleError('document_sent', 'This document was sent.');
    }
  }

  async notifyManagers(mailing) {
    try {
      const condo = await condominiums.getById(mailing.condo);
      await this.container.get('notification').pushNotificationToUsers(await this.container.get('condominium').getManagers(condo), {
        title: 'notif.mail', description: 'notif.mail_descr', condo: condo._id, icon: 'email-alert', category: 'other', label: getName(mailing.recipient) + ' - ' + mailing.subject, route: '/condominium/' + condo._id + '/mail'
      });
    } catch (error) {
      this.logger.error(error);
    }
  }

  async runHourly() {
    const { collection } = mailings;
    const before = (delay) => new Date(Date.now() - delay);
    // The process stopped in the middle. Our own service starts again when nothing left, a provider maybe received it
    for (const mailing of await collection.find({ state: 'sending', claimed: { $lt: before(STUCK_MINUTES * 60000) } })) {
      if (mailing.channel === 'tracked') {
        await collection.update({ _id: mailing._id, state: 'sending' }, { $set: { state: 'queued' } });
      } else {
        await this.fail(mailing, { uncertain: true });
      }
    }
    // The recipient was not told
    for (const mailing of await collection.find({ channel: 'tracked', state: 'deposited', claimed: { $lt: before(STUCK_MINUTES * 60000) } })) {
      await this.container.get('delivery').notify(mailing);
    }
    await this.start(await collection.find({ $or: [{ state: 'queued' }, { state: 'prepared', file: { $exists: false } }], created: { $lt: before(5 * 60000) } }, { sort: { created: 1 } }));
    await this.container.get('delivery').runHourly();
    const late = { $or: [{ checked: { $exists: false } }, { checked: { $lt: before(CHECK_HOURS * HOUR) } }] };
    // The last proofs come some days after the end
    const recent = { state: { $in: ENDS }, events: { $elemMatch: { state: { $in: ENDS }, date: { $gt: before(30 * 24 * HOUR) } } } };
    for (const mailing of await collection.find({ reference: { $exists: true }, $and: [late, { $or: [{ state: { $in: ['waiting', 'deposited', 'presented'] } }, recent] }] })) {
      await this.refresh(await condominiums.getById(mailing.condo), mailing._id).catch((error) => this.logger.error(error));
    }
  }
}
