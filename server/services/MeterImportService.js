import { METERS, meters, readings } from '../db/management.js';
import { normalize, parseDate, parseNumber } from './bankformats.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { runAlone } from './lock.js';
import { findLower } from './MeterService.js';
import { getPlaces } from './places.js';
import { getToday, toDay } from './scirules.js';
import { readRows } from './spreadsheet.js';

const MAX_ROWS = 5000;
const isSame = (a, b) => String(a) === String(b);
/** Each company writes the numbers its own way: 00-12 AB is 12AB. */
const toKey = (number) => String(number ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^0+(?=.)/, '');

// The first one which fits is used: the previous index is not the index
const COLUMNS = {
  previousdate: /^date .*(ancien|precedent|debut|previous|n 1).*$|^(ancienne|previous) date.*$/,
  previous: /^(ancien|precedent|previous)( .*)?$|^(index|releve|valeur) (ancien|precedent|debut|de debut|n 1).*$/,
  date: /^(date|date .*|jour|reading date|releve le)$/,
  number: /^((n|no|num|numero|matricule|identifiant|ref|reference)( de| du| d)?( (serie|compteur|appareil|module|repartiteur|pdl|prm|pce))+|n|no|num|numero|number|compteur|matricule|appareil|pdl|prm|pce|meter|meter number|serial number|serial)$/,
  value: /^(nouvel|nouveau|dernier|index|releve|valeur|value|reading|current)( .*)?$/,
  lot: /^((n|no|num|numero)( de| du)? lot|lot|appartement|logement|bien|local|unit|property)$/,
  type: /^(type|type .*|nature|energie|fluide|kind)$/,
  place: /^(emplacement|piece|localisation|room|place)$/,
  estimated: /^(estime|estimee|estimation|estimated)$/
};
const TYPES = [
  ['heating_units', /repartiteur|allocator|unite/], ['water_hot', /eau chaude|\becs\b|^ec$|hot/], ['water_cold', /eau|\befs?\b|cold|water/], ['electricity', /elec/], ['gas', /gaz|\bgas\b/], ['heating', /chauffage|calori|thermi|energie|heat|\bcet\b/]
];

