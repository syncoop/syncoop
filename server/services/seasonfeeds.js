import ICAL from 'ical.js';
import { parse } from 'csv-parse/sync';
import { createHash } from 'node:crypto';

const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const DAY = 86400000;

function period(start, end) {
  const fromdate = new Date(start + 'T00:00:00Z');
  const departure = new Date(end + 'T00:00:00Z');
  const nights = (departure - fromdate) / DAY;
  if (fromdate.toISOString().slice(0, 10) !== start || departure.toISOString().slice(0, 10) !== end || nights < 1) {
    throw new Error('Invalid rental dates');
  }
  return { fromdate, todate: new Date(departure.getTime() - DAY), nights };
}

// A full snapshot. Never store guest details or use the summary as an identity.
export function readCalendar(body) {
  const input = body.trim();
  if (!/^BEGIN:VCALENDAR\r?\n/i.test(input) || !/\nEND:VCALENDAR$/i.test(input)) {
    throw new Error('Incomplete calendar');
  }
  const calendar = new ICAL.Component(ICAL.parse(input));
  const events = new Map();
  for (const component of calendar.getAllSubcomponents('vevent')) {
    const get = (name) => component.getFirstPropertyValue(name);
    const uid = get('uid');
    if (!uid || ['rrule', 'rdate', 'recurrence-id'].some(name => component.hasProperty(name))) {
      throw new Error('Unsupported calendar event');
    }
    if (uid.endsWith('@syncoop')) continue;
    const key = digest(uid);
    if (get('status') === 'CANCELLED') {
      events.set(key, null);
      continue;
    }
    const start = get('dtstart');
    const end = get('dtend');
    if (!start?.isDate || !end?.isDate) throw new Error('Expected whole nights');
    const dates = period(start.toString(), end.toString());
    const reserved = /^(reserved|réservé|booked|reservation|réservation)$/i.test(String(get('summary')).trim());
    const event = { key, ...dates, reserved };
    if (events.has(key) && JSON.stringify(events.get(key)) !== JSON.stringify(event)) {
      throw new Error('Ambiguous UID');
    }
    events.set(key, event);
    if (events.size > 2000) throw new Error('Too many events');
  }
  return [...events.values()].filter(Boolean);
}

export function readStatement(body) {
  const rows = parse(body, { bom: true, trim: true, skip_empty_lines: true, delimiter: ';', columns: names => {
    if (names.join(';') !== 'id;arrivee;depart;brut;menage;commission;taxe') throw new Error('Invalid rental columns');
    return names;
  } });
  const result = new Map();
  const money = (value) => {
    if (!/^\d{1,9}([,.]\d{1,2})?$/.test(value)) throw new Error('Invalid amount');
    return Number(value.replace(',', '.'));
  };
  if (!rows.length || rows.length > 1000) throw new Error('Invalid statement');
  for (const row of rows) {
    if (!row.id) throw new Error('Missing reference');
    const key = digest(row.id);
    const item = { key, ...period(row.arrivee, row.depart), reserved: true, gross: money(row.brut),
      cleaning: money(row.menage || '0'), commission: money(row.commission || '0'), touristtax: money(row.taxe || '0') };
    if (!item.gross || item.commission > item.gross + item.cleaning + item.touristtax) throw new Error('Invalid rental price');
    if (result.has(key) && JSON.stringify(result.get(key)) !== JSON.stringify(item)) throw new Error('Duplicate reference');
    result.set(key, item);
  }
  return [...result.values()];
}

const overlaps = (a, b) => String(a.property) === String(b.property) && a.fromdate <= b.todate && b.fromdate <= a.todate;
const sameDates = (a, b) => +a.fromdate === +b.fromdate && +a.todate === +b.todate;

export function pendingStays(feeds, seasons) {
  const items = [];
  const linked = new Set(seasons.flatMap(s => [s.booking, s.reference]).filter(Boolean));
  for (const { condo, property, source, events = [], statement = [] } of feeds) {
    const identity = (item) => digest(condo, property, source.toLowerCase(), item.key);
    const remaining = new Set(statement);
    const append = (item, payment) => {
      const booking = identity(item);
      const reference = payment && identity(payment);
      if (linked.has(booking) || linked.has(reference)) return;
      const stay = { ...item, ...payment, property, source, booking, reference };
      const recorded = seasons.filter(s => overlaps(s, stay));
      if (recorded.some(s => sameDates(s, stay) && s.source.toLowerCase() === source.toLowerCase())) return;
      stay.conflict = recorded.length > 0;
      items.push(stay);
    };
    for (const event of events) {
      const matches = statement.filter(row => sameDates(row, event));
      const payment = matches.length === 1 && remaining.has(matches[0]) ? matches[0] : undefined;
      remaining.delete(payment);
      append(event, payment);
    }
    for (const row of remaining) append(row, row);
  }
  items.sort((a, b) => a.fromdate - b.fromdate);
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length && items[j].fromdate <= items[i].todate; j++) {
      if (overlaps(items[i], items[j])) items[i].conflict = items[j].conflict = true;
    }
  }
  return items;
}
