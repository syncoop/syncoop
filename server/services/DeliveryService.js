import { formatDay } from './scirules.js';
import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pug from 'pug';
import config from '../config.js';
import { mailings } from '../db/mail.js';
import { id } from '../db/connection.js';
import { getDay } from './assemblyrules.js';
import { RuleError } from './errors.js';
import { getName } from './mail/http.js';
import { getSeal, sealPDF } from './mail/seal.js';
import { getTexts } from './texts.js';

const DAY = 86400000;
const CODE_MINUTES = 15;
const CODE_ATTEMPTS = 5;
const REMINDER_DAYS = 5; // Before the end
const PROOFS = { deposited: 'deposit', received: 'reception', refused: 'refusal', unclaimed: 'unclaimed' };

const hash = (content) => createHash('sha256').update(content).digest('hex');
const isEqual = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const addDays = (day, count) => new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10);
const format = (date, language) => new Date(date).toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeStyle: 'long', timeZone: config.timeZone });
const renderProof = pug.compileFile(fileURLToPath(new URL('../emails/proof.pug', import.meta.url)));

/**
 * Digital delivery with proof, made by this server. It follows what the law asks from an electronic registered letter (articles R. 53-1 to R. 53-4
 * of the code des postes et des communications électroniques): proof of deposit, sender unknown until the answer, fifteen days to accept or
 * refuse, sealed proof of each step. It is NOT one: this needs a provider qualified by the ANSSI (article L. 100), and presenting it as one is
 * punished (article L. 101). To become one: check the identity of both parties (`checkIdentity`), use a seal and a time stamping authority
 * which are qualified (configuration), and pass the audit.
 */
