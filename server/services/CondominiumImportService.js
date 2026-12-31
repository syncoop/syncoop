import { withUnits } from './subscriptions.js';
import { id } from '../db/connection.js';
import * as estates from '../db/estates.js';
import * as guests from '../db/guests.js';
import { count as countEntries } from '../db/accountingentries.js';
import { roundAmount } from './AccountingService.js';
import { normalize, parseAmount } from './bankformats.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change } from './lock.js';
import { readRows } from './spreadsheet.js';

const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const MAX_ROWS = 2000;

const COLUMNS = {
  num: /^(n|no|num|numero|lot|n lot|no lot|num lot|numero( de| du)? lot|unit|number)$/,
  type: /^(type|nature|type de lot|nature du lot)$/,
  area: /^(surface.*|superficie.*|area)$/,
  fraction: /^(tantiemes?.*|milliemes?.*|quote parts?.*|charges generales|shares?)$/,
  resident: /^(occupants?|residents?|nombre d occupants|personnes)$/,
  firstname: /^(prenom.*|first ?name)$/,
  lastname: /^(nom.*|proprietaire|coproprietaire|last ?name|owner)$/,
  email: /^(e ?mail.*|courriel|adresse (e ?mail|electronique))$/,
  phone: /^(telephone.*|tel|mobile|portable|phone)$/,
  street: /^(adresse|rue|street|address)$/,
  postalcode: /^(code postal|cp|postal ?code|zip)$/,
  city: /^(ville|commune|city)$/,
  country: /^(pays|country)$/,
  balance: /^(solde.*|balance.*|amount due)$/
};
const TYPES = [
  ['cellar', /cave|cellar/], ['parking_space', /parking|garage|box|stationnement/], ['attic', /grenier|combles|attic/], ['garden', /jardin|garden/],
  ['appartment', /^$|appartement|appartment|apartment|flat|studio|logement|maison|villa|local|commerce|commercial|bureau|office|shop|boutique/]
];
/** Other balances of the start, by account: true when a positive amount is a debit. */
export const OPENING_CODES = { 512: true, 461: true, 409: true, 486: true, 102: false, 103: false, 105: false, 12: false, 401: false, 408: false, 462: false, 487: false };

/** 06 12 34 56 78 becomes +33612345678. */
const toPhone = (value) => {
  const text = String(value ?? '').replace(/[^\d+]/g, '');
  return /^0[1-9]\d{8}$/.test(text) ? '+33' + text.slice(1) : (/^[1-9]\d{8}$/.test(text) ? '+33' + text : text);
};

