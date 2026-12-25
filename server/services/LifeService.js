import { id } from '../db/connection.js';
import * as assemblies from '../db/assemblies.js';
import * as fundraisings from '../db/fundraisings.js';
import { events, polls } from '../db/management.js';
import * as sci from '../db/sci.js';
import * as tasks from '../db/tasks.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { runAlone } from './lock.js';
import { addDays, getToday, toDay } from './scirules.js';

const isSame = (a, b) => a && b && String(a) === String(b);

/** Shared calendar and polls of a condominium or an SCI. The reader is { user, manager }. */
export default class LifeService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /* ---- Calendar ---- */

  /** What the managers wrote, with what the application already knows. The dates of the contracts and of the taxes are for the managers. */
  async getCalendar(condo, { manager }) {
    const own = (await events.getAll(condo._id, {}, { date: 1 })).filter(({ managers }) => manager || !managers);
    const meetings = (await assemblies.getAllByCondo(condo._id)).filter(({ state, date }) => date && (state === 'published' || state === 'opened' || state === 'closed' || (manager && state === 'draft')));
    const calls = condo.type === 'sci' ? [] : (await fundraisings.getAll(condo._id)).filter(({ state }) => state === 'published');
    const list = [
      ...own.map(({ _id, title, ...event }) => ({ ...event, type: 'event', target: _id, label: title })),
      ...meetings.map(({ _id, label, date, place }) => ({ type: 'assembly', target: _id, label, date, place, allday: false })),
      ...calls.flatMap(({ _id, label, splits }) => splits.map(({ duedate }, index) => ({ type: 'call', target: _id, label: label + ' ' + (index + 1) + '/' + splits.length, date: duedate, allday: true })))
    ];
    if (manager) {
      const others = [
        ...(await tasks.getAll(condo._id)).filter(({ duedate, done }) => duedate && !done).map(({ _id, label, duedate }) => ({ type: 'task', target: _id, label, date: duedate })),
        ...await this.container.get('supplier').getDates(condo), ...await this.container.get('logbook').getDates(condo),
        ...(condo.type === 'sci' ? (await this.container.get('scireport').getDeadlines(condo)).map(({ type, label, date }) => ({ type: 'deadline', kind: type, label, date })) : [])
      ];
      list.push(...others.map((item) => ({ ...item, allday: true, managers: true })));
    }
    return list.sort((a, b) => a.date - b.date);
  }

  async saveEvent(condo, values, eventid = undefined, user = undefined) {
    const event = { allday: true, managers: false, ...values, condo: condo._id };
    if (eventid) {
      return events.update(condo._id, sci.toId(eventid), event);
    }
    const created = await events.create(event);
    if (!created.managers) {
      await this.notify(condo, 'event', created.title, 'calendar', user);
    }
    return created;
  }

  removeEvent(condo, eventid) {
    return events.remove(condo._id, { _id: sci.toId(eventid) });
  }

  /* ---- Polls ---- */

  isOpen({ closed, enddate }) {
    return !closed && (!enddate || toDay(enddate) >= getToday());
  }

  /** The result is given once the user answered, or at the end. */
  prepare(poll, { user, manager }, names = undefined) {
    const { answers, ...values } = poll;
    const mine = answers.find((answer) => isSame(answer.user, user));
    const open = this.isOpen(poll);
    const visible = manager || !!mine || !open;
    return {
      ...values, open, count: answers.length, mine: mine?.options || [],
      options: poll.options.map((option) => {
        const chosen = answers.filter(({ options }) => options.some((item) => isSame(item, option._id)));
        return { ...option, ...(visible && { count: chosen.length }), ...(visible && !poll.secret && names && { names: chosen.map((answer) => names.get(String(answer.user))).filter(Boolean) }) };
      })
    };
  }

  async getPolls(condo, reader) {
    const list = await polls.getAll(condo._id, {}, { created: -1 });
    const names = new Map();
    for (const userid of new Set(list.filter(({ secret }) => !secret).flatMap(({ answers }) => answers.map(({ user }) => String(user))))) {
      const user = await this.container.get('user').getById(id(userid));
      names.set(userid, user && user.contact.firstname + ' ' + user.contact.lastname);
    }
    return list.map((poll) => this.prepare(poll, reader, names));
  }

  async createPoll(condo, { question, description, options, multiple, secret, enddate }, user) {
    if (enddate && toDay(enddate) < getToday()) {
      throw new InvalidRequestError('The end is in the past.');
    }
    const labels = [...new Set((Array.isArray(options) ? options : []).map((label) => String(label ?? '').trim()).filter(Boolean))];
    const poll = await polls.create({ condo: condo._id, question, description, options: labels.map((label) => ({ _id: id(), label })), multiple: multiple === true, secret: secret === true, enddate, answers: [] });
    await this.notify(condo, 'poll', poll.question, 'poll', user);
    return this.prepare(poll, { user, manager: true });
  }

  /** The answer can change until the end. */
  answer(condo, pollid, { options }, reader) {
    return runAlone('poll' + pollid, async () => {
      const poll = await polls.getById(condo._id, sci.toId(pollid));
      if (!poll) {
        return null;
      }
      if (!this.isOpen(poll)) {
        throw new RuleError('poll_closed', 'This poll is over.');
      }
      const chosen = poll.options.filter(({ _id }) => Array.isArray(options) && options.map(String).includes(String(_id))).map(({ _id }) => _id);
      if (chosen.length === 0 || (chosen.length > 1 && !poll.multiple)) {
        throw new InvalidRequestError('Choose an answer.');
      }
      // The managers are not always co-owners or associates: they organise it
      if (!(await this.container.get('condominium').getCurrentOwners(condo._id, true, false)).some(({ owner }) => isSame(owner, reader.user))) {
        throw new RuleError('poll_member', 'Only the co-owners or the associates can answer.');
      }
      const answers = [...poll.answers.filter(({ user }) => !isSame(user, reader.user)), { user: reader.user, options: chosen, date: new Date() }];
      await polls.update(condo._id, poll._id, { ...poll, answers });
      return this.prepare({ ...poll, answers }, reader);
    });
  }

  closePoll(condo, pollid) {
    return runAlone('poll' + pollid, () => polls.set(condo._id, sci.toId(pollid), { closed: new Date() }));
  }

  removePoll(condo, pollid) {
    return polls.remove(condo._id, { _id: sci.toId(pollid) });
  }

  async getSuggestions(condo, user) {
    const list = (await polls.getAll(condo._id)).filter((poll) => this.isOpen(poll) && !poll.answers.some((answer) => isSame(answer.user, user)));
    if (list.length === 0 || !(await this.container.get('condominium').getCurrentOwners(condo._id, true, false)).some(({ owner }) => isSame(owner, user))) {
      return [];
    }
    return list.map(({ _id, question, enddate }) => ({ type: 'poll', target: _id, label: question, ...(enddate && { date: enddate }) }));
  }

  async notify(condo, key, label, page, author) {
    try {
      const owners = (await this.container.get('condominium').getCurrentOwners(condo._id, true, false)).map(({ owner }) => owner).filter((owner) => !isSame(owner, author));
      await this.container.get('notification').pushNotificationToUsers(owners, { title: 'notif.' + key, description: 'notif.' + key + '_descr', condo: condo._id, icon: 'calendar', category: 'other', label, route: '/condominium/' + condo._id + '/' + page });
    } catch (error) {
      this.logger.error(error);
    }
  }
}