/** Readings of a company which reads the meters, from a CSV or an Excel file with one line by meter or by reading. */
export default class MeterImportService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  findColumns(rows) {
    for (const [index, row] of rows.slice(0, 30).entries()) {
      const names = new Map();
      row.forEach((cell, column) => {
        const name = normalize(cell);
        const key = Object.keys(COLUMNS).find((item) => COLUMNS[item].test(name));
        if (key && !names.has(key)) {
          names.set(key, column);
        }
      });
      if (names.has('number') && names.has('value')) {
        return { start: index, names };
      }
    }
    throw new RuleError('meter_columns', 'The columns are not recognized: at least the number of the meter and its index are required.');
  }

  /** What would be saved. `date` and `type` are for the lines without them. A line with an error is left out. */
  async read(condo, buffer, options = {}) {
    const rows = await readRows(buffer);
    const { start, names } = this.findColumns(rows);
    if (rows.length - start > MAX_ROWS) {
      throw new RuleError('import_file', 'The spreadsheet has too many lines.');
    }
    if (options.type && !Object.hasOwn(METERS, options.type)) {
      throw new InvalidRequestError('Unknown type.');
    }
    const [known, saved, places] = await Promise.all([meters.getAll(condo._id), readings.getAll(condo._id, {}, { date: 1 }), getPlaces(this.container, condo)]);
    const today = getToday();
    const created = new Map();
    const lines = [];
    const entries = [];
    for (const [index, row] of rows.slice(start + 1).entries()) {
      const get = (key) => (names.has(key) ? String(row[names.get(key)] ?? '').trim() : '');
      const number = get('number');
      if (!toKey(number) || /^total/i.test(number)) {
        continue;
      }
      const line = { line: start + index + 2, number, value: parseNumber(get('value')) };
      lines.push(line);
      const typename = normalize(get('type'));
      const type = TYPES.find(([, pattern]) => pattern.test(typename))?.[0];
      const day = parseDate(get('date')) || options.date;
      line.date = day && !Number.isNaN(new Date(day).getTime()) ? toDay(day) : undefined;
      const meter = this.findMeter(line, { known, created, places, type, options, lot: get('lot'), place: get('place') });
      if (!meter) {
        continue;
      }
      Object.assign(line, { meter: meter._id, new: !meter._id, type: meter.type, target: meter.target, unit: METERS[meter.type] });
      line.error = (!(line.value >= 0 && line.value <= 1e9) && 'value') || (!line.date && 'date') || (line.date > today && 'future') || undefined;
      if (line.error) {
        continue;
      }
      const entry = { owner: meter, date: line.date, value: line.value, line, ...(/^(oui|yes|x|1|e|true|vrai|estime.*)$/.test(normalize(get('estimated'))) && { estimated: true }) };
      if (entries.some((other) => other.owner === meter && isSame(other.date, entry.date))) {
        line.error = 'twice';
        continue;
      }
      entries.push(entry);
      // The start of the period, when it is not known yet
      const previous = { owner: meter, date: parseDate(get('previousdate')), value: parseNumber(get('previous')) };
      if (previous.date && previous.value >= 0) {
        previous.date = toDay(previous.date);
        const isKnown = saved.some((reading) => isSame(reading.meter, meter._id) && isSame(reading.date, previous.date)) || entries.some((other) => other.owner === meter && isSame(other.date, previous.date));
        if (previous.date < entry.date && !isKnown) {
          entries.push(previous);
        }
      }
    }
    const wrong = new Set();
    for (const meter of new Set(entries.map(({ owner }) => owner))) {
      const own = entries.filter(({ owner }) => owner === meter);
      findLower(saved.filter((reading) => meter._id && isSame(reading.meter, meter._id)), own).forEach((entry) => {
        wrong.add(entry);
        if (entry.line) {
          entry.line.error = 'lower';
        }
      });
    }
    // The start of a line which is left out is left out too
    const kept = entries.filter((entry) => !wrong.has(entry) && (entry.line || entries.some((other) => other.owner === entry.owner && other.line && !wrong.has(other))));
    for (const { line, owner } of kept) {
      if (line && saved.some((reading) => isSame(reading.meter, owner._id) && isSame(reading.date, line.date))) {
        line.replaced = true;
      }
    }
    return { lines, entries: kept, missing: { date: lines.some(({ error }) => error === 'date'), type: lines.some(({ error }) => error === 'type') } };
  }

  /** The meter of a line, or a new one when its type is known and its lot exists. */
  findMeter(line, { known, created, places, type, options, lot, place }) {
    const key = toKey(line.number);
    const same = known.filter((meter) => toKey(meter.number) === key);
    const found = same.length > 1 ? same.filter((meter) => meter.type === type) : same;
    if (found.length === 1) {
      return found[0];
    }
    if (same.length > 0) {
      line.error = 'ambiguous';
      return undefined;
    }
    const kind = type || options.type;
    if (!kind) {
      line.error = 'type';
      return undefined;
    }
    const name = normalize(lot);
    const num = Number(name.replace(/^lot /, ''));
    const target = name && places.find(({ num: other, label }) => (label === undefined ? Number.isInteger(num) && other === num : normalize(label) === name));
    if (name && !target) {
      Object.assign(line, { error: 'lot', lot });
      return undefined;
    }
    const id = kind + key;
    if (!created.has(id)) {
      created.set(id, { type: kind, number: line.number.slice(0, 100), factor: 1, ...(target && { target: target._id }), ...(place && { place: place.slice(0, 500) }) });
    }
    return created.get(id);
  }

  async preview(condo, buffer, options) {
    const { lines, entries, missing } = await this.read(condo, buffer, options);
    return { lines, missing, count: entries.length, meters: new Set(entries.filter(({ owner }) => !owner._id).map(({ owner }) => owner)).size };
  }

  apply(condo, buffer, options) {
    return runAlone('meters' + condo._id, async () => {
      const { lines, entries } = await this.read(condo, buffer, options);
      if (entries.length === 0) {
        throw new RuleError('meter_nothing', 'There is no reading to save.');
      }
      const service = this.container.get('meter');
      const owners = new Map();
      for (const owner of new Set(entries.map((entry) => entry.owner))) {
        owners.set(owner, owner._id || (await meters.create({ ...owner, condo: condo._id }))._id);
      }
      await service.write(condo, entries.map(({ owner, date, value, estimated }) => readings.validate({ condo: condo._id, meter: owners.get(owner), date, value, estimated })));
      return { saved: entries.length, meters: [...owners.keys()].filter(({ _id }) => !_id).length, skipped: lines.filter(({ error }) => error).length };
    });
  }
}
