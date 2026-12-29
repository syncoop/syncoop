import db, { id } from '../db/connection.js';
import * as users from '../db/users.js';
import config from '../config.js';
import { RuleError } from './errors.js';
import { getPeople } from './owners.js';

const ObjectId = id().constructor;
const isSame = (a, b) => String(a) === String(b);
const DAY = 24 * 3600 * 1000;
const MANDATE_DAYS = 430;
const ATTEMPT_DAYS = 365;
const SIGNATURE_DAYS = 365;
const FUND_DAYS = 3 * 366; // Longer than a plan

/** Replace an identifier everywhere in a document. */
const replaceId = (value, from, to) => {
  if (value instanceof ObjectId) {
    return isSame(value, from) ? to : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => replaceId(item, from, to));
  }
  if (value === null || typeof value !== 'object' || value instanceof Date) {
    return value;
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceId(item, from, to)]));
};

/** Rights of the people about their data, and how long it is kept. */
export default class PrivacyService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** Everything known about a user, to give them. */
  async export(userid) {
    const user = id(userid.toString());
    const { _id, ...profile } = await users.getById(user);
    const find = (name, query, projection) => db.get(name).find(query, { projection });
    const assemblies = await find('assemblies', { $or: [{ 'participants.owner': user }, { 'participants.procuration': user }] }, {});
    return {
      exported: new Date(),
      profile: { _id, ...profile },
      organisations: await find('hoas', { $or: [{ owner: user }, { users: user }, { accountants: user }] }, { name: 1 }),
      estates: (await find('estates', { $or: [{ 'owners.user': user }, { 'owners.joint.user': user }] }, {})).map(({ condo, num, type, area, fraction, owners }) => ({
        condominium: condo, num, type, area, fraction, periods: owners.filter((owner) => getPeople(owner).some((person) => isSame(person.user, user))).map(({ fromDate, toDate }) => ({ fromDate, toDate }))
      })),
      associates: await find('sciassociates', { user }, {}),
      assemblies: assemblies.map(({ label, date, condo, participants }) => ({
        label, date, condominium: condo, participations: participants.filter(({ owner, procuration }) => isSame(owner, user) || isSame(procuration, user)).map(({ code, ...values }) => values)
      })),
      sales: await find('estatesales', { 'sellers.user': user }, {}),
      letters: await find('mailings', { 'recipient.key': 'user:' + user }, { auth: 0, code: 0, file: 0, hash: 0, sender: 0 }),
      signatures: (await find('signatures', { 'signers.email': profile.contact.email.toLowerCase() }, {})).map(({ condo, name, state, created, signers }) => ({
        condominium: condo, name, state, created, signatures: signers.filter(({ email }) => email === profile.contact.email.toLowerCase()).map(({ key, image, ...values }) => values)
      })),
      sheets: await find('sheetsignatures', { person: user }, { image: 0, key: 0 }),
      payments: await find('onlinepayments', { payer: 'user:' + user }, { label: 1, provider: 1, amount: 1, refunded: 1, state: 1, method: 1, date: 1, created: 1 }),
      orders: await find('planorders', { user }, { condo: 1, reference: 1, name: 1, total: 1, state: 1, created: 1 }),
      applications: await find('oauthgrants', { user }, { name: 1, client: 1, scopes: 1, created: 1, used: 1 }),
      notificationCopies: await find('notificationCopies', { user }, { condo: 1, email: 1, confirmed: 1, expires: 1 }),
      passkeys: await this.container.get('passkey').getAll(user),
      drives: await find('drives', { condo: user }, { condo: 0 }),
      vaults: await this.container.get('vault').export(user),
      calendars: await find('calendars', { condo: user }, { condo: 0 }),
      calendaraccess: await find('calendaraccesses', { user }, { created: 1, used: 1 }),
      meters: await this.container.get('meterlink').getOfUser(user),
      reports: (await find('matters', { $or: [{ author: user }, { 'events.user': user }] }, {})).map(({ condo, num, title, description, place, state, author, events, created }) => ({
        condominium: condo, num, created, ...(isSame(author, user) && { title, description, place, state }), messages: events.filter((event) => isSame(event.user, user) && event.text).map(({ date, text }) => ({ date, text }))
      })),
      polls: (await find('polls', { 'answers.user': user }, {})).map(({ condo, question, options, answers }) => {
        const { date, options: chosen } = answers.find((answer) => isSame(answer.user, user));
        return { condominium: condo, question, date, answers: options.filter(({ _id: option }) => chosen.some((item) => isSame(item, option))).map(({ label }) => label) };
      }),
      reminders: await find('reminders', { payer: 'user:' + user }, { user: 0, document: 0 }),
      latefees: await find('latefees', { payer: 'user:' + user }, { entry: 0, call: 0 }),
      messages: await find('messages', { $or: [{ fromuser: user }, { foruser: user }] }, {}),
      notifications: await find('notifications', { user }, {}),
      tickets: await find('supportTickets', { user }, {}),
      actions: await find('tracks', { user }, { previous: 0 })
    };
  }

  /**
   * Delete an account. The accounts and the assemblies have to be kept: they only keep the name of the person, as for somebody without
   * account. Nobody else can manage an organisation without its owner, so they have to remove it or give it before.
   */
  async erase(userid, proof) {
    const { _id } = await this.container.get('user').checkProof(userid, proof);
    const user = await users.getById(_id, true);
    if (await db.get('hoas').count({ owner: user._id }) > 0) {
      throw new RuleError('erase_owner', 'This account owns an organisation.');
    }
    this.logger.info('Deleting the account #' + user._id);
    return db.transaction(async () => {
      const filters = {
        estates: { $or: [{ 'owners.user': user._id }, { 'owners.joint.user': user._id }] }, sciassociates: { user: user._id }, assemblies: { $or: [{ 'participants.owner': user._id }, { 'participants.procuration': user._id }] },
        estatesales: { 'sellers.user': user._id }
      };
      const records = new Map();
      for (const [name, query] of Object.entries(filters)) {
        records.set(name, await db.get(name).find(query));
      }
      if ([...records.values()].some((list) => list.length > 0)) {
        const { firstname, lastname } = user.contact;
        const { _id: guest } = await this.container.get('guest').create({ contact: { firstname, lastname } });
        for (const { _id, owners } of records.get('estates')) {
          const replace = ({ user: owner, joint, ...values }) => ({ ...values, ...(isSame(owner, user._id) ? { guest } : owner && { user: owner }), ...(joint && { joint: joint.map(replace) }) });
          await db.get('estates').update({ _id }, { $set: { owners: owners.map(replace) } });
        }
        for (const name of ['onlinepayments', 'reminders', 'latefees']) {
          await db.get(name).updateAll({ payer: 'user:' + user._id }, { $set: { payer: 'guest:' + guest } });
        }
        await db.get('letters').updateAll({ key: 'user:' + user._id }, { $set: { key: 'guest:' + guest } });
        for (const { _id } of records.get('sciassociates')) {
          await db.get('sciassociates').update({ _id }, { $set: { guest }, $unset: { user: '', email: '' } });
        }
        for (const { _id, participants, sheet } of records.get('assemblies')) {
          await db.get('assemblies').update({ _id }, { $set: { participants: replaceId(participants, user._id, guest), ...(sheet && { sheet: replaceId(sheet, user._id, guest) }) } });
        }
        await db.get('sheetsignatures').updateAll({ person: user._id }, { $set: { person: guest, key: String(guest) } });
        for (const { _id, sellers } of records.get('estatesales')) {
          await db.get('estatesales').update({ _id }, { $set: { sellers: sellers.map(({ user: seller, ...values }) => (isSame(seller, user._id) ? { ...values, guest } : { ...values, ...(seller && { user: seller }) })) } });
        }
      }
      // The proofs of what was sent are kept as long as the other ones
      await db.get('mailchoices').remove({ key: 'user:' + user._id });
      await this.container.get('oauth').removeGrants({ user: user._id });
      await this.container.get('passkey').removeAll(user._id);
      await this.container.get('drive').forget(user._id);
      await this.container.get('vault').forget({ owner: user._id });
      await this.container.get('calendarsync').forget(user._id);
      await this.container.get('calendarserver').removeAccess(user._id);
      await db.get('hoas').updateAll({ $or: [{ users: user._id }, { accountants: user._id }] }, { $pull: { users: user._id, accountants: user._id } });
      await db.get('documents').updateAll({ forusers: user._id }, { $pull: { forusers: user._id } });
      // What was reported stays useful to the others, without its author
      for (const { _id, author, files, events } of await db.get('matters').find({ $or: [{ author: user._id }, { 'events.user': user._id }, { 'files.user': user._id }] })) {
        const forget = ({ user: writer, ...item }) => ({ ...item, ...(writer && !isSame(writer, user._id) && { user: writer }) });
        await db.get('matters').update({ _id }, { $set: { files: files.map(forget), events: events.map(forget) }, ...(isSame(author, user._id) && { $unset: { author: '' } }) });
      }
      await db.get('polls').updateAll({ 'answers.user': user._id }, { $pull: { answers: { user: user._id } } });
      await db.get('messages').remove({ $or: [{ fromuser: user._id }, { foruser: user._id }] });
      await db.get('notifications').remove({ user: user._id });
      await db.get('notificationCopies').remove({ user: user._id });
      await db.get('supportTickets').remove({ user: user._id });
      await db.get('planorders').updateAll({ user: user._id }, { $unset: { user: '' } });
      await db.get('users').remove({ _id: user._id });
      return { deleted: 1 };
    });
  }

  /** Every day: remove what is not useful anymore. The durations are in the configuration. */
  async applyRetention(now = new Date()) {
    const { tenantContact, notifications, mail, unconfirmed } = config.retention;
    const before = (days) => new Date(now.getTime() - days * DAY);
    const leases = db.get('scileases');
    let tenants = 0;
    for (const { _id, tenants: list } of await leases.find({ enddate: { $lt: before(tenantContact) }, $or: [{ 'tenants.email': { $exists: true } }, { 'tenants.phone': { $exists: true } }, { 'aid.claimnumber': { $exists: true } }] })) {
      await leases.update({ _id }, { $set: { tenants: list.map(({ firstname, lastname }) => ({ firstname, lastname })) }, $unset: { 'aid.claimnumber': '' } });
      tenants++;
    }
    const documents = this.container.get('document');
    const letters = await db.get('mailings').find({ created: { $lt: before(mail) } });
    for (const { _id, condo, file, proofs } of letters) {
      for (const fileid of [file, ...proofs.map((proof) => proof.file)].filter(Boolean)) {
        await documents.removeFile(condo, fileid);
      }
      await db.get('mailings').remove({ _id });
    }
    // The signed documents stay, but not what was refused, canceled or late, once it does not count in a plan anymore. The drawings of a sheet are in its document
    const requests = await db.get('signatures').find({ current: { $exists: false }, ended: { $lt: before(SIGNATURE_DAYS) }, $or: [{ fund: { $exists: false } }, { created: { $lt: before(FUND_DAYS) } }] });
    for (const { _id, condo, file } of requests) {
      await documents.removeFile(condo, file);
      await db.get('signatures').remove({ _id });
    }
    const result = {
      tenants,
      signatures: requests.length,
      sheets: (await db.get('sheetsignatures').remove({ created: { $lt: before(SIGNATURE_DAYS) } })).deleted,
      letters: letters.length,
      // Only what was really paid is part of the books
      payments: (await db.get('onlinepayments').remove({ state: { $in: ['failed', 'canceled', 'expired'] }, created: { $lt: before(ATTEMPT_DAYS) } })).deleted,
      // A direct debit can be contested during 13 months
      mandates: (await db.get('sepamandates').remove({ revoked: { $lt: before(MANDATE_DAYS) } })).deleted,
      meterlinks: (await this.container.get('meterlink').applyRetention(now)).deleted,
      applications: (await this.container.get('oauth').applyRetention(now)).deleted,
      notifications: (await db.get('notifications').remove({ created: { $lt: before(notifications) } })).deleted,
      users: (await db.get('users').remove({ state: 'unconfirmed', created: { $lt: before(unconfirmed) } })).deleted
    };
    this.logger.info('Retention applied', result);
    return result;
  }
}
