import { id } from '../db/connection.js';
import { MATTER_STATES, logentries, matters, suppliers } from '../db/management.js';
import * as sci from '../db/sci.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { prepareFile } from './files.js';
import { runAlone } from './lock.js';
import { checkReferences } from './places.js';
import { getToday } from './scirules.js';

const MAX_FILES = 60;
const MAX_OPEN = 20; // New ones of the same co-owner
const FIELDS = ['type', 'title', 'description', 'place', 'target', 'urgent', 'shared', 'supplier', 'cost', 'insurance'];
const ENDS = ['done', 'refused'];
const isSame = (a, b) => a && b && String(a) === String(b);
const pick = (values, keys) => Object.fromEntries(keys.filter((key) => values[key] !== undefined).map((key) => [key, values[key]]));

/**
 * Incidents, works and insurance claims of a condominium or an SCI. A co-owner or an associate reports something and follows it; the managers
 * do the rest. The reader is { user, manager }, with `manager` for those who see everything.
 */
export default class MatterService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  canSee({ shared, author }, { user, manager }) {
    return manager || shared || isSame(author, user);
  }

  /** The quotes, the insurance and the notes of the managers stay between them. Nobody else knows who reported it. */
  async prepare(matter, { user, manager }, names = undefined) {
    const mine = !!isSame(matter.author, user);
    if (manager) {
      return { ...matter, mine, ...(names && { authorname: await names(matter.author) }) };
    }
    const { quotes, insurance, supplier, cost, author, files, events, ...values } = matter;
    const hide = ({ user: writer, managers, ...item }) => ({ ...item, mine: !!isSame(writer, user) });
    return { ...values, mine, files: files.filter(({ managers }) => !managers).map(hide), events: events.filter(({ managers }) => !managers).map(hide) };
  }

  getNames() {
    const known = new Map();
    return async (userid) => {
      if (!userid) {
        return undefined;
      }
      if (!known.has(String(userid))) {
        const user = await this.container.get('user').getById(userid);
        known.set(String(userid), user && user.contact.firstname + ' ' + user.contact.lastname);
      }
      return known.get(String(userid));
    };
  }

  async getAll(condo, reader) {
    const names = this.getNames();
    const list = (await matters.getAll(condo._id, {}, { num: -1 })).filter((matter) => this.canSee(matter, reader));
    return Promise.all(list.map((matter) => this.prepare(matter, reader, names)));
  }

  async find(condo, matterid, reader) {
    const matter = await matters.getById(condo._id, sci.toId(matterid));
    return matter && this.canSee(matter, reader) ? matter : null;
  }

  async getById(condo, matterid, reader) {
    const matter = await this.find(condo, matterid, reader);
    if (!matter) {
      return null;
    }
    const names = this.getNames();
    const result = await this.prepare(matter, reader, names);
    return reader.manager ? { ...result, events: await Promise.all(matter.events.map(async (event) => ({ ...event, name: await names(event.user) }))) } : result;
  }

  /** What a co-owner reports is only seen by the managers, until they share it. */
  async create(condo, values, { user, manager }) {
    const matter = {
      type: 'incident', urgent: false, shared: false, ...pick(values, manager ? FIELDS : ['title', 'description', 'place', 'target', 'urgent']),
      condo: condo._id, author: user, state: manager ? 'accepted' : 'new', quotes: [], files: [], events: []
    };
    await checkReferences(this.container, condo, { target: matter.target }, manager ? { supplier: suppliers } : {});
    const created = await runAlone('matters' + condo._id, async () => {
      if (!manager && await matters.count(condo._id, { author: user, state: 'new' }) >= MAX_OPEN) {
        throw new RuleError('matter_many', 'Too many reports are waiting for an answer.');
      }
      const [last] = await matters.getAll(condo._id, {}, { num: -1 });
      return matters.create({ ...matter, num: (last?.num || 0) + 1, events: [{ date: new Date(), user, state: matter.state }] });
    });
    if (!manager) {
      await this.notify(condo, created, 'matter_new', await this.container.get('condominium').getManagers(condo), user);
    } else if (created.shared) {
      await this.notify(condo, created, 'matter_shared', undefined, user);
    }
    return this.prepare(created, { user, manager });
  }

  /** Read, change and write one at a time, so that nothing written in the meantime is lost. */
  change(condo, matterid, reader, task) {
    return runAlone('matter' + matterid, async () => {
      const matter = await this.find(condo, matterid, reader);
      if (!matter) {
        return null;
      }
      const values = await task(matter);
      await matters.update(condo._id, matter._id, { ...matter, ...values });
      return { matter, updated: await matters.getById(condo._id, matter._id) };
    });
  }

  async update(condo, matterid, { state, text, log, ...values }, reader) {
    const { user } = reader;
    if (state !== undefined && !MATTER_STATES.includes(state)) {
      throw new InvalidRequestError('Unknown state.');
    }
    await checkReferences(this.container, condo, { target: values.target }, { supplier: suppliers });
    const done = await this.change(condo, matterid, reader, (matter) => {
      const changes = pick(values, FIELDS);
      if (state && state !== matter.state) {
        changes.state = state;
        changes.events = [...matter.events, { date: new Date(), user, state, ...(text && { text }) }];
        changes.closed = ENDS.includes(state) ? new Date() : undefined;
      }
      return changes;
    });
    if (!done) {
      return null;
    }
    const { matter, updated } = done;
    if (updated.state !== matter.state) {
      if (updated.state === 'done' && log) {
        await this.log(condo, updated);
      }
      await this.notify(condo, updated, 'matter_state', matter.author ? [matter.author] : [], user);
    }
    if (updated.shared && !matter.shared) {
      await this.notify(condo, updated, 'matter_shared', undefined, user);
    }
    return this.prepare(updated, reader);
  }

  /** The works which are over are a line of the maintenance log, only once. */
  async log(condo, { _id, num, type, title, supplier, cost, target }) {
    if (await logentries.count(condo._id, { matter: _id }) === 0) {
      const company = supplier && (await suppliers.getById(condo._id, supplier))?.name;
      await logentries.create({ condo: condo._id, type: type === 'works' ? 'works' : 'maintenance', title: title + ' (n° ' + num + ')', date: getToday(), target, supplier, company, cost, matter: _id });
    }
  }

  /** The author and the managers can write. A note between managers is not sent to anybody. */
  async comment(condo, matterid, { text, managers }, reader) {
    const { user, manager } = reader;
    if (!String(text ?? '').trim()) {
      throw new InvalidRequestError('The text is required.');
    }
    const hidden = manager && managers === true;
    const done = await this.change(condo, matterid, reader, (matter) => {
      this.checkWriter(matter, reader);
      return { events: [...matter.events, { date: new Date(), user, text, ...(hidden && { managers: true }) }] };
    });
    if (done && !hidden) {
      await this.notify(condo, done.updated, 'matter_comment', [done.matter.author, ...await this.container.get('condominium').getManagers(condo)].filter(Boolean), user);
    }
    return done && this.prepare(done.updated, reader);
  }

  checkWriter({ author }, { user, manager }) {
    if (!manager && !isSame(author, user)) {
      throw new RuleError('matter_reader', 'Only the managers and the person who reported it can write.');
    }
  }

  /* ---- Files and quotes ---- */

  async addFile(condo, matterid, { content, name, managers }, reader) {
    const documents = this.container.get('document');
    const known = await this.find(condo, matterid, reader);
    if (!known) {
      return null;
    }
    this.checkWriter(known, reader);
    const file = await prepareFile(content, ['pdf', 'jpg']);
    const _id = await documents.writeFile(condo._id, file.content, file.filetype);
    try {
      const done = await this.change(condo, matterid, reader, (matter) => {
        if (matter.files.length >= MAX_FILES) {
          throw new RuleError('matter_files', 'There are already too many files.');
        }
        return { files: [...matter.files, { _id, name: String(name || 'file').trim().slice(0, 200), filetype: file.filetype, user: reader.user, date: new Date(), ...(reader.manager && managers && { managers: true }) }] };
      });
      return { _id, matter: done.updated._id };
    } catch (error) {
      await documents.removeFile(condo._id, _id, file.filetype);
      throw error;
    }
  }

  async readFile(condo, matterid, fileid, reader) {
    const matter = await this.find(condo, matterid, reader);
    const file = matter?.files.find(({ _id, managers }) => isSame(_id, fileid) && (reader.manager || !managers));
    return file ? { content: await this.container.get('document').readFile(condo._id, file._id, file.filetype), filetype: file.filetype } : null;
  }

  async removeFile(condo, matterid, fileid, reader) {
    let removed;
    const done = await this.change(condo, matterid, reader, (matter) => {
      removed = matter.files.find(({ _id, user }) => isSame(_id, fileid) && (reader.manager || isSame(user, reader.user)));
      return { files: matter.files.filter((file) => file !== removed), quotes: matter.quotes.map(({ file, ...quote }) => (isSame(file, removed?._id) ? quote : { ...quote, ...(file && { file }) })) };
    });
    if (!done || !removed) {
      return null;
    }
    await this.container.get('document').removeFile(condo._id, removed._id, removed.filetype);
    return { deleted: 1 };
  }

  async addQuote(condo, matterid, { supplier, label, amount, date, file }, reader) {
    await checkReferences(this.container, condo, {}, { ...(supplier && { supplier: suppliers }) });
    if (supplier && !await suppliers.getById(condo._id, sci.toId(supplier))) {
      throw new InvalidRequestError('Unknown supplier.');
    }
    const done = await this.change(condo, matterid, reader, (matter) => ({
      quotes: [...matter.quotes, { _id: id(), supplier, label, amount, date: date || getToday(), ...(matter.files.some(({ _id }) => isSame(_id, file)) && { file }) }],
      ...(['new', 'accepted'].includes(matter.state) && { state: 'quotes', events: [...matter.events, { date: new Date(), user: reader.user, state: 'quotes' }] })
    }));
    return done && this.prepare(done.updated, reader);
  }

  /** The chosen quote gives the supplier and the cost. */
  async chooseQuote(condo, matterid, quoteid, reader) {
    const done = await this.change(condo, matterid, reader, (matter) => {
      const chosen = matter.quotes.find(({ _id }) => isSame(_id, quoteid));
      if (!chosen) {
        throw new InvalidRequestError('Unknown quote.');
      }
      return {
        supplier: chosen.supplier, cost: chosen.amount, state: 'ordered', closed: undefined, quotes: matter.quotes.map(({ chosen: previous, ...quote }) => ({ ...quote, ...(quote._id === chosen._id && { chosen: true }) })),
        events: [...matter.events, { date: new Date(), user: reader.user, state: 'ordered' }]
      };
    });
    if (done) {
      await this.notify(condo, done.updated, 'matter_state', done.matter.author ? [done.matter.author] : [], reader.user);
    }
    return done && this.prepare(done.updated, reader);
  }

  async removeQuote(condo, matterid, quoteid, reader) {
    const done = await this.change(condo, matterid, reader, (matter) => ({ quotes: matter.quotes.filter(({ _id }) => !isSame(_id, quoteid)) }));
    return done && this.prepare(done.updated, reader);
  }

  async remove(condo, matterid) {
    const matter = await matters.getById(condo._id, sci.toId(matterid));
    if (!matter) {
      return null;
    }
    for (const { _id, filetype } of matter.files) {
      await this.container.get('document').removeFile(condo._id, _id, filetype);
    }
    return matters.remove(condo._id, { _id: matter._id });
  }

  /** Without users, everybody is notified. */
  async notify(condo, { _id, title }, key, users, author) {
    const notif = { title: 'notif.' + key, description: 'notif.' + key + '_descr', condo: condo._id, icon: 'wrench', category: 'other', label: title, route: '/condominium/' + condo._id + '/matter/' + _id };
    const notifications = this.container.get('notification');
    try {
      const list = users || (await this.container.get('condominium').getCurrentOwners(condo._id, true, false)).map(({ owner }) => owner);
      await notifications.pushNotificationToUsers(list.filter((user) => !isSame(user, author)), notif);
    } catch (error) {
      this.logger.error(error);
    }
  }

  async getSuggestions(condo) {
    const count = await matters.count(condo._id, { state: 'new' });
    return count > 0 ? [{ type: 'matters', count }] : [];
  }
}
