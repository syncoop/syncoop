import { createHash, randomInt } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import config from '../config.js';
import { accesses } from '../db/calendars.js';
import { buildCalendar } from './calendarfile.js';
import { getTexts } from './texts.js';

import { addressBooks, selectCards } from './addressBooks.js';
import db from '../db/connection.js';

const books = db.get('addressbookaccesses');
books.createIndex({ user: 1, hoa: 1 }, { unique: true });
books.createIndex({ hash: 1 }, { unique: true });
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'; // Without the ones which look the same
const USED = 3600000; // Written once an hour at most
const DAV = 'DAV:';
const SERVER = 'http://calendarserver.org/ns/';
const DEFAULTS = [[DAV, 'resourcetype'], [DAV, 'displayname'], [DAV, 'getetag'], [DAV, 'getcontenttype'], [DAV, 'current-user-principal']];

const hash = (content) => createHash('sha256').update(content).digest('hex');
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const toHref = (path) => '<d:href>' + escape(path) + '</d:href>';
const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, parseTagValue: false, parseAttributeValue: false });

/** Elements of a request, as { space, name, attributes, children, text }: each application chooses its own prefixes. */
function readXml(content) {
  const read = (nodes, known) => nodes.filter((node) => Object.keys(node).some((key) => key !== ':@' && !key.startsWith('?') && key !== '#text')).map((node) => {
    const key = Object.keys(node).find((item) => item !== ':@');
    const attributes = Object.fromEntries(Object.entries(node[':@'] || {}).map(([name, value]) => [name.slice(2), String(value)]));
    const spaces = { ...known, ...Object.fromEntries(Object.entries(attributes).filter(([name]) => /^xmlns(:|$)/.test(name)).map(([name, value]) => [name.slice(6), value])) };
    const [name, prefix = ''] = key.split(':').reverse();
    return { space: spaces[prefix] || '', name, attributes, children: read(node[key], spaces), text: node[key].map((child) => child['#text'] ?? '').join('').trim() };
  });
  return read(parser.parse(content), {})[0];
}

const findAll = (element, name) => (element?.children || []).flatMap((child) => [...(child.name === name ? [child] : []), ...findAll(child, name)]);
const readDate = (text) => {
  const [, year, month, day, hour, minute, second] = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(text || '') || [];
  return year && Date.UTC(year, month - 1, day, hour, minute, second);
};

/**
 * The calendars of a user for the application of their phone or of their computer (RFC 4791), one for each condominium or SCI. They can only be read. The
 * application has a password of its own, which gives nothing else.
 */
export default class CalendarServerService {
  constructor(container, cards = false) {
    this.cards = cards;
    this.kind = cards ? 'addressbookserver' : 'calendarserver';
    this.accesses = cards ? books : accesses;
    this.ROOT = cards ? '/carddav/' : '/caldav/';
    this.PRINCIPAL = this.ROOT + 'user/';
    this.collection = cards ? 'addressbook' : 'calendar';
    this.HOME = this.ROOT + this.collection + 's/';
    this.pattern = new RegExp('^' + this.HOME + '([0-9a-f]{24})(?:/([0-9a-f]{32})[.]' + (cards ? 'vcf' : 'ics') + ')?/$');
    this.CALDAV = 'urn:ietf:params:xml:ns:' + (cards ? 'carddav' : 'caldav');
    this.PREFIXES = { [DAV]: 'd', [this.CALDAV]: 'c', [SERVER]: 's' };
    this.reports = ['-query', '-multiget'].map(suffix => this.collection + suffix);
    this.mime = (cards ? 'text/vcard' : 'text/calendar') + '; charset=utf-8';
    this.container = container;
    this.logger = container.get('logger');
  }

  get address() {
    return config.caldav.address.replace('/caldav/', this.ROOT);
  }

  async isActive() {
    return !!config.caldav && !!await this.container.get('module').getFirst(this.kind);
  }

  /* ---- For the page of the user ---- */

  async getAccess(userid, hoa) {
    const { username } = await this.container.get('user').getById(userid);
    const access = await this.accesses.findOne({ user: userid, ...(this.cards && { hoa }) });
    return { address: this.address, username, ...(access && { created: access.created, used: access.used }) };
  }

  /** Only shown now: its hash is kept. It replaces the previous one. */
  async createAccess(userid, hoa) {
    const { sessionversion = 0 } = await this.container.get('user').getById(userid);
    const password = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
    await this.accesses.update({ user: userid, ...(this.cards && { hoa }) }, { $set: { hash: hash(password), version: sessionversion, created: new Date() }, $unset: { used: '' } }, { upsert: true });
    return { password };
  }

  async removeAccess(userid, hoa) {
    return this.accesses.remove({ user: userid, ...(this.cards && { hoa }) });
  }