export default class DeliveryService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  isEnabled() {
    return config.delivery.enabled && this.container.get('externalcontact').canSend();
  }

  /** Not stored: the link works as long as the letter exists. */
  getToken(mailingid) {
    return mailingid + '-' + createHmac('sha256', config.tokenSecret).update('delivery:' + mailingid).digest('hex');
  }

  async getByToken(token) {
    const [, mailingid] = String(token ?? '').match(/^([0-9a-f]{24})-[0-9a-f]{64}$/) || [];
    const mailing = mailingid && isEqual(String(token), this.getToken(mailingid)) ? await mailings.collection.findOne({ _id: id(mailingid), channel: 'tracked' }) : null;
    if (!mailing || !['notified', 'received', 'refused', 'unclaimed'].includes(mailing.state)) {
      throw new RuleError('link_invalid', 'This link is not valid anymore.');
    }
    return mailing;
  }

  isLate({ deadline }) {
    return getDay(new Date()) > deadline;
  }

  isReadable({ state, events }) {
    const received = events.find((event) => event.state === 'received');
    return state === 'received' && Date.now() - received.date < config.delivery.access * DAY;
  }

  /** What the recipient sees. The sender and the subject are only told once they answered. */
  prepare(mailing) {
    const { state, number, deadline, recipient, sender, subject, events, language } = mailing;
    const answered = ['received', 'refused'].includes(state);
    return {
      state: state === 'notified' && this.isLate(mailing) ? 'unclaimed' : state, number, deadline, language, recipient: getName(recipient), notified: events.find((event) => event.state === 'notified')?.date,
      ...(answered && { sender: sender.name, subject, answered: events.at(-1).date }), readable: this.isReadable(mailing), proof: answered && mailing.proofs.some(({ type }) => type === PROOFS[state])
    };
  }

  /** Deposit, with its proof, then tell the recipient. */
  async send(mailing) {
    const deposited = await this.record(mailing, 'sending', 'deposited');
    if (deposited) {
      // It is deposited: a proof which fails is made later
      await this.completeProofs(deposited).catch((error) => this.logger.error(error));
      await this.notify(deposited);
    }
  }

  async notify(mailing) {
    const contact = this.container.get('externalcontact');
    const deadline = addDays(getDay(new Date()), config.delivery.days);
    const { language, recipient } = mailing;
    const sent = await contact.sendDelivery(recipient, { token: this.getToken(mailing._id), number: mailing.number, deadline: formatDay(deadline, language), reminder: false }, language);
    const notified = await this.record(mailing, 'deposited', sent ? 'notified' : 'undeliverable', sent ? { deadline } : { error: 'mail_unsent' });
    if (notified && !sent) {
      await this.container.get('mail').notifyManagers(notified);
    }
  }

  /** The state only changes once: returns nothing when somebody else changed it in the meantime. */
  async record(mailing, from, state, values = {}, event = {}) {
    const { matched } = await mailings.collection.update({ _id: mailing._id, state: from }, { $set: { ...values, state }, $push: { events: { state, date: new Date(), source: 'service', ...event } } });
    return matched ? mailings.getById(mailing.condo, mailing._id) : undefined;
  }

  /** Who answers has access to the mailbox of the recipient. A qualified service would check their identity here. */
  async sendCode(mailing) {
    if (mailing.state !== 'notified' || this.isLate(mailing)) {
      throw new RuleError('delivery_closed', 'It is too late, or already answered.');
    }
    const code = String(randomInt(1000000)).padStart(6, '0');
    await mailings.collection.update({ _id: mailing._id, state: 'notified' }, { $set: { code: { hash: hash(mailing._id + code), expires: new Date(Date.now() + CODE_MINUTES * 60000), attempts: 0 } } });
    if (!await this.container.get('externalcontact').sendDeliveryCode(mailing.recipient, code, mailing.language)) {
      throw new RuleError('mail_unsent', 'The email cannot be sent.');
    }
    return { sent: true };
  }

  async checkIdentity(mailing, code) {
    const query = { _id: mailing._id, state: 'notified', 'code.expires': { $gt: new Date() }, 'code.attempts': { $lt: CODE_ATTEMPTS } };
    // Counted before it is compared: the attempts cannot be made together
    const current = await mailings.collection.increment(query, { 'code.attempts': 1 });
    if (!current || !isEqual(current.code.hash, hash(mailing._id + String(code ?? '').trim()))) {
      throw new RuleError('delivery_code', 'The code is not valid, or expired.');
    }
    return 'code';
  }

  async answer(mailing, { code, accept }, ip) {
    if (typeof accept !== 'boolean') {
      throw new RuleError('delivery_closed', 'An answer is required.');
    }
    if (mailing.state !== 'notified' || this.isLate(mailing)) {
      throw new RuleError('delivery_closed', 'It is too late, or already answered.');
    }
    const identity = await this.checkIdentity(mailing, code);
    const answered = await this.record(mailing, 'notified', accept ? 'received' : 'refused', {}, { ip, identity });
    if (!answered) {
      throw new RuleError('delivery_closed', 'It is too late, or already answered.');
    }
    // The answer is recorded: a proof which fails is made later
    await this.completeProofs(answered).catch((error) => this.logger.error(error));
    if (!accept) {
      await this.container.get('mail').notifyManagers(answered);
    }
    return this.prepare(await mailings.getById(mailing.condo, mailing._id));
  }

  async readLetter(mailing) {
    if (!this.isReadable(mailing)) {
      throw new RuleError('link_invalid', 'This link is not valid anymore.');
    }
    return this.container.get('document').readFile(mailing.condo, mailing.file);
  }

  async readProof(mailing) {
    const proof = mailing.proofs.find(({ type }) => type === PROOFS[mailing.state]);
    return proof ? this.container.get('document').readFile(mailing.condo, proof.file) : null;
  }

  /** One proof for each step, with the hash of the previous one: none can be changed, added or removed afterwards. */
  async completeProofs(mailing) {
    const documents = this.container.get('document');
    let proofs = [...mailing.proofs];
    for (const event of mailing.events.filter(({ state }) => PROOFS[state])) {
      const type = PROOFS[event.state];
      if (proofs.some((proof) => proof.type === type)) {
        continue;
      }
      const texts = getTexts({ language: mailing.language });
      const title = texts['proof_' + type];
      const seal = await getSeal();
      const html = renderProof({
        t: (key) => texts[key], title, language: mailing.language, number: mailing.number, subject: event.state === 'refused' || event.state === 'unclaimed' ? undefined : mailing.subject, date: format(event.date, mailing.language), iso: event.date.toISOString(),
        sender: { name: mailing.sender.name, email: mailing.sender.email }, recipient: { name: getName(mailing.recipient), email: mailing.recipient.email }, event,
        steps: mailing.events.filter(({ date }) => date <= event.date).map(({ state, date }) => ({ label: texts['mailstate_' + state], date: format(date, mailing.language) })),
        hash: mailing.hash, previous: proofs.at(-1)?.hash, seal, stamped: !!config.seal.timestampUrl, operator: config.seal.name
      });
      const { content, date } = await sealPDF(await documents.renderPDF(html), title);
      const file = await documents.writeFile(mailing.condo, content);
      const proof = { type, file, date: date || new Date(), hash: hash(content), stamped: !!date };
      const { matched } = await mailings.collection.update({ _id: mailing._id, proofs: { $size: proofs.length }, 'proofs.type': { $ne: type } }, { $push: { proofs: proof } });
      if (!matched) {
        // Another process made it
        await documents.removeFile(mailing.condo, file);
        return;
      }
      proofs = [...proofs, proof];
    }
  }

  /** The recipients who did not answer are reminded once, then it is unclaimed the day after the last one. */
  async runHourly() {
    const today = getDay(new Date());
    const waiting = await mailings.collection.find({ channel: 'tracked', state: 'notified' });
    for (const mailing of waiting) {
      if (this.isLate(mailing)) {
        const ended = await this.record(mailing, 'notified', 'unclaimed');
        if (ended) {
          await this.completeProofs(ended).catch((error) => this.logger.error(error));
          await this.container.get('mail').notifyManagers(ended);
        }
      } else if (!mailing.reminded && today >= addDays(mailing.deadline, -REMINDER_DAYS)) {
        await mailings.collection.update({ _id: mailing._id }, { $set: { reminded: new Date() } });
        await this.container.get('externalcontact').sendDelivery(mailing.recipient, { token: this.getToken(mailing._id), number: mailing.number, deadline: formatDay(mailing.deadline, mailing.language), reminder: true }, mailing.language);
      }
    }
    // The ones which failed, or whose time stamp was not available. Not the ones being made now
    const recent = new Date(Date.now() - 5 * 60000);
    for (const [state, type] of Object.entries(PROOFS)) {
      for (const mailing of await mailings.collection.find({ channel: 'tracked', 'proofs.type': { $ne: type }, events: { $elemMatch: { state, date: { $lt: recent } } } })) {
        await this.completeProofs(mailing).catch((error) => this.logger.error(error));
      }
    }
  }
}
