import { createHash } from 'node:crypto';
import { addDays, toDay } from './scirules.js';

const escape = (text) => String(text ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const stamp = (date) => new Date(date).toISOString().replace(/[-:]|\.\d{3}/g, '');
const getDay = (date) => stamp(toDay(date)).slice(0, 8);

/** A line has 75 bytes at most. */
function fold(line) {
  const parts = [''];
  for (const character of line) {
    if (Buffer.byteLength(parts.at(-1) + character) > 73) {
      parts.push(' ');
    }
    parts[parts.length - 1] += character;
  }
  return parts.join('\r\n');
}

/** What the date is about, as on the pages. */
export function getTitle({ type, kind, label = '', status }, texts) {
  const key = type === 'stay' && status ? 'stay_' + status : type === 'deadline' ? 'deadline_' + kind : type;
  const text = texts['calendar.' + key];
  return text ? text.replace('{label}', () => label) : label || type;
}

/** The dates with a `key`, which stays the same when they change: another calendar then knows that it is the same one. */
export function identify(condo, list) {
  const counts = new Map();
  return list.map((item) => {
    const base = [condo._id, item.type, item.booking || item.target || [item.kind, item.label, getDay(item.date)]].flat().join('/');
    counts.set(base, (counts.get(base) || 0) + 1);
    return { ...item, key: createHash('sha256').update(base + '/' + counts.get(base)).digest('hex').slice(0, 32) };
  });
}

/** File for the other calendars (RFC 5545), from dates with a `key`. */
export function buildCalendar(name, list, texts, now = new Date()) {
  const lines = list.flatMap((item) => {
    const { key, date, enddate, allday, place, description, entity } = item;
    return [
      'BEGIN:VEVENT', 'UID:' + key + '@syncoop', 'DTSTAMP:' + stamp(now),
      ...(allday ? ['DTSTART;VALUE=DATE:' + getDay(date), 'DTEND;VALUE=DATE:' + getDay(addDays(enddate || date, 1)), 'TRANSP:TRANSPARENT'] : ['DTSTART:' + stamp(date), ...(enddate ? ['DTEND:' + stamp(enddate)] : [])]),
      'SUMMARY:' + escape(getTitle(item, texts) + (entity ? ' (' + entity + ')' : '')), ...(place ? ['LOCATION:' + escape(place)] : []), ...(description ? ['DESCRIPTION:' + escape(description)] : []), 'END:VEVENT'
    ];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Syncoop//Calendar//EN', ...(name ? ['X-WR-CALNAME:' + escape(name)] : []), ...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
