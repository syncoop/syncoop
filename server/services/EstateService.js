import { isDeepStrictEqual } from 'node:util';
import { prices } from '../db/sci.js';
import db, { id } from '../db/connection.js';
import * as estates from '../db/estates.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change } from './lock.js';
import { currentOwner, holdingKey, getPeople, isCurrentOwner } from './owners.js';

const getKey = ({ user, guest }) => (user ? 'user:' + user : 'guest:' + guest);

export default class EstateService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getById(condoid, estateid, withRefs = false) {
    return estates.getById(id(condoid.toString()), id(estateid.toString())).then(async (estate) => {
      if (estate && withRefs) {
        await this.addRefs([estate]);
      }
      return estate;
    });
  }

  /** Add the account and the owners of estates of the same condominium, with the same number of queries for one or for all of them. */
  async addRefs(list) {
    if (list.length === 0) {
      return list;
    }
    const accounting = this.container.get('accounting');
    const [{ condo: condoid }] = list;
    const [condo, exercise] = [await this.container.get('condominium').getById(condoid), await accounting.getCurrentExercise(condoid)];
    const accounts = condo && exercise ? await accounting.getEstateAccounts(condo, exercise, list) : new Map();
    const owners = list.flatMap((estate) => (estate.owners || []).flatMap(getPeople));
    const people = new Map([
      ...(await this.container.get('user').getPeople(owners.map(({ user }) => user).filter(Boolean), condoid)),
      ...(await this.container.get('guest').getByIds(owners.map(({ user, guest }) => !user && guest).filter(Boolean)))
    ].map((person) => [String(person._id), person]));
    for (const estate of list) {
      const account = accounts.get(String(estate._id));
      estate.refs = { ...(account && { account }) };
      for (const owner of (estate.owners || []).flatMap(getPeople)) {
        // Not shared: the contact details of the past owners are removed later
        const person = structuredClone(people.get(String(owner.user || owner.guest))) ?? null;
        owner.refs = owner.user ? { user: person } : { guest: person };
      }
      if (estate.owners?.length > 0) {
        const { refs } = estate.owners.at(-1);
        estate.refs.owner = refs.user || refs.guest;
      }
    }
    return list;
  }

  /** The forms send the numbers as texts. */
  sanitizeInput(estate) {
    if ('resident' in estate && (estate.resident == null || String(estate.resident).trim() === '')) estate.resident = 0;
    ['num', 'area', 'fraction', 'resident'].forEach((field) => {
      if (typeof estate[field] === 'string' && estate[field].trim() !== '') {
        estate[field] = Number(estate[field]);
      }
    });
  }

  /** Update the area, fraction and residents of several estates, or none if one of them is invalid. */
  updateShares(condoid, shares, total) {
    return change(condoid, async () => {
      if (total !== undefined) {
        if (total !== null && !(Number.isFinite(total) && total > 0)) throw new InvalidRequestError('Invalid share total.');
        await db.get('condominiums').update({ _id: id(String(condoid)) }, total === null ? { $unset: { shareTotal: '' } } : { $set: { shareTotal: total } });
      }
      return this.writeShares(condoid, shares);
    });
  }

  async writeShares(condoid, shares) {
    this.logger.info('Updating the estate shares of condominium #' + condoid, shares);
    condoid = id(condoid.toString());
    const known = (await estates.getAllByCondo(condoid)).map(estate => estate._id.toString());
    const updates = (shares || []).map(({ _id, ...share }) => {
      if (!known.includes(String(_id))) {
        throw new Error('Unknown estate #' + _id);
      }
      this.sanitizeInput(share);
      estates.validateShares(share);
      return { estateid: id(_id.toString()), share };
    });
    await Promise.all(updates.map(({ estateid, share }) => estates.updateShares(condoid, estateid, share)));
    return { updated: updates.length };
  }

  async checkEstateset(estate) {
    if (estate.estateset === null || estate.estateset === '') {
      delete estate.estateset;
    } else if (estate.estateset) {
      estate.estateset = id(estate.estateset.toString());
      if (!await this.container.get('estateset').getById(estate.condo, estate.estateset)) {
        throw new InvalidRequestError('Unknown estate set.');
      }
    }
  }

  async create(condoid, estate, region = undefined) {
    estate.resident ??= 0;
    this.sanitizeInput(estate);
    estate.condo = id(condoid.toString());
    // They are only added with `changeOwner`, from their email address
    estate.owners = [];
    await this.checkEstateset(estate);
    this.logger.info('Creating new estate for condominium #' + condoid);
    return estates.create(estate).then((res) => {
      const accounting = this.container.get('accounting');
      this.logger.info('Creating default accounting for newly created estate #' + res._id);
      return accounting.findAccountingNumber(region, 'thirdparty', '450').then((number) => {
        if (number !== undefined && number !== null) {
          return accounting.createAccountingNumber({
            label: number.label + ' ' + res.num,
            region: region,
            nclass: 'thirdparty',
            code: number.code + '-' + res.num.toString(),
            parent: number._id
          }, condoid, res._id);
        } else {
          this.logger.error('Cannot found thirdparty accounting number 450 on region `' + region + '`');
        }
      }).then(() => { return res; });
    });
  }

  async update(condoid, estateid, estate) {
    this.sanitizeInput(estate);
    condoid = id(condoid.toString());
    const clearSet = estate.estateset === null || estate.estateset === '';
    delete estate._id;
    delete estate.owners;
    delete estate.refs;
    delete estate.group;
    estate.condo = condoid;
    await this.checkEstateset(estate);

    this.logger.info('Updating estate #' + estateid);
    return estates.update(condoid, id(estateid), estate, clearSet);
  }

  async resolveBuyer(owner) {
    if (owner.type === 'user') {
      const user = await this.container.get('user').getByEmail(owner.user?.email);
      if (!user) throw new RuleError('user_unknown', 'No user has this email address.');
      return { user: user._id };
    }
    return { guest: (await this.container.get('guest').create(owner.guest))._id };
  }

  /**
   * All the owners of a lot in joint ownership, the common representative first: this one is called to the assemblies and votes (law of July
   * 10th, 1965, article 23). Those who are already known come with their `key`.
   */
  async saveJoint(condoid, estateid, { people, mandated }) {
    if (!Array.isArray(people) || people.length === 0 || people.length > 50) {
      throw new InvalidRequestError('The owners are required.');
    }
    [condoid, estateid] = [id(condoid.toString()), id(estateid.toString())];
    return change(condoid, async () => {
      const estate = await estates.getById(condoid, estateid);
      const owner = (estate?.owners || []).findLast((item) => isCurrentOwner(item));
      if (!owner) {
        throw new RuleError('joint_owner', 'The estate has no owner yet.');
      }
      const known = new Map(getPeople(owner).map((person) => [getKey(person), person]));
      const prepared = [];
      for (const person of people) {
        const same = known.get(person?.key);
        if (same?.guest) {
          await this.renameGuest(same.guest, person);
        }
        prepared.push(same || await this.container.get('sci').preparePerson(person || {}));
      }
      const list = [];
      for (const { user, guest, contact } of prepared) {
        list.push(user ? { user } : { guest: guest || (await this.container.get('guest').create({ contact }))._id });
      }
      if (new Set(list.map(getKey)).size < list.length) {
        throw new RuleError('joint_twice', 'The same person is there twice.');
      }
      this.logger.info('Changing the joint owners of estate #' + estateid);
      const [first, ...joint] = list;
      const { user, guest, joint: before, mandated: previous, ...period } = owner;
      const changed = { ...period, ...first, ...(joint.length > 0 && { joint, mandated: mandated === true }) };
      if (estate.group && holdingKey(estate) !== holdingKey({ owners: [changed] })) await this.partition(condoid, [estate]);
      return estates.setOwners(condoid, estateid, estate.owners.map((item) => (item === owner ? changed : item)));
    });
  }

  /** An account keeps its own name, unlike a contact. */
  async renameGuest(guestid, { firstname, lastname, email }) {
    const guests = this.container.get('guest');
    const { email: before, ...contact } = (await guests.getById(guestid)).contact;
    const values = { ...contact, firstname: String(firstname ?? '').trim() || contact.firstname, lastname: String(lastname ?? '').trim() || contact.lastname, ...(String(email ?? '').trim() && { email: email.trim() }) };
    if (JSON.stringify({ ...contact, email: before }) !== JSON.stringify({ ...values, email: values.email })) {
      await guests.update(guestid, { contact: values });
    }
  }

  // A group is independent of the accounts and never grants access to another estate.
  setGroup(condoid, ids, unlink, confirmGuests) {
    return change(condoid, async () => {
      const condo = id(String(condoid));
      const rows = await this.selection(condo, ids);
      if (unlink === true) {
        await this.partition(condo, rows, true);
      } else {
        if (rows.length < 2) throw new RuleError('group_owner', 'Select lots with identical owners.');
        rows.sort((a, b) => a.num - b.num);
        const now = new Date();
        const key = holdingKey(rows[0], now);
        if (rows.some(row => holdingKey(row, now) !== key)) {
          await this.matchJointGuests(condo, rows, now, confirmGuests);
        }
        await this.partition(condo, rows);
        await this.assignGroup(condo, rows);
      }
      return { updated: rows.length };
    });
  }

  /** Separate sales can create one guest record per lot for the same joint owner. */
  async matchJointGuests(condo, rows, now, confirmation) {
    const mismatch = new RuleError('group_owner', 'Select lots with identical owners.');
    const owners = rows.map(row => currentOwner(row, now));
    if (owners.some(owner => !owner?.user || !owner.joint?.length)) throw mismatch;
    const accounts = owner => getPeople(owner).filter(person => person.user).map(getKey).sort();
    const expected = accounts(owners[0]);
    if (owners.some(owner => !isDeepStrictEqual(accounts(owner), expected))) throw mismatch;

    const guests = owners.map(owner => owner.joint.filter(person => person.guest));
    if (!guests[0].length || guests.some(list => list.length !== guests[0].length)) throw mismatch;
    const records = await this.container.get('guest').getByIds(guests.flat().map(person => person.guest));
    const contacts = new Map(records.map(record => [String(record._id), record.contact]));
    const changes = [];
    for (const [index, list] of guests.entries()) {
      for (const person of list) {
        const contact = contacts.get(String(person.guest));
        if (!contact) throw mismatch;
        const matches = guests[0].filter(other => isDeepStrictEqual(contact, contacts.get(String(other.guest))));
        if (matches.length !== 1) throw mismatch;
        const target = matches[0].guest;
        if (String(target) !== String(person.guest)) {
          changes.push({ lot: rows[index].num, name: contact.firstname + ' ' + contact.lastname, from: String(person.guest), to: String(target) });
          person.guest = target;
        }
      }
    }
    if (rows.some(row => holdingKey(row, now) !== holdingKey(rows[0], now))) throw mismatch;
    if (!isDeepStrictEqual(confirmation, changes)) {
      throw Object.assign(new RuleError('group_confirm_guests', 'Confirm the joint owners.'), { details: changes });
    }
    for (const row of rows.slice(1)) await estates.setOwners(condo, row._id, row.owners);
  }

  async sameHolding(condo, ids, primary) {
    const rows = await this.selection(condo, ids);
    const owner = holdingKey(rows[0]);
    if ((primary && !ids.includes(String(primary))) || rows.some(row => holdingKey(row) !== owner)) {
      throw new RuleError('group_owner', 'Select lots with identical owners.');
    }
    return rows.sort((a, b) => a.num - b.num);
  }

  async selection(condo, ids) {
    if (!Array.isArray(ids) || !ids.length || ids.some(value => typeof value !== 'string' || !/^[a-f0-9]{24}$/.test(value)) || new Set(ids).size !== ids.length) {
      throw new InvalidRequestError('Invalid estate selection.');
    }
    const rows = await db.get('estates').find({ condo, _id: { $in: ids.map(value => id(value)) } });
    if (rows.length !== ids.length) throw new InvalidRequestError('Unknown estate.');
    return rows;
  }

  async assignGroup(condo, rows, group = id()) {
    await db.get('estates').updateAll({ condo, _id: { $in: rows.map(row => row._id) } },
      group ? { $set: { group } } : { $unset: { group: '' } });
  }

  async partition(condo, rows, unlink = false) {
    const selected = new Set(rows.map(row => String(row._id)));
    for (const key of new Set(rows.filter(row => row.group).map(row => String(row.group)))) {
      const members = await db.get('estates').find({ condo, group: id(key) });
      const remaining = members.filter(row => !selected.has(String(row._id)));
      const leaving = members.filter(row => selected.has(String(row._id)));
      if (remaining.length === 1) await this.assignGroup(condo, remaining, null);
      if (unlink || remaining.length) await this.assignGroup(condo, leaving, unlink || leaving.length === 1 ? null : id());
    }
  }

  remove(condoid, estateid) {
    return change(condoid, async () => {
      const row = await estates.getById(id(String(condoid)), id(String(estateid)));
      if (row?.group) await this.partition(row.condo, [row]);
      return this.removeEstate(condoid, estateid);
    });
  }

  async removeEstate(condoid, estateid) {
    await prices.remove(id(String(condoid)), { estate: id(String(estateid)) });
    this.logger.info('Removing estate #' + estateid);
    return estates.removeById(id(condoid.toString()), id(estateid.toString()));
  }

  getDefaultEstateType(estatesettype) {
    if (estatesettype === 'parking') {
      return 'parking_space';
    }

    return 'appartment';
  }
}
