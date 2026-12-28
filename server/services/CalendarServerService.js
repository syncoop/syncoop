import { createHash, randomInt } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import config from '../config.js';
import { accesses } from '../db/calendars.js';
import { buildCalendar } from './calendarfile.js';
import { getTexts } from './texts.js';

const ROOT = '/caldav/';
const PRINCIPAL = ROOT + 'user/';
const HOME = ROOT + 'calendars/';
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'; // Without the ones which look the same
const USED = 3600000; // Written once an hour at most
const DAV = 'DAV:';
const CALDAV = 'urn:ietf:params:xml:ns:caldav';
const SERVER = 'http://calendarserver.org/ns/';
const PREFIXES = { [DAV]: 'd', [CALDAV]: 'c', [SERVER]: 's' };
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
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async isActive() {
    return !!config.caldav && !!await this.container.get('module').getFirst('calendarserver');
  }

  /* ---- For the page of the user ---- */

  async getAccess(userid) {
    const { username } = await this.container.get('user').getById(userid);
    const access = await accesses.findOne({ user: userid });
    return { address: config.caldav.address, username, ...(access && { created: access.created, used: access.used }) };
  }

  /** Only shown now: its hash is kept. It replaces the previous one. */
  async createAccess(userid) {
    const { sessionversion = 0 } = await this.container.get('user').getById(userid);
    const password = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
    await accesses.update({ user: userid }, { $set: { hash: hash(password), version: sessionversion, created: new Date() }, $unset: { used: '' } }, { upsert: true });
    return { password };
  }

  async removeAccess(userid) {
    return accesses.remove({ user: userid });
  }

  /** The password is long and random: it is enough to know whose it is. It ends when the user closes their sessions or changes their own password. */
  async authenticate(authorization) {
    const [scheme, value] = (authorization || '').split(' ');
    const text = /^basic$/i.test(scheme) ? Buffer.from(value || '', 'base64').toString() : '';
    const access = text.includes(':') && await accesses.findOne({ hash: hash(text.slice(text.lastIndexOf(':') + 1).trim()) });
    const user = access && await this.container.get('user').getById(access.user);
    if (!user || user.state !== 'active' || (user.sessionversion || 0) !== access.version) {
      return undefined;
    }
    if (!(access.used > Date.now() - USED)) {
      await accesses.update({ _id: access._id }, { $set: { used: new Date() } });
    }
    return user;
  }

  /* ---- Protocol ---- */

  /** One calendar for each entity, with a file for each date. `condoid` is the only one which is needed. */
  async getCalendars(user, condoid = undefined) {
    const texts = getTexts(user);
    return (await this.container.get('life').getOfUser(user, condoid)).map(({ condo, dates }) => {
      const files = dates.map((item) => {
        // The same content each time, for the same version
        const content = buildCalendar('', [item], texts, 0);
        return { path: HOME + condo._id + '/' + item.key + '.ics', item, content, etag: '"' + hash(content).slice(0, 32) + '"' };
      });
      return { path: HOME + condo._id + '/', name: condo.name, dates, files, tag: '"' + hash(condo.name + files.map(({ etag }) => etag).sort().join('')).slice(0, 32) + '"' };
    });
  }

  /** What is known about each kind of address. The other properties are missing. */
  getValues({ kind, calendar, file }) {
    const common = {
      [DAV + ' current-user-principal']: toHref(PRINCIPAL), [DAV + ' principal-URL']: toHref(PRINCIPAL), [DAV + ' owner']: toHref(PRINCIPAL), [DAV + ' principal-collection-set']: toHref(ROOT),
      [DAV + ' current-user-privilege-set']: '<d:privilege><d:read/></d:privilege>'
    };
    return {
      root: { ...common, [DAV + ' resourcetype']: '<d:collection/>', [DAV + ' displayname']: 'Syncoop' },
      principal: { ...common, [DAV + ' resourcetype']: '<d:collection/><d:principal/>', [DAV + ' displayname']: 'Syncoop', [CALDAV + ' calendar-home-set']: toHref(HOME) },
      home: { ...common, [DAV + ' resourcetype']: '<d:collection/>', [DAV + ' displayname']: 'Syncoop' },
      calendar: calendar && {
        ...common, [DAV + ' resourcetype']: '<d:collection/><c:calendar/>', [DAV + ' displayname']: escape(calendar.name), [DAV + ' getcontenttype']: 'text/calendar; charset=utf-8', [DAV + ' getetag']: escape(calendar.tag),
        [SERVER + ' getctag']: escape(calendar.tag), [CALDAV + ' supported-calendar-component-set']: '<c:comp name="VEVENT"/>',
        [DAV + ' supported-report-set']: ['calendar-query', 'calendar-multiget'].map((name) => '<d:supported-report><d:report><c:' + name + '/></d:report></d:supported-report>').join('')
      },
      file: file && {
        ...common, [DAV + ' resourcetype']: '', [DAV + ' getcontenttype']: 'text/calendar; charset=utf-8; component=vevent', [DAV + ' getetag']: escape(file.etag), [DAV + ' getcontentlength']: Buffer.byteLength(file.content),
        [CALDAV + ' calendar-data']: escape(file.content)
      }
    }[kind];
  }

  describe(resource, asked, onlyNames) {
    const values = this.getValues(resource);
    const write = ([space, name], value) => {
      const prefix = PREFIXES[space];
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
      content: '<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="' + DAV + '" xmlns:c="' + CALDAV + '" xmlns:s="' + SERVER + '">' + content + '</d:multistatus>'
    };
  }

  /** What an address is, and what it contains. */
  async find(user, path) {
    const place = path.replace(/\/*$/, '/');
    const toResource = (calendar) => ({ kind: 'calendar', path: calendar.path, calendar });
    if (place === ROOT) {
      return { kind: 'root', path: ROOT, getChildren: async () => [{ kind: 'principal', path: PRINCIPAL }, { kind: 'home', path: HOME }] };
    }
    if (place === PRINCIPAL) {
      return { kind: 'principal', path: PRINCIPAL };
    }
    if (place === HOME) {
      return { kind: 'home', path: HOME, getChildren: async () => (await this.getCalendars(user)).map(toResource) };
    }
    const [, condoid, name] = /^\/caldav\/calendars\/([0-9a-f]{24})(?:\/([0-9a-f]{32})\.ics)?\/$/.exec(place) || [];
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
      return { status: 200, type: 'text/calendar; charset=utf-8', etag: (file || calendar).etag || calendar.tag, content: file ? file.content : buildCalendar(calendar.name, calendar.dates, getTexts(user), 0) };
    }
    let root;
    try {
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
    if (!resource.calendar || !['calendar-query', 'calendar-multiget'].includes(root?.name)) {
      return { status: 403, type: 'application/xml; charset=utf-8', content: '<?xml version="1.0" encoding="utf-8"?><d:error xmlns:d="DAV:"><d:supported-report/></d:error>' };
    }
    const { files } = resource.calendar;
    const write = (list) => list.map((file) => this.describe({ kind: 'file', path: file.path, file }, asked)).join('');
    if (root.name === 'calendar-query') {
      return this.answer(write(this.select(files, root)));
    }
    const known = new Map(files.map((file) => [file.path, file]));
    return this.answer([...new Set(root.children.filter(({ name }) => name === 'href').map(({ text }) => (URL.canParse(text, config.caldav.address) ? new URL(text, config.caldav.address).pathname : text)))]
      .map((href) => (known.has(href) ? write([known.get(href)]) : '<d:response>' + toHref(href) + '<d:status>HTTP/1.1 404 Not Found</d:status></d:response>')).join(''));
  }
}
