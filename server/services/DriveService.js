import { createHash, randomBytes } from 'node:crypto';
import * as condominiums from '../db/condominiums.js';
import db from '../db/connection.js';
import { copies, drives } from '../db/drives.js';
import * as estates from '../db/estates.js';
import * as hoas from '../db/hoas.js';
import { Connectors } from './connectors.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { MIME } from './files.js';
import { runUnlessLocked } from './lock.js';
import { decrypt, encrypt } from './mail/secrets.js';

const ATTEMPTS = 5; // For a file which fails alone
const IN_A_ROW = 3;
const NOW = 20000; // Somebody waits for the answer
const RUN = 5 * 60000;
const PATIENCE = 24 * 3600000; // Before somebody is told that the drive does not answer
const CONNECTION = 20 * 60000; // To give the access on the page of the service
const IDLE = 30 * 86400000; // Microsoft ends an access after 90 days without use, Google after 6 months
const STOPPED = ['drive_refused', 'drive_ended', 'connector_missing']; // Trying again with the same password could lock the account
const NAME = 120;

/** A name accepted by every drive. */
export const cleanName = (value) => String(value ?? '').replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME).replace(/^\.+|[. ]+$/g, '') || '-';

const getVersion = ({ signed, created }) => signed || created;

/** Where a document goes. The end of its identifier keeps apart the ones with the same name, and lets its signed version replace it. */
export function getPlace(document, entity) {
  const day = document.created.toISOString().slice(0, 10);
  return { folders: [cleanName(entity), day.slice(0, 4)], name: day + ' ' + cleanName(document.name) + ' (' + String(document._id).slice(-6) + ').' + document.filetype };
}

/**
 * Copies of the documents on the drive of an organisation, with everything it manages, or of a user, with only what they can read as a co-owner or
 * an associate. It only writes: what is removed or changed on the drive has no effect here, and what is removed here stays there.
 */