  /** The password is long and random: it is enough to know whose it is. It ends when the user closes their sessions or changes their own password. */
  async authenticate(authorization) {
    const [scheme, value] = (authorization || '').split(' ');
    const text = /^basic$/i.test(scheme) ? Buffer.from(value || '', 'base64').toString() : '';
    const access = text.includes(':') && await this.accesses.findOne({ hash: hash(text.slice(text.lastIndexOf(':') + 1).trim()) });
    const user = access && await this.container.get('user').getById(access.user);
    if (!user || user.state !== 'active' || (user.sessionversion || 0) !== access.version) {
      return undefined;
    }
    if (!(access.used > Date.now() - USED)) {
      await this.accesses.update({ _id: access._id }, { $set: { used: new Date() } });
    }
    return this.cards ? { ...user, book: access.hoa } : user;
  }

  /* ---- Protocol ---- */

  /** One calendar for each entity, with a file for each date. `condoid` is the only one which is needed. */
  async getCalendars(user, condoid = undefined) {
    if (this.cards) return addressBooks(this.container, user, condoid, this.HOME, hash);
    const texts = getTexts(user);
    return (await this.container.get('life').getOfUser(user, condoid)).map(({ condo, dates }) => {
      const files = dates.map((item) => {
        // The same content each time, for the same version
        const content = buildCalendar('', [item], texts, 0);
        return { path: this.HOME + condo._id + '/' + item.key + '.ics', item, content, etag: '"' + hash(content).slice(0, 32) + '"' };
      });
      return { path: this.HOME + condo._id + '/', name: condo.name, dates, files, tag: '"' + hash(condo.name + files.map(({ etag }) => etag).sort().join('')).slice(0, 32) + '"' };
    });
  }

  /** What is known about each kind of address. The other properties are missing. */
  getValues({ kind, calendar, file }) {
    const common = {
      [DAV + ' current-user-principal']: toHref(this.PRINCIPAL), [DAV + ' principal-URL']: toHref(this.PRINCIPAL), [DAV + ' owner']: toHref(this.PRINCIPAL), [DAV + ' principal-collection-set']: toHref(this.ROOT),
      [DAV + ' current-user-privilege-set']: '<d:privilege><d:read/></d:privilege>'
    };
    return {
      root: { ...common, [DAV + ' resourcetype']: '<d:collection/>', [DAV + ' displayname']: 'Syncoop' },
      principal: { ...common, [DAV + ' resourcetype']: '<d:collection/><d:principal/>', [DAV + ' displayname']: 'Syncoop', [this.CALDAV + (' ' + this.collection + '-home-set')]: toHref(this.HOME) },
      home: { ...common, [DAV + ' resourcetype']: '<d:collection/>', [DAV + ' displayname']: 'Syncoop' },
      calendar: calendar && {
        ...common, [DAV + ' resourcetype']: '<d:collection/><c:' + this.collection + '/>', [DAV + ' displayname']: escape(calendar.name), [DAV + ' getcontenttype']: this.mime, [DAV + ' getetag']: escape(calendar.tag),
        [SERVER + ' getctag']: escape(calendar.tag), ...(this.cards ? { [this.CALDAV + ' supported-address-data']: '<c:address-data-type content-type="text/vcard" version="3.0"/>' } : { [this.CALDAV + ' supported-calendar-component-set']: '<c:comp name="VEVENT"/>' }),
        [DAV + ' supported-report-set']: this.reports.map((name) => '<d:supported-report><d:report><c:' + name + '/></d:report></d:supported-report>').join('')
      },
      file: file && {
        ...common, [DAV + ' resourcetype']: '', [DAV + ' getcontenttype']: this.cards ? this.mime : 'text/calendar; charset=utf-8; component=vevent', [DAV + ' getetag']: escape(file.etag), [DAV + ' getcontentlength']: Buffer.byteLength(file.content),
        [this.CALDAV + (this.cards ? ' address-data' : ' calendar-data')]: escape(file.content)
      }
    }[kind];
  }

  describe(resource, asked, onlyNames) {
    const values = this.getValues(resource);
    const write = ([space, name], value) => {
      const prefix = this.PREFIXES[space];
      const [tag, end] = prefix ? [prefix + ':' + name, prefix + ':' + name] : ['x:' + name + ' xmlns:x="' + escape(space) + '"', 'x:' + name];
      return value === undefined || value === '' ? '<' + tag + '/>' : '<' + tag + '>' + value + '</' + end + '>';
    };
    const [found, missing] = [asked.filter((key) => key.join(' ') in values), asked.filter((key) => !(key.join(' ') in values))];
    const part = (list, status, getValue = () => undefined) => (list.length === 0 ? '' : '<d:propstat><d:prop>' + list.map((key) => write(key, getValue(key))).join('') + '</d:prop><d:status>HTTP/1.1 ' + status + '</d:status></d:propstat>');
    return '<d:response>' + toHref(resource.path) + (part(found, '200 OK', (key) => (onlyNames ? undefined : values[key.join(' ')])) + part(missing, '404 Not Found') || '<d:status>HTTP/1.1 200 OK</d:status>') + '</d:response>';
  }

