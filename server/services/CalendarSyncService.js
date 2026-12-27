import { createHash } from 'node:crypto';
import { calendars, sentdates } from '../db/calendars.js';
import { buildCalendar } from './calendarfile.js';
import { Connectors } from './connectors.js';
import { getToday, addDays, toDay } from './scirules.js';
import { runSync } from './sync.js';
import { getTexts } from './texts.js';

const PAST = 90; // Days
const NOW = 20000; // Somebody waits for the answer
const RUN = 5 * 60000;
const STOPPED = ['calendar_refused', 'calendar_missing', 'connector_missing']; // Trying again with the same password could lock the account
const FATAL = [...STOPPED, 'calendar_full'];

/**
 * Send the dates of everything a user can see to a calendar of their own, which only has them. Nothing is read from it: what they change there is
 * replaced the next time that the date changes here.
 */
export default class CalendarSyncService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.connectors = new Connectors('calendar', container);
  }

  async getAll(owner) {
    const known = new Map((await calendars.getAll(owner)).map((item) => [item.provider, item]));
    return Promise.all((await this.connectors.getAll(owner)).map(async (item) => {
      const calendar = item.connected && known.get(item.provider);
      return calendar ? { ...item, state: await this.getState(calendar) } : item;
    }));
  }

  async getState({ condo: owner, provider, done, error }) {
    return { done, error, copied: await sentdates.count(owner, { provider }) };
  }

  async save(owner, provider, values) {
    const getTarget = async () => (await this.connectors.getCredentials(owner, provider).catch(() => undefined))?.target;
    const before = await getTarget();
    const saved = await this.connectors.save(owner, provider, values);
    if (saved === null) {
      return null;
    }
    // Another calendar is empty
    if (before !== await getTarget()) {
      await sentdates.remove(owner, { provider });
    }
    await calendars.collection.update({ condo: owner, provider }, { $unset: { error: '', failed: '', notified: '' }, $setOnInsert: { created: new Date() } }, { upsert: true });
    return saved;
  }

  async remove(owner, provider) {
    const removal = await this.connectors.remove(owner, provider);
    await calendars.remove(owner, { provider: String(provider) });
    await sentdates.remove(owner, { provider: String(provider) });
    return removal;
  }

  async forget(owner) {
    for (const { provider } of await calendars.getAll(owner)) {
      await this.remove(owner, provider);
    }
  }

  async send({ condo: owner, provider }, limit) {
    const end = Date.now() + limit;
    const user = await this.container.get('user').getById(owner);
    const texts = getTexts(user);
    const dates = (await this.container.get('life').getOfUser(user)).flatMap(({ condo, dates: list }) => list.map((item) => ({ ...item, entity: condo.name })));
    const known = new Map((await sentdates.getAll(owner, { provider })).map((item) => [item.name, item]));
    const start = addDays(getToday(), -PAST);
    const wanted = new Map();
    for (const item of dates) {
      const name = item.key + '.ics';
      // The old ones are not added, but the ones which are already there stay
      if (known.has(name) || toDay(item.enddate || item.date) >= start) {
        wanted.set(name, { item, hash: createHash('sha256').update(buildCalendar('', [item], texts, 0)).digest('hex') });
      }
    }
    const changed = [...wanted].filter(([name, { hash }]) => known.get(name)?.hash !== hash);
    const removed = [...known.values()].filter(({ name, kept }) => !wanted.has(name) && !(kept < getToday())).map(({ name }) => name);
    const module = await this.container.get('module').check('calendar', provider);
    const target = module.open(await this.connectors.getCredentials(owner, provider));
    for (const [name, { item, hash }] of changed) {
      if (Date.now() > end) {
        return;
      }
      await target.put(name, buildCalendar('', [item], texts));
      await sentdates.collection.update({ condo: owner, provider, name }, { $set: { hash, ...(item.type === 'deadline' && { kept: toDay(item.date) }) }, $setOnInsert: { created: new Date() } }, { upsert: true });
    }
    for (const name of removed) {
      if (Date.now() > end) {
        return;
      }
      await target.remove(name);
      await sentdates.remove(owner, { provider, name });
    }
  }

  run(calendar, limit = RUN) {
    return runSync({
      kind: 'calendar', item: calendar, collection: calendars.collection, logger: this.logger, fatal: FATAL, task: () => this.send(calendar, limit),
      notify: () => this.container.get('notification').pushNotificationToUser({ user: calendar.condo, title: 'notif.calendar', description: 'notif.calendar_descr', icon: 'calendar-alert', category: 'other', route: '/user/calendar' })
    });
  }

  /** Asked by the user, who sees the result. The rest follows every hour. */
  async copyNow(owner, provider) {
    const find = async () => (await calendars.getAll(owner, { provider: String(provider) }))[0];
    const calendar = await find();
    if (!calendar) {
      return null;
    }
    await this.run({ ...calendar, notified: true }, NOW);
    return this.getState(await find());
  }

  async runAll() {
    const active = (await this.container.get('module').getActive('calendar')).map(({ id: provider }) => provider);
    for (const calendar of await calendars.collection.find({ provider: { $in: active }, error: { $nin: STOPPED } })) {
      await this.run(calendar);
    }
  }
}