export default class DriveService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.connectors = new Connectors('drive', container);
  }

  /** The accounts, with what was copied. */
  async getAll(owner) {
    const known = new Map((await drives.getAll(owner)).map((drive) => [drive.provider, drive]));
    return Promise.all((await this.connectors.getAll(owner)).map(async (item) => {
      const drive = item.connected && known.get(item.provider);
      return drive ? { ...item, drive: await this.getState(drive) } : item;
    }));
  }

  async getState(drive) {
    const { documents, waiting, abandoned } = await this.compare(drive);
    const { shared, personal, done, error } = drive;
    return { shared, personal, done, error, copied: documents.length - waiting.length - abandoned, waiting: waiting.length, failed: abandoned };
  }

  /** Which documents: a user can choose. */
  getChoices(level, { shared, personal }) {
    const choices = level === 'user' ? { shared: shared !== false, personal: personal !== false } : { shared: true, personal: true };
    if (!choices.shared && !choices.personal) {
      throw new InvalidRequestError('Choose which documents are copied.');
    }
    return choices;
  }

  /** The copies start again with these choices. */
  start(owner, level, provider, choices) {
    return drives.collection.update({ condo: owner, provider }, { $set: { level, ...choices, used: new Date() }, $unset: { error: '', failed: '', notified: '' }, $setOnInsert: { created: new Date() } }, { upsert: true });
  }

  /** Address of the service where the user gives the access. They come back with the state, which only works for them and for this drive. */
  async connect(owner, level, provider, user, values) {
    const module = this.container.get('module').find('drive', provider) && await this.container.get('module').check('drive', provider);
    if (!module?.connect) {
      return null;
    }
    const verifier = randomBytes(32).toString('base64url');
    const state = [level === 'user' ? 'user' : owner, provider, encrypt({ owner: String(owner), provider, user: String(user), verifier, choices: this.getChoices(level, values), until: Date.now() + CONNECTION })].join('.');
    return { url: module.connect({ state, challenge: createHash('sha256').update(verifier).digest('base64url') }) };
  }

  async finish(owner, level, provider, user, { state, code }) {
    const known = decrypt(String(state ?? '').split('.').slice(2).join('.'));
    if (!code || !known || known.owner !== String(owner) || known.provider !== provider || known.user !== String(user) || !(known.until > Date.now())) {
      throw new RuleError('drive_state', 'The connection expired: start again.');
    }
    const module = await this.container.get('module').check('drive', provider);
    const credentials = await module.finish(String(code), known.verifier);
    const previous = await this.connectors.getCredentials(owner, provider).catch(() => undefined);
    // Another account is empty
    if (!credentials.target || previous?.target !== credentials.target) {
      await copies.remove(owner, { provider });
    }
    const saved = await this.connectors.store(owner, provider, { ...credentials, test: false });
    await this.start(owner, level, provider, known.choices);
    return saved;
  }

  /** `level` is `organisation` or `user`. */
  async save(owner, level, provider, { shared, personal, ...values }) {
    const choices = this.getChoices(level, { shared, personal });
    if (this.container.get('module').find('drive', provider)?.connect) {
      // The access itself is given with `connect`
      const { matched } = await drives.collection.update({ condo: owner, provider }, { $set: choices });
      return matched ? { saved: true } : null;
    }
    const getTarget = async () => {
      const item = (await this.connectors.getAll(owner)).find((other) => other.provider === provider);
      return JSON.stringify(item?.values);
    };
    const before = await getTarget();
    const saved = await this.connectors.save(owner, provider, values);
    if (saved === null) {
      return null;
    }
    // Another place is empty
    if (before !== await getTarget()) {
      await copies.remove(owner, { provider });
    }
    await this.start(owner, level, provider, choices);
    return saved;
  }

  async remove(owner, provider) {
    const removal = await this.connectors.remove(owner, provider);
    await drives.remove(owner, { provider: String(provider) });
    await copies.remove(owner, { provider: String(provider) });
    return removal;
  }

  /** With the organisation or the account of the user. */
  async forget(owner) {
    for (const { provider } of await drives.getAll(owner)) {
      await this.remove(owner, provider);
    }
  }

  /** The entities of a drive, and which of their documents can be copied. */
  async getSource({ condo: owner, level, shared, personal }) {
    if (level === 'organisation') {
      return { entities: await condominiums.getAllByHOA(owner), filter: {} };
    }
    const user = await this.container.get('user').getById(owner);
    if (user?.state !== 'active') {
      return { entities: [], filter: {} };
    }
    // What they manage goes to the drive of the organisation. The rule of the two-step sign-in is the one of the pages
    const secured = !!user.twofactor?.enabled || (await this.container.get('passkey').getAll(owner)).length > 0;
    const own = new Set([...(await estates.getCurrentlyOwnedEstates(owner)).map(({ condo }) => String(condo)), ...(await this.container.get('sci').getAllByUser(owner)).map(({ _id }) => String(_id))]);
    const entities = (await this.container.get('condominium').getAll({ _id: owner, secured })).filter(({ _id, hoa }) => hoa && own.has(String(_id)));
    return { entities, filter: { $or: [...(shared ? [{ forusers: { $exists: false } }] : []), ...(personal ? [{ forusers: owner }] : [])] } };
  }

  /** What still has to be copied. */
  async compare(drive) {
    const { entities, filter } = await this.getSource(drive);
    const documents = entities.length === 0 ? [] : await db.get('documents').find({ ...filter, condo: { $in: entities.map(({ _id }) => _id) } }, { sort: { created: 1 } });
    const known = new Map((await copies.getAll(drive.condo, { provider: drive.provider })).map((copy) => [String(copy.document), copy]));
    const missing = documents.filter((document) => !(known.get(String(document._id))?.version >= getVersion(document)));
    const waiting = missing.filter(({ _id }) => !(known.get(String(_id))?.attempts >= ATTEMPTS));
    return { documents, waiting, abandoned: missing.length - waiting.length, names: new Map(entities.map(({ _id, name }) => [String(_id), name])) };
  }

  async copy(drive, limit) {
    const { condo: owner, provider } = drive;
    const end = Date.now() + limit;
    const { waiting, names } = await this.compare(drive);
    const isIdle = !!this.container.get('module').find('drive', provider)?.connect && !(drive.used > Date.now() - IDLE);
    if (waiting.length === 0 && !drive.error && !isIdle) {
      return;
    }
    const module = await this.container.get('module').check('drive', provider);
    const target = module.open(await this.connectors.getCredentials(owner, provider), (refresh, credentials) => this.connectors.renew(owner, provider, refresh, credentials));
    if (waiting.length === 0 || isIdle) {
      await target.keep?.();
      await drives.collection.update({ condo: owner, provider }, { $set: { used: new Date() } });
    }
    let failures = 0;
    for (const document of waiting) {
      if (Date.now() > end) {
        return;
      }
      const save = (changes) => copies.collection.update({ condo: owner, provider, document: document._id }, { ...changes, $setOnInsert: { created: new Date() } }, { upsert: true });
      try {
        const { folders, name } = getPlace(document, names.get(String(document.condo)));
        await target.put(folders, name, await this.container.get('document').readFile(document.condo, document._id, document.filetype), MIME[document.filetype]);
        await save({ $set: { version: getVersion(document), attempts: 0 } });
        failures = 0;
      } catch (error) {
        if (error.whole) {
          throw error;
        }
        this.logger.warn('The document #' + document._id + ' cannot be copied: ' + error.message);
        await save({ $inc: { attempts: 1 } });
        if (++failures >= IN_A_ROW) {
          throw error;
        }
      }
    }
  }

  /** Copy what is missing, once at a time, and remember how it ended. */
  run(drive, limit = RUN) {
    const { condo: owner, provider } = drive;
    const save = (changes) => drives.collection.update({ condo: owner, provider }, changes);
    return runUnlessLocked('drive:' + owner + provider, async () => {
      try {
        await this.copy(drive, limit);
        await save({ $set: { done: new Date() }, $unset: { failed: '', error: '', notified: '' } });
      } catch (error) {
        this.logger.warn('The drive of #' + owner + ' failed: ' + error.message);
        const failed = drive.failed || new Date();
        const code = error.code && /^[a-z_]+$/.test(error.code) ? error.code : 'drive_failed';
        const told = !drive.notified && (STOPPED.includes(code) || code === 'drive_full' || Date.now() - failed > PATIENCE);
        await save({ $set: { failed, error: code, ...(told && { notified: true }) } });
        if (told) {
          await this.notify(drive);
        }
      }
    });
  }

  async notify({ condo: owner, level }) {
    const user = level === 'user' ? owner : (await hoas.getById(owner))?.owner;
    if (user) {
      await this.container.get('notification').pushNotificationToUser({
        user, title: 'notif.drive', description: 'notif.drive_descr', icon: 'cloud-alert', category: 'other', route: level === 'user' ? '/user/drive' : '/hoa/' + owner + '/settings'
      });
    }
  }

  /** Asked by the owner, who sees the result. The rest follows every hour. */
  async copyNow(owner, provider) {
    const find = async () => (await drives.getAll(owner, { provider: String(provider) }))[0];
    const drive = await find();
    if (!drive) {
      return null;
    }
    await copies.collection.updateAll({ condo: owner, provider: drive.provider, attempts: { $gt: 0 } }, { $set: { attempts: 0 } });
    // They see the error: nobody has to be told
    await this.run({ ...drive, notified: true }, NOW);
    return this.getState(await find());
  }

  async runAll() {
    const active = (await this.container.get('module').getActive('drive')).map(({ id: provider }) => provider);
    for (const drive of await drives.collection.find({ provider: { $in: active }, error: { $nin: STOPPED } })) {
      await this.run(drive);
    }
  }
}