/** File for the other calendars (RFC 5545). */
export function buildCalendar(condo, list) {
  const escape = (text) => String(text ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  // A line has 75 bytes at most
  const fold = (line) => {
    const parts = [''];
    for (const character of line) {
      if (Buffer.byteLength(parts.at(-1) + character) > 73) {
        parts.push(' ');
      }
      parts[parts.length - 1] += character;
    }
    return parts.join('\r\n');
  };
  const stamp = (date) => new Date(date).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const getDay = (date) => stamp(toDay(date)).slice(0, 8);
  const lines = list.flatMap(({ type, target, label, date, enddate, allday, place, description }, index) => [
    'BEGIN:VEVENT', 'UID:' + [type, target || index, getDay(date)].join('-') + '@syncoop', 'DTSTAMP:' + stamp(new Date()),
    ...(allday ? ['DTSTART;VALUE=DATE:' + getDay(date), 'DTEND;VALUE=DATE:' + getDay(addDays(enddate || date, 1))] : ['DTSTART:' + stamp(date), ...(enddate ? ['DTEND:' + stamp(enddate)] : [])]),
    'SUMMARY:' + escape(label || type), ...(place ? ['LOCATION:' + escape(place)] : []), ...(description ? ['DESCRIPTION:' + escape(description)] : []), 'END:VEVENT'
  ]);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Syncoop//Calendar//EN', 'X-WR-CALNAME:' + escape(condo.name), ...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
