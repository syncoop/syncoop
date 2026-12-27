import { randomBytes } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { RuleError } from '../../services/errors.js';
import { createDav } from '../dav.js';

/** Any calendar which understands CalDAV (RFC 4791), such as Nextcloud, iCloud and the one of Infomaniak. */
const { fail, checkAddress, call } = createDav('caldav', 'calendar', 'calendar');
const REDIRECTS = [301, 302, 303, 307, 308];
const isDone = (status) => status >= 200 && status < 300;
const toList = (value) => (value === undefined || value === '' ? [] : [value].flat());
const toText = (value) => String(value?.['#text'] ?? (typeof value === 'object' ? '' : value) ?? '').trim();
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The password is only sent to another server when it belongs to the same one: iCloud keeps each account on its own address. */
function follow(href, from) {
  const [target, source] = [new URL(href, from), new URL(from)];
  const getDomain = ({ hostname }) => hostname.split('.').slice(-2).join('.');
  if (target.host !== source.host && !(target.protocol === 'https:' && getDomain(target) === getDomain(source))) {
    throw new RuleError('calendar_address', 'This server sends to another one.');
  }
  return target.href;
}

/** Properties of an address, and of what it contains with `depth`: { url, status, items }. */
async function find(credentials, url, properties, depth = 0) {
  const body = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>' + properties + '</d:prop></d:propfind>';
  let answer;
  for (let count = 0; count < 4; count++) {
    answer = await call(credentials, 'PROPFIND', url, { body: Buffer.from(body), headers: { Depth: String(depth), 'Content-Type': 'application/xml; charset=utf-8' } });
    if (!REDIRECTS.includes(answer.status) || !answer.headers.location) {
      break;
    }
    url = follow(answer.headers.location, url);
  }
  if (answer.status === 401) {
    throw fail(401);
  }
  if (answer.status !== 207) {
    return { url, status: answer.status, items: [] };
  }
  let root;
  try {
    root = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, parseTagValue: false }).parse(answer.body);
  } catch (error) {
    throw Object.assign(fail(answer.status), { cause: error });
  }
  const items = toList(root?.multistatus?.response).map(({ href, propstat }) => ({
    href: toText(href), ...Object.assign({}, ...toList(propstat).filter(({ status }) => !status || / 2\d\d /.test(toText(status) + ' ')).map(({ prop }) => prop))
  }));
  return { url, status: 207, items };
}

/** Where the calendars of this account are, from the address of the website. */
async function findHome(credentials) {
  const base = credentials.url.replace(/\/+$/, '');
  const { origin } = new URL(base);
  for (const start of [...new Set([base + '/', origin + '/.well-known/caldav', base + '/remote.php/dav/'])]) {
    const { url, items: [first] } = await find(credentials, start, '<d:current-user-principal/>');
    const principal = toText(first?.['current-user-principal']?.href);
    if (principal) {
      const { url: place, items: [person] } = await find(credentials, follow(principal, url), '<c:calendar-home-set/>');
      const home = toText(toList(person?.['calendar-home-set']?.href)[0]);
      if (home) {
        return follow(home, place).replace(/\/*$/, '/');
      }
    }
  }
  throw new RuleError('calendar_address', 'No calendar answers at this address.');
}

/** The calendar with this name, which is created when it is missing. */
async function findCalendar(credentials, home) {
  const { url, items } = await find(credentials, home, '<d:resourcetype/><d:displayname/><c:supported-calendar-component-set/>', 1);
  const known = items.find(({ resourcetype, displayname, 'supported-calendar-component-set': set }) => {
    const components = toList(set?.comp).map((component) => component['@_name']);
    return typeof resourcetype === 'object' && 'calendar' in resourcetype && toText(displayname).toLowerCase() === credentials.calendar.toLowerCase() && (components.length === 0 || components.includes('VEVENT'));
  });
  if (known) {
    return follow(known.href, url).replace(/\/*$/, '/');
  }
  const target = home + 'syncoop-' + randomBytes(4).toString('hex') + '/';
  const body = '<?xml version="1.0" encoding="utf-8"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>' + escape(credentials.calendar) + '</d:displayname></d:prop></d:set></c:mkcalendar>';
  const { status } = await call(credentials, 'MKCALENDAR', target, { body: Buffer.from(body), headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  if (!isDone(status)) {
    throw Object.assign(new RuleError('calendar_create', 'The calendar cannot be created.'), { details: { status } });
  }
  return target;
}

export default {
  id: 'caldav',
  kind: 'calendar',
  name: 'Nextcloud, iCloud, Infomaniak (CalDAV)',
  website: 'https://docs.nextcloud.com/server/stable/user_manual/en/groupware/calendar.html',
  data: ['condominium'],
  // The one of each user
  domains: () => [],
  settings: [{ key: 'local', type: 'checkbox' }],
  fields: [{ key: 'url' }, { key: 'username' }, { key: 'password', secret: true }, { key: 'calendar', optional: true, max: 60 }],
  checkFields(credentials) {
    checkAddress(credentials);
    credentials.calendar ||= 'Syncoop';
  },
  isTest: () => false,
  async check(credentials) {
    credentials.target = await findCalendar(credentials, await findHome(credentials));
  },
  open(credentials) {
    const getUrl = (name) => credentials.target + encodeURIComponent(name);
    return {
      async put(name, content) {
        const { status } = await call(credentials, 'PUT', getUrl(name), { body: Buffer.from(content), headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
        if ([404, 409, 410].includes(status)) {
          throw Object.assign(new RuleError('calendar_missing', 'The calendar was removed.'), { whole: true });
        }
        if (!isDone(status)) {
          throw fail(status);
        }
      },
      async remove(name) {
        const { status } = await call(credentials, 'DELETE', getUrl(name));
        if (!isDone(status) && ![404, 410].includes(status)) {
          throw fail(status);
        }
      }
    };
  }
};