/** Lots, owners and balances of a condominium managed elsewhere before, from a spreadsheet with one line by lot. */
export default class CondominiumImportService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** What would be created, with everything to correct before. The keys are the columns which start with "Clé". */
  async read(condo, buffer, { mapping, suggest } = {}) {
    const rows = await readRows(buffer);
    const names = new Map();
    const keys = [];
    let best = -1;
    const detect = (row, index) => {
      names.clear();
      keys.length = 0;
      row.forEach((cell, index) => {
        const name = normalize(cell);
        const column = Object.keys(COLUMNS).find((key) => !names.has(key) && COLUMNS[key].test(name));
        const key = /^(cle|key) (.+)/.exec(name);
        if (key) {
          keys.push({ index, label: String(cell).replace(/^\S+\s+/, '').replace(/^:\s*/, '') });
        } else if (column) {
          names.set(column, index);
        }
      });
      if (row.length >= 2 && best < 0) {
        best = index;
      }
      return names.has('num') && names.has('fraction');
    };
    let start = rows.findIndex(detect);
    if (mapping) {
      start = mapping.start;
      if (!Number.isInteger(start) || !rows[start] || !Array.isArray(mapping.fields) || mapping.fields.length !== rows[start].length) {
        throw new InvalidRequestError('Invalid header.');
      }
      detect(rows[start], start);
      names.clear();
      mapping.fields.forEach((field, index) => {
        if (field === null) return;
        if (typeof field !== 'string' || !Object.hasOwn(COLUMNS, field) || names.has(field) || keys.some(k => k.index === index)) {
          throw new InvalidRequestError('Invalid column.');
        }
        names.set(field, index);
      });
      if (!names.has('num') || !names.has('fraction')) start = -1;
    } else if (start === -1 && suggest && best >= 0) {
      start = best;
      detect(rows[start], start);
    }
    if (start === -1) {
      throw new RuleError('import_columns', 'The columns are not recognized: at least the number of the lot and its shares are required.');
    }
    if (rows.length - start > MAX_ROWS) {
      throw new RuleError('import_file', 'The spreadsheet has too many lines.');
    }
    const columns = {
      start, headers: rows[start], sample: rows[start + 1] || [], keys: keys.map(k => k.index),
      fields: rows[start].map((_, i) => [...names].find(([, index]) => index === i)?.[0] ?? null)
    };
    if (!names.has('num') || !names.has('fraction')) return { columns, incomplete: true };
    const errors = [];
    const lots = [];
    const seen = new Set();
    for (const [index, row] of rows.slice(start + 1).entries()) {
      const line = start + index + 2;
      const get = (key) => String(row[names.get(key)] ?? '').trim();
      const fail = (code, value) => errors.push({ line, code, value });
      const number = (key) => {
        const text = get(key);
        const value = text === '' ? 0 : parseAmount(text.replace(/m2|m²/i, ''));
        if (value === undefined || (key !== 'balance' && value < 0)) {
          fail(key, text);
          return 0;
        }
        return value;
      };
      if (/^\s*total/i.test(get('num')) || (get('num') === '' && /total/i.test(row.join(' ')))) {
        continue;
      }
      const num = Number(get('num').replace(/^lot\s*(n[°o]?)?\s*/i, ''));
      if (get('num') === '' || !Number.isInteger(num) || num < 0) {
        fail('num', get('num'));
        continue;
      }
      if (seen.has(num)) {
        fail('twice', String(num));
        continue;
      }
      seen.add(num);
      const type = TYPES.find(([, pattern]) => pattern.test(normalize(get('type'))))?.[0];
      if (!type) {
        fail('type', get('type'));
      }
      const [email, phone, lastname, firstname] = [get('email').toLowerCase(), toPhone(get('phone')), get('lastname'), get('firstname')];
      let owner;
      if (lastname || firstname || email) {
        // One column for the complete name
        const [first, ...others] = firstname ? [firstname, lastname] : (lastname.includes(' ') ? lastname.split(/\s+/) : ['-', lastname]);
        const address = { street: get('street'), postalcode: get('postalcode'), city: get('city'), country: get('country') || 'FR' };
        const contact = { firstname: first || '-', lastname: others.join(' ') || email, ...(email && { email }), ...(phone && { mobile: phone }), ...(address.street && address.city && address.postalcode && { address }) };
        const { error } = guests.schema.validate({ contact });
        if (error) {
          fail(error.details[0].path.at(-1) === 'mobile' ? 'phone' : (error.details[0].path.at(-1) === 'email' ? 'email' : 'owner'), error.details[0].context?.value ?? '');
        }
        owner = contact;
      } else if (number('balance') !== 0) {
        fail('owner', '');
      }
      lots.push({
        num, type: type || 'appartment', area: number('area'), fraction: number('fraction'), resident: Math.round(number('resident')), balance: number('balance'), owner, keys: keys.map(({ index: column, label }) => {
          const value = String(row[column] ?? '') === '' ? 0 : parseAmount(row[column]);
          if (value === undefined || value < 0) {
            fail('key', label + ': ' + row[column]);
          }
          return value || 0;
        })
      });
    }
    if (lots.length === 0 && !(suggest && errors.length)) {
      throw new RuleError('import_columns', 'There is no lot.');
    }
    const people = this.getPeople(lots);
    for (const person of people.values()) {
      const user = person.email && await this.container.get('user').getByEmail(person.email);
      if (user && user.state === 'active' && user.contact.email.toLowerCase() === person.email) {
        person.user = user._id;
      }
    }
    return {
      columns, lots, keys: keys.map(({ label }) => label), errors, used: await this.isUsed(condo),
      totals: { lots: lots.length, owners: people.size, users: [...people.values()].filter(({ user }) => user).length, fraction: sum(lots.map(({ fraction }) => fraction)), balance: sum(lots.map(({ balance }) => balance)) }, people
    };
  }

  getPersonKey({ firstname, lastname, email }) {
    return email || normalize(firstname + ' ' + lastname);
  }

  /** The same person can have several lots. */
  getPeople(lots) {
    const people = new Map();
    lots.filter(({ owner }) => owner).forEach(({ owner }) => {
      const key = this.getPersonKey(owner);
      people.set(key, { ...owner, ...people.get(key) });
    });
    return people;
  }

  async isUsed(condo) {
    return await countEntries({ condo: condo._id }) > 0;
  }

  async preview(condo, buffer, options) {
    const { people, ...result } = await this.read(condo, buffer, options);
    return result;
  }

  /** Everything is created, or nothing. The balances must be complete: what the condominium has is what it owes. */
  async apply(condo, buffer, { balances = {}, mapping } = {}) {
    const { lots, errors, keys, people, used } = await this.read(condo, buffer, { mapping });
    if (used) {
      throw new RuleError('import_used', 'The condominium already has entries in its books.');
    }
    if (errors.length > 0) {
      throw Object.assign(new RuleError('import_errors', 'The spreadsheet has errors.'), { details: errors });
    }
    const others = Object.entries(balances).map(([code, value]) => ({ code, amount: roundAmount(Number(value) || 0) })).filter(({ amount }) => amount !== 0);
    if (others.some(({ code }) => !(code in OPENING_CODES))) {
      throw new InvalidRequestError('Unknown account.');
    }
    // Positive for a debit
    const difference = sum([...lots.map(({ balance }) => balance), ...others.map(({ code, amount }) => (OPENING_CODES[code] ? amount : -amount))]);
    if (difference !== 0) {
      throw Object.assign(new RuleError('import_balance', 'The balances are not equal: ' + difference), { details: { difference } });
    }
    return change(condo._id, () => withUnits(condo.hoa, async () => {
      if (await this.isUsed(condo)) throw new RuleError('import_used', 'Already imported.');
      const accounting = this.container.get('accounting');
      const estateService = this.container.get('estate');
      const [estateset] = await this.container.get('condominium').getAllEstatesets(condo._id);
      const [exercise] = (await accounting.getAllExercises(condo._id, ['draft', 'opened'])).sort((a, b) => a.fromdate - b.fromdate);
      if (!exercise) {
        throw new RuleError('entry_date', 'There is no open accounting year for this date.');
      }
      const known = new Map((await this.container.get('condominium').getAllEstates(condo._id)).map((estate) => [estate.num, estate]));
      const created = new Map();
      const owners = new Map();
      for (const [key, { user, ...contact }] of people) {
        owners.set(key, user ? { user } : { guest: (await this.container.get('guest').create({ contact }))._id });
      }
      for (const { num, type, area, fraction, resident, owner } of lots) {
        const values = { type, num, area, fraction, resident, ...(estateset && { estateset: estateset._id }) };
        const existing = known.get(num);
        let _id;
        if (existing) {
          await estateService.update(condo._id, existing._id, { ...values, estateset: existing.estateset ?? values.estateset });
          _id = existing._id;
        } else {
          _id = (await estateService.create(condo._id, values, condo.region))._id;
        }
        created.set(num, _id);
        if (owner) {
          await estates.changeOwner(condo._id, _id, { fromDate: exercise.fromdate, ...owners.get(this.getPersonKey(owner)) });
        }
      }
      for (const [index, label] of keys.entries()) {
        await this.container.get('sharekey').create(condo._id, { label, shares: lots.map((lot) => ({ item: created.get(lot.num), value: lot.keys[index] })) });
      }
      const splits = [];
      const add = (accountnumber, amount) => amount !== 0 && splits.push({ accountnumber, ...(amount > 0 ? { debit: amount } : { credit: -amount }) });
      for (const { num, balance } of lots) {
        if (balance !== 0) {
          add((await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condo._id, created.get(num)))._id, balance);
        }
      }
      for (const { code, amount } of others) {
        const number = code === '512' ? await accounting.findAccountingNumberCondoChild(condo.region, 'financial', '512', condo._id) : await accounting.findAccountingNumber(condo.region, code < 400 ? 'advance' : 'thirdparty', code);
        add(number._id, OPENING_CODES[code] ? amount : -amount);
      }
      if (splits.length > 0) {
        await accounting.createEntry(id(condo._id.toString()), exercise._id, { label: 'Reprise des soldes', date: exercise.fromdate, type: 'opening', splits });
      }
      this.logger.info(lots.length + ' lots imported in condominium #' + condo._id);
      return { lots: lots.length, owners: people.size };
    }));
  }
}