  answer(content) {
    return {
      status: 207, type: 'application/xml; charset=utf-8',
      content: '<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="' + DAV + '" xmlns:c="' + this.CALDAV + '" xmlns:s="' + SERVER + '">' + content + '</d:multistatus>'
    };
  }

  /** What an address is, and what it contains. */
  async find(user, path) {
    const place = path.replace(/\/*$/, '/');
    const toResource = (calendar) => ({ kind: 'calendar', path: calendar.path, calendar });
    if (place === this.ROOT) {
      return { kind: 'root', path: this.ROOT, getChildren: async () => [{ kind: 'principal', path: this.PRINCIPAL }, { kind: 'home', path: this.HOME }] };
    }
    if (place === this.PRINCIPAL) {
      return { kind: 'principal', path: this.PRINCIPAL };
    }
    if (place === this.HOME) {
      return { kind: 'home', path: this.HOME, getChildren: async () => (await this.getCalendars(user)).map(toResource) };
    }
    const [, condoid, name] = this.pattern.exec(place) || [];
    const [calendar] = condoid ? await this.getCalendars(user, condoid) : [];
    if (!calendar || !name) {
      return calendar && { ...toResource(calendar), getChildren: async () => calendar.files.map((file) => ({ kind: 'file', path: file.path, file })) };
    }
    const file = calendar.files.find((item) => item.path + '/' === place);
    return file && { kind: 'file', path: file.path, file };
  }

  /** Which dates are asked: the applications often only read some months. */
  select(files, query) {
    const components = findAll(query, 'comp-filter').map(({ attributes }) => attributes.name).filter((name) => name !== 'VCALENDAR');
    if (components.length > 0 && !components.includes('VEVENT')) {
      return [];
    }
    const { attributes: { start, end } = {} } = findAll(query, 'time-range')[0] || {};
    const [from, until] = [readDate(start) ?? -Infinity, readDate(end) ?? Infinity];
    return files.filter(({ item: { date, enddate, allday } }) => {
      const last = new Date(enddate || date).getTime() + (allday ? 86400000 : 0);
      return new Date(date).getTime() < until && (last > from || new Date(date).getTime() >= from);
    });
  }

  /** Answer to a request: { status, type, content, etag }. */
  async handle(user, { method, path, depth, body }) {
    const resource = await this.find(user, path);
    if (!resource) {
      return { status: 404 };
    }
    if (method === 'GET' || method === 'HEAD') {
      const { calendar, file } = resource;
      if (!calendar && !file) {
        return { status: 405 };
      }
      return { status: 200, type: this.mime, etag: (file || calendar).etag || calendar.tag, content: file ? file.content : this.cards ? calendar.files.map(f => f.content).join('') : buildCalendar(calendar.name, calendar.dates, getTexts(user), 0) };
    }
    let root;
    try {
      if (/<!DOCTYPE/i.test(body)) return { status: 400 };
      root = body ? readXml(body) : undefined;
    } catch {
      return { status: 400 };
    }
    const properties = root?.children.find(({ name }) => name === 'prop')?.children.map(({ space, name }) => [space, name]);
    const isNames = !!root?.children.some(({ name }) => name === 'propname');
    const asked = properties || (isNames ? Object.keys(this.getValues(resource)).map((key) => key.split(' ')) : DEFAULTS);
    if (method === 'PROPFIND') {
      const children = depth === '0' ? [] : await resource.getChildren?.() || [];
      return this.answer([resource, ...children].map((item) => this.describe(item, asked, isNames)).join(''));
    }
    if (!resource.calendar || !this.reports.includes(root?.name)) {
      return { status: 403, type: 'application/xml; charset=utf-8', content: '<?xml version="1.0" encoding="utf-8"?><d:error xmlns:d="DAV:"><d:supported-report/></d:error>' };
    }
    const { files } = resource.calendar;
    const write = (list) => list.map((file) => this.describe({ kind: 'file', path: file.path, file }, asked)).join('');
    if (root.name === this.reports[0]) {
      return this.answer(write(this.cards ? selectCards(files, root) : this.select(files, root)));
    }
    const known = new Map(files.map((file) => [file.path, file]));
    return this.answer([...new Set(root.children.filter(({ name }) => name === 'href').map(({ text }) => (URL.canParse(text, this.address) ? new URL(text, this.address).pathname : text)))]
      .map((href) => (known.has(href) ? write([known.get(href)]) : '<d:response>' + toHref(href) + '<d:status>HTTP/1.1 404 Not Found</d:status></d:response>')).join(''));
  }
}
