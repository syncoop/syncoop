import { visible } from './portfolio.js';
import { allocate } from './subscriptions.js';
import db, { id } from '../db/connection.js';
import * as condominiums from '../db/condominiums.js';
import * as hoas from '../db/hoas.js';
import * as estates from '../db/estates.js';
import * as sci from '../db/sci.js';
import { divideAmount, roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getPeople, isCurrentOwner } from './owners.js';
import { change, runAlone } from './lock.js';
import { SCI_NUMBERS } from './scichart.js';
import { addDays, addMonths, getBuildingShares, getHoldings, getLoanSchedule, getShareTotal, getToday, SCI_REGION, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);

/** The company itself: its associates and their shares, its properties and its loans. */
export default class SCIService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** Create the missing default accounts. */
  ensureChart() {
    return runAlone('scichart', async () => {
      const accounting = this.container.get('accounting');
      const known = new Set((await accounting.getAllAccountingNumbers(SCI_REGION, undefined, undefined, null)).map(({ code }) => code));
      for (const number of SCI_NUMBERS.filter(({ code }) => !known.has(code))) {
        await accounting.createAccountingNumber({ ...number, region: SCI_REGION });
      }
    });
  }

  /** The income tax is about a calendar year, unlike the corporate tax. */
  getFirstExercise({ fromdate, todate }, regime) {
    const from = toDay(fromdate);
    const last = regime !== 'is' ? new Date(Date.UTC(from.getUTCFullYear(), 11, 31)) : (todate ? toDay(todate) : addDays(addMonths(from, 12), -1));
    if (!(last > from) || last > addMonths(from, 24)) {
      throw new InvalidRequestError('The dates of the accounting year are not valid.');
    }
    return { fromdate: from, todate: last, label: last.getUTCFullYear().toString() };
  }

  async create(hoaid, { name, company, exercise, associates, rentalLots, managerIndex }, userid) {
    if (!String(name ?? '').trim() || !exercise?.fromdate || Number.isNaN(new Date(exercise.fromdate).getTime())) {
      throw new InvalidRequestError('The name and the first day of the accounting year are required.');
    }
    const values = sci.check({ majorities: { ordinary: 'unanimity', extraordinary: 'unanimity' }, ...company }, sci.company);
    if (values.managerAssociate || (managerIndex != null && (values.regime === 'bic' || !Number.isInteger(managerIndex) || !associates?.[managerIndex]))) {
      throw new InvalidRequestError('Invalid manager selection.');
    }
    if (values.regime === 'bic') {
      delete values.capital; // An owner is not a company
    }
    const first = this.getFirstExercise(exercise, values.regime);
    // Check them all first, so nothing is created in case of failure
    const people = [];
    for (const associate of associates || []) {
      const shares = Number(associate.shares) || 0;
      if (shares < 0 || !Number.isInteger(shares)) {
        throw new InvalidRequestError('The shares must be whole numbers.');
      }
      people.push({ ...await this.preparePerson(associate), shares });
    }
    await this.ensureChart();
    this.logger.info('Creating new SCI for HOA #' + hoaid);
    return allocate(hoaid, 'entities', async () => {
      const property = rentalLots === undefined ? null : await this.rentalProperty(rentalLots, userid, values.regime);
      const condo = await this.write(hoaid, name, values, first, people, managerIndex);
      if (property) await sci.properties.create({ ...property, condo: condo._id });
      return condo;
    });
  }

  async rentalProperty(selection, userid, regime) {
    const { condo, ids } = selection || {};
    if (regime !== 'bic' || !userid || typeof condo !== 'string' || !/^[a-f0-9]{24}$/.test(condo) ||
        !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) {
      throw new InvalidRequestError('Invalid rental lots.');
    }
    const source = await condominiums.getById(id(condo));
    const owned = await estates.getCurrentlyOwnedEstates(id(String(userid)), id(condo));
    const lots = new Map(owned.map(lot => [String(lot._id), lot]));
    if (!source || source.archived || source.type === 'sci' || ids.some(key => !lots.has(key))) {
      throw new RuleError('link_refused', 'The estate is not yours.');
    }
    const lot = lots.get(ids[0]);
    const type = lot.type === 'parking_space' ? 'parking' : lot.type === 'appartment' ? 'dwelling' : 'other';
    return {
      label: 'Lot n° ' + lot.num, type,
      link: { condo: source._id, estate: lot._id, annexes: ids.slice(1).map(key => lots.get(key)._id) },
      ...(type === 'dwelling' && { dwellingtype: 'flat' }),
      ...(lot.area > 0 && source.unit_surface !== 'feet' && { area: lot.area })
    };
  }

  async write(hoaid, name, values, first, people, managerIndex) {
    const condo = await condominiums.create(id(hoaid.toString()), {
      name: name.trim(), type: 'sci', region: SCI_REGION, unit_surface: 'meter', unit_money: 'euro', company: values
    });
    const accounting = this.container.get('accounting');
    const bank = await accounting.findAccountingNumber(SCI_REGION, 'financial', '512');
    await accounting.createAccountingNumber({ label: bank.label + ' ' + condo.name, region: SCI_REGION, nclass: 'financial', code: '512-01', parent: bank._id }, condo._id);
    const { _id } = await accounting.createExercise(condo._id, { ...first }, SCI_REGION);
    await accounting.updateExerciseState(condo._id, _id, 'opened');

    const created = [];
    for (const { shares, ...person } of people) {
      const associate = await this.addAssociate(condo._id, person);
      if (shares > 0) {
        await sci.moves.create({ condo: condo._id, date: first.fromdate, to: associate._id, right: 'full', count: shares });
      }
      created.push({ associate, shares });
    }
    if (managerIndex != null) {
      const { associate } = created[managerIndex];
      condo.company = { ...values, managerAssociate: associate._id, manager: associate.name };
      await condominiums.setCompany(condo._id, condo.name, condo.company);
    }
    // To confirm once the money is received
    const parts = divideAmount(values.capital || 0, created.map(({ shares }) => shares));
    for (const [index, { associate }] of created.entries()) {
      if (parts[index] > 0) {
        await sci.operations.create({
          condo: condo._id, date: first.fromdate, category: 'capital', label: 'Capital - ' + associate.name, amount: parts[index], state: 'draft', associate: associate._id
        });
      }
    }
    return condo;
  }

  async updateCompany(condo, { name, company }) {
    const values = sci.check(company, sci.company);
    if (values.regime !== condo.company.regime) {
      throw new RuleError('sci_regime', 'The tax regime cannot change.');
    }
    if (values.managerAssociate) {
      const associate = await sci.associates.getById(condo._id, values.managerAssociate);
      if (!associate || values.regime === 'bic') throw new InvalidRequestError('Invalid manager selection.');
      values.manager = associate.name;
    }
    if (!String(name ?? '').trim()) {
      throw new InvalidRequestError('The name is required.');
    }
    this.logger.info('Updating SCI #' + condo._id);
    return condominiums.setCompany(condo._id, String(name).trim(), values);
  }

  /* ---- Associates ---- */

  /** With the address of an account the associate can connect, otherwise only their contact is kept. */
  async preparePerson({ firstname, lastname, email, professional }) {
    const mail = String(email ?? '').trim().toLowerCase();
    const status = professional === undefined ? {} : { professional: professional === true };
    const user = await this.container.get('user').getByEmail(mail);
    if (user && user.state === 'active' && isSame(user.contact.email.toLowerCase(), mail)) {
      return { user: user._id, name: user.contact.firstname + ' ' + user.contact.lastname, email: mail, ...status };
    }
    if (!String(firstname ?? '').trim() || !String(lastname ?? '').trim()) {
      throw new RuleError('associate_unknown', 'No active user has this address: the name is required.');
    }
    const contact = { firstname: firstname.trim(), lastname: lastname.trim(), ...(mail && { email: mail }) };
    return { contact, name: contact.firstname + ' ' + contact.lastname, email: mail, ...status };
  }

  async addAssociate(condoid, { contact, ...person }) {
    const guest = contact ? (await this.container.get('guest').create({ contact }))._id : undefined;
    return runAlone(condoid, async () => {
      const num = Math.max(0, ...(await sci.associates.getAll(condoid)).map((associate) => associate.num)) + 1;
      return sci.associates.create({ condo: condoid, num, guest, ...person });
    });
  }

  async createAssociate(condoid, values) {
    this.logger.info('Creating new associate for SCI #' + condoid);
    return this.addAssociate(condoid, await this.preparePerson(values));
  }

  async updateAssociate(condoid, associateid, values, userid) {
    const associate = await sci.associates.getById(condoid, associateid);
    if (!associate) {
      return null;
    }
    const save = async (person, filters) => {
      const result = await sci.associates.update(condoid, associateid, person, filters);
      if (result.matched) await condominiums.updateManagerName(condoid, associateid, person.name);
      return result;
    };
    if (values.self === true) {
      const user = id(String(userid));
      if (associate.user || !associate.guest || await sci.associates.count(condoid, { user })) {
        throw new RuleError('associate_linked', 'This person or account is already linked.');
      }
      const { contact } = await this.container.get('user').getById(user);
      return save({
        num: associate.num, professional: associate.professional, user,
        email: contact.email, name: [contact.firstname, contact.lastname].filter(Boolean).join(' ')
      }, { guest: associate.guest });
    }
    const { contact, ...person } = await this.preparePerson(values);
    let guest = person.user ? undefined : associate.guest;
    if (contact && guest) {
      await this.container.get('guest').update(guest, { contact });
    } else if (contact) {
      guest = (await this.container.get('guest').create({ contact }))._id;
    }
    return save({ num: associate.num, guest, ...person });
  }

  async removeAssociate(condoid, associateid) {
    if (isSame((await condominiums.getById(condoid))?.company?.managerAssociate, associateid)) {
      throw new RuleError('associate_manager', 'Change the manager before removing this associate.');
    }
    if (await sci.moves.count(condoid, { $or: [{ from: associateid }, { to: associateid }] }) > 0 || await sci.operations.count(condoid, { $or: [{ associate: associateid }, { paidby: associateid }] }) > 0) {
      throw new RuleError('associate_used', 'The associate has shares or operations.');
    }
    return sci.associates.remove(condoid, { _id: associateid });
  }

  /** The associates with their shares at the end of the given day. */
  async getAssociates(condoid, date = new Date()) {
    const holdings = getHoldings(await sci.moves.getAll(condoid), date);
    const total = getShareTotal(holdings);
    return (await sci.associates.getAll(condoid, {}, { num: 1 })).map((associate) => {
      const { usufruct, bare } = holdings.get(associate._id.toString()) || { usufruct: 0, bare: 0 };
      return { ...associate, usufruct, bare, total };
    });
  }

  async isAssociate(condoid, userid) {
    return (await this.getAssociates(condoid)).some(({ user, usufruct, bare }) => user && isSame(user, userid) && usufruct + bare > 0);
  }

  /** SCI in which the user has shares today. */
  async getAllByUser(userid) {
    const result = [];
    for (const { condo: condoid } of await sci.associates.collection.find({ user: id(userid.toString()) })) {
      const condo = await this.isAssociate(condoid, userid) && await condominiums.getById(condoid);
      if (condo && !condo.archived && !result.some(({ _id }) => isSame(_id, condo._id))) {
        result.push(condo);
      }
    }
    return result;
  }

  getMoves(condoid) {
    return sci.moves.getAll(condoid, {}, { date: 1, _id: 1 });
  }

  /** The shares depend on all the previous changes: an earlier one can make the next ones impossible. */
  checkMoves(moves) {
    try {
      getHoldings(moves);
    } catch (error) {
      if (error instanceof RangeError) {
        throw new RuleError('shares_missing', 'An associate does not have enough shares.');
      }
      throw error;
    }
  }

  createMove(condoid, { date, from, to, right, count, note }) {
    return runAlone('moves' + condoid, async () => {
      const move = sci.moves.validate({ condo: condoid, date, from, to, right: right || 'full', count, note });
      move.date = toDay(move.date);
      if ((!move.from && !move.to) || isSame(move.from, move.to) || ((!move.from || !move.to) && move.right !== 'full')) {
        throw new InvalidRequestError('The shares are created, given to another associate, or canceled.');
      }
      for (const associateid of [move.from, move.to].filter(Boolean)) {
        if (!await sci.associates.getById(condoid, associateid)) {
          throw new InvalidRequestError('Unknown associate.');
        }
      }
      this.checkMoves([...await sci.moves.getAll(condoid), { ...move, _id: id() }]);
      this.logger.info('Changing the shares of SCI #' + condoid);
      return sci.moves.create(move);
    });
  }

  removeMove(condoid, moveid) {
    return runAlone('moves' + condoid, async () => {
      this.checkMoves((await sci.moves.getAll(condoid)).filter(({ _id }) => !isSame(_id, moveid)));
      this.logger.info('Removing share change #' + moveid);
      return sci.moves.remove(condoid, { _id: moveid });
    });
  }

  /* ---- Properties ---- */

  getProperties(condoid) {
    return sci.properties.getAll(condoid, {}, { label: 1 });
  }

  /** Estates that the user can link: the ones they own, and the ones of the condominiums they manage. */
  async getLinkableEstates(userid) {
    const user = id(userid.toString());
    const owned = await estates.getCurrentlyOwnedEstates(user);
    const managed = [];
    for (const hoa of await hoas.getAllByUser(user)) {
      if (isSame(hoa.owner, user) || (hoa.users || []).some((manager) => isSame(manager, user))) {
        for (const condo of (await visible(hoa, user, await condominiums.getAllByHOA(hoa._id))).filter(({ type }) => type !== 'sci')) {
          managed.push(...await estates.getAllByCondo(condo._id));
        }
      }
    }
    const result = [];
    for (const estate of [...owned, ...managed.filter(({ _id }) => !owned.some((other) => isSame(other._id, _id)))]) {
      const condo = await condominiums.getById(estate.condo);
      if (condo) {
        result.push({ condo: condo._id, estate: estate._id, label: condo.name + ' - ' + estate.num });
      }
    }
    return result;
  }

  async prepareProperty(condoid, values, userid, previous = undefined) {
    const property = sci.properties.validate({ ...values, condo: condoid });
    if (property.building) {
      const building = await sci.buildings.getById(condoid, property.building);
      if (!building) {
        throw new InvalidRequestError('Unknown building.');
      }
      if (previous && !isSame(previous.building, property.building) && property.ownaddress === undefined) property.ownaddress = true;
      if (!property.ownaddress) property.address = building.address || property.address;
    } else {
      delete property.ownaddress;
      delete property.share;
    }
    const link = property.link;
    if (!link) return property;
    const ids = [link.estate, ...(link.annexes || [])];
    if (new Set(ids.map(String)).size !== ids.length) throw new RuleError('link_duplicate', 'Duplicate lot.');
    const before = previous?.link;
    const retained = before && isSame(before.condo, link.condo) ? [before.estate, ...(before.annexes || [])].map(String) : [];
    const added = ids.filter(key => !retained.includes(String(key)));
    if (added.length) {
      const allowed = await this.getLinkableEstates(userid);
      if (added.some(key => !allowed.some(({ estate, condo }) => isSame(estate, key) && isSame(condo, link.condo)))) {
        throw new RuleError('link_refused', 'The estate is not yours.');
      }
    }
    if (!property.saledate && await sci.properties.count(condoid, {
      $or: [{ 'link.estate': { $in: ids } }, { 'link.annexes': { $in: ids } }],
      saledate: { $exists: false }, ...(previous && { _id: { $ne: previous._id } })
    })) {
      throw new RuleError('link_duplicate', 'This lot is already linked to another active property.');
    }
    return property;
  }

  async createProperty(condoid, values, userid) {
    this.logger.info('Creating new property for SCI #' + condoid);
    const property = await sci.properties.create(await this.prepareProperty(condoid, values, userid));
    await this.saveBuildingKey(condoid, property.building);
    return property;
  }

  async updateProperty(condoid, propertyid, values, userid) {
    const previous = await sci.properties.getById(condoid, propertyid);
    if (!previous) {
      return null;
    }
    const property = await this.prepareProperty(condoid, values, userid, previous);
    if (!isSame(previous.building, property.building)) {
      await this.checkLeaving(condoid, previous);
    }
    const result = await sci.properties.update(condoid, propertyid, property);
    for (const building of new Set([previous.building, property.building].filter(Boolean).map(String))) {
      await this.saveBuildingKey(condoid, id(building));
    }
    return result;
  }

  /* ---- Buildings ---- */

  getBuildings(condoid) {
    return sci.buildings.getAll(condoid, {}, { label: 1 });
  }

  /** The share key of a building always has the shares of its properties. */
  async saveBuildingKey(condoid, buildingid) {
    const building = buildingid && await sci.buildings.getById(condoid, buildingid);
    if (building) {
      const key = await this.container.get('sharekey').saveBuilding(condoid, building, getBuildingShares(await sci.properties.getAll(condoid, { building: buildingid })));
      await (key ? sci.buildings.set(condoid, buildingid, { key }) : sci.buildings.unset(condoid, buildingid, 'key'));
    }
  }

  /** What was already shared in the building would change. */
  async checkLeaving(condoid, { building: buildingid }) {
    const building = buildingid && await sci.buildings.getById(condoid, buildingid);
    if (building?.key && await this.container.get('sharekey').isUsed(condoid, building.key)) {
      throw new RuleError('building_shared', 'The building already has shared operations or loans.');
    }
  }

  /** Resolve the complete selection before any write. Only the membership and share may change. */
  async buildingMembers(condoid, selection, building = undefined) {
    if (!Array.isArray(selection) || !selection.length || selection.length > 200) {
      throw new InvalidRequestError('Invalid building selection.');
    }
    const available = await sci.properties.getAll(condoid);
    const current = building ? available.filter(p => isSame(p.building, building._id)) : [];
    const remaining = new Set(current.map(p => String(p._id)));
    const byId = new Map(available.map(p => [String(p._id), p]));
    const members = selection.map(row => {
      const property = byId.get(row?.property);
      if (!property || (property.building && !remaining.delete(row.property)) || (!property.building && property.saledate)) {
        throw new InvalidRequestError('Property unavailable.');
      }
      byId.delete(row.property);
      const share = Number(row.share);
      if (!Number.isFinite(share) || share <= 0 || share > 1e10) throw new InvalidRequestError('Invalid share.');
      return { property, share };
    });
    if (remaining.size || members.length <= current.length) throw new InvalidRequestError('The building selection has changed.');
    return members;
  }

  async linkBuildingMembers(condoid, building, members, applyAddress) {
    for (const { property, share } of members) {
      if (property.building && property.share === share) continue;
      const inherit = applyAddress === true && !!building.address;
      await sci.properties.set(condoid, property._id, {
        building: building._id, share,
        ...(!property.building && { ownaddress: !inherit, ...(inherit && { address: building.address }) })
      });
    }
    await this.saveBuildingKey(condoid, building._id);
  }

  async attachProperties(condoid, buildingid, { existing, applyAddress }) {
    const building = await sci.buildings.getById(condoid, buildingid);
    if (!building) return null;
    const members = await this.buildingMembers(condoid, existing, building);
    if (!building.address) {
      building.address = members.find(member => !member.property.building)?.property.address;
      if (building.address) await sci.buildings.set(condoid, buildingid, { address: building.address });
    }
    await this.linkBuildingMembers(condoid, building, members, applyAddress);
    return { _id: buildingid };
  }

  async createBuilding(condoid, { lots = [], existing = [], applyAddress, ...values }, userid) {
    const building = sci.buildings.validate({ ...values, documents: undefined, key: undefined, condo: condoid });
    if (!Array.isArray(lots) || !Array.isArray(existing) || !(lots.length + existing.length) || lots.length + existing.length > 200) {
      throw new InvalidRequestError('A building needs its properties.');
    }
    const members = existing.length ? await this.buildingMembers(condoid, existing) : [];
    if (!building.address && members[0]?.property.address) building.address = members[0].property.address;
    const { address, purchasedate } = building;
    const properties = lots.map(({ label, type, area, share }) => ({ label, type, area, share, address, purchasedate }));
    for (const property of properties) {
      sci.properties.validate({ ...property, condo: condoid });
      if (members.length && !(property.share > 0)) throw new InvalidRequestError('Missing share.');
    }
    this.logger.info('Creating new building for SCI #' + condoid);
    const created = await sci.buildings.create(building);
    for (const property of properties) {
      await sci.properties.create(await this.prepareProperty(condoid, { ...property, building: created._id }, userid));
    }
    await this.linkBuildingMembers(condoid, created, members, applyAddress);
    return created;
  }

  /** Its address is the one of its properties. They can have been bought on other days. */
  async updateBuilding(condoid, buildingid, values) {
    const previous = await sci.buildings.getById(condoid, buildingid);
    if (!previous) {
      return null;
    }
    const building = sci.buildings.validate({ ...values, documents: previous.documents, key: previous.key, condo: condoid });
    const result = await sci.buildings.update(condoid, buildingid, building);
    const getTime = (date) => date && toDay(date).getTime();
    for (const { _id, purchasedate, ownaddress } of await sci.properties.getAll(condoid, { building: buildingid })) {
      const isShared = !purchasedate || getTime(purchasedate) === getTime(previous.purchasedate);
      const changes = { ...(!ownaddress && building.address && { address: building.address }), ...(isShared && building.purchasedate && { purchasedate: building.purchasedate }) };
      if (Object.keys(changes).length > 0) {
        await sci.properties.set(condoid, _id, changes);
      }
    }
    await this.saveBuildingKey(condoid, buildingid);
    return result;
  }

  async setBuildingDocuments(condoid, buildingid, documents) {
    const building = await sci.buildings.getById(condoid, buildingid);
    if (!building) return null;
    const checked = sci.buildings.validate({ condo: condoid, label: building.label, documents });
    if (!checked.documents) throw new InvalidRequestError('Missing documents.');
    for (const document of checked.documents) await this.container.get('invoice').checkDocument(condoid, document);
    return sci.buildings.set(condoid, buildingid, { documents: checked.documents });
  }

  async removeBuilding(condoid, buildingid) {
    if (await sci.properties.count(condoid, { building: buildingid }) > 0) {
      throw new RuleError('building_used', 'The building still has properties.');
    }
    await this.container.get('picture').forget(condoid, buildingid);
    return sci.buildings.remove(condoid, { _id: buildingid });
  }

  async removeProperty(condoid, propertyid) {
    for (const store of [sci.leases, sci.operations, sci.loans, sci.assets, sci.seasons, sci.seasonfeeds]) {
      if (await store.count(condoid, { property: propertyid }) > 0) {
        throw new RuleError('property_used', 'The property has leases, operations, loans or fixed assets.');
      }
    }
    const property = await sci.properties.getById(condoid, propertyid);
    await this.checkLeaving(condoid, property || {});
    if ((await this.container.get('sharekey').getAll(condoid)).some(({ building, shares }) => !building && shares.some(({ item }) => isSame(item, propertyid)))) {
      throw new RuleError('property_used', 'The property is in a share key.');
    }
    await sci.gains.remove(condoid, { property: propertyid });
    await this.container.get('picture').forget(condoid, propertyid);
    const result = await sci.properties.remove(condoid, { _id: propertyid });
    await this.saveBuildingKey(condoid, property?.building);
    return result;
  }

  /**
   * A fundraising call of a condominium was sent for this estate: prepare the expense of the SCI which owns it. The link is ignored once the
   * managers of the SCI do not have access to the estate anymore.
   */
  async recordCondominiumCall(estate, { entry, label, date, amount }) {
    const condominium = this.container.get('condominium');
    const origin = await condominium.getById(estate.condo);
    const allowed = [...await condominium.getManagers(origin), ...(estate.owners || []).filter((owner) => isCurrentOwner(owner)).flatMap(getPeople).filter(({ user }) => user).map(({ user }) => user.toString())];
    for (const property of await sci.properties.collection.find({
      'link.condo': estate.condo, $or: [{ 'link.estate': estate._id }, { 'link.annexes': estate._id }]
    })) {
      const condo = await condominiums.getById(property.condo);
      if (!(amount > 0) || !condo || condo.archived || !(await condominium.getManagers(condo)).some((manager) => allowed.includes(manager))) {
        continue;
      }
      await this.container.get('scioperation').createDraft({
        condo: condo._id, date, category: 'condo_provisions', label: origin.name + ' - ' + label, amount, property: property._id, source: 'call:' + entry + ':' + property._id
      });
    }
  }

  /* ---- Loans ---- */

  async getLoans(condoid) {
    return (await sci.loans.getAll(condoid)).map((loan) => {
      const schedule = getLoanSchedule(loan);
      const today = getToday();
      return { ...loan, payment: schedule[0].total, remaining: (schedule.findLast(({ date }) => date <= today) || { remaining: loan.amount }).remaining, enddate: schedule.at(-1).date };
    });
  }

  async getSchedule(condoid, loanid) {
    const loan = await sci.loans.getById(condoid, loanid);
    return loan && getLoanSchedule(loan);
  }

  async saveLoan(condoid, values, loanid = undefined) {
    const loan = sci.loans.validate({ ...values, condo: condoid });
    loan.firstdate = toDay(loan.firstdate);
    if (loan.property && !await sci.properties.getById(condoid, loan.property)) {
      throw new InvalidRequestError('Unknown property.');
    }
    if (loan.key) {
      if (!await this.container.get('sharekey').getById(condoid, loan.key)) {
        throw new InvalidRequestError('Unknown share key.');
      }
      delete loan.property;
    }
    this.logger.info('Saving loan of SCI #' + condoid);
    const result = loanid ? await sci.loans.update(condoid, loanid, loan) : await sci.loans.create(loan);
    if (loanid && result.matched) {
      // The payments not confirmed yet follow the new values
      await sci.operations.remove(condoid, { loan: loanid, state: 'draft', source: { $exists: true } });
    }
    const saved = await sci.loans.getById(condoid, loanid || result._id);
    if (saved) {
      await this.prepareLoanPayments(saved);
    }
    return result;
  }

  async removeLoan(condoid, loanid) {
    if (await sci.operations.count(condoid, { loan: loanid, state: 'confirmed' }) > 0) {
      throw new RuleError('loan_used', 'The loan has payments.');
    }
    await sci.operations.remove(condoid, { loan: loanid });
    return sci.loans.remove(condoid, { _id: loanid });
  }

  /** Draft of each payment of the loan which reached its date: they only have to be confirmed. */
  async prepareLoanPayments(loan) {
    const exercises = await this.container.get('accounting').getAllExercises(loan.condo, ['draft', 'opened']);
    const from = Math.min(...exercises.map(({ fromdate }) => fromdate.getTime()));
    const today = getToday();
    for (const { n, date, interest, insurance, total } of getLoanSchedule(loan).filter(({ date }) => date >= from && date <= today)) {
      await this.container.get('scioperation').createDraft({
        condo: loan.condo, date, category: 'loan_payment', label: loan.label + ' ' + n + '/' + loan.months, amount: total, interest, insurance, loan: loan._id, property: loan.property, key: loan.key,
        source: 'loan:' + loan._id + ':' + n
      });
    }
  }

  /* ---- Overview ---- */

  async getOverview(condo) {
    const accounting = this.container.get('accounting');
    const exercise = await accounting.getCurrentExercise(condo._id);
    const number = await accounting.findAccountingNumber(condo.region, 'financial', '512-01', condo._id);
    const account = exercise && number && await accounting.getAccountByAccountingNumber(condo._id, exercise._id, number._id);
    const { late, latecount, leases } = await this.container.get('rental').getLateSummary(condo._id);
    return {
      balance: account?.balance.current ?? 0, late, latecount, leases,
      drafts: await sci.operations.count(condo._id, { state: 'draft', date: { $lte: new Date() } }),
      properties: await sci.properties.count(condo._id, { saledate: { $exists: false } }),
      exercise: exercise && { _id: exercise._id, label: exercise.label, todate: exercise.todate }, kinds: await this.container.get('rentalkind').getKinds(condo)
    };
  }

  /** What is waiting for the managers. */
  async getSuggestions(condo) {
    const suggestions = [];
    const now = new Date();
    const add = (type, count, values = {}) => count > 0 && suggestions.push({ type, count, ...values });
    add('sci_shares', getShareTotal(getHoldings(await sci.moves.getAll(condo._id), now)) > 0 ? 0 : 1);
    add('sci_property', await sci.properties.count(condo._id) > 0 ? 0 : 1);
    add('sci_drafts', await sci.operations.count(condo._id, { state: 'draft', date: { $lte: now } }));
    suggestions.push(...await this.container.get('rental').getSuggestions(condo._id), ...await this.container.get('seasonal').getSuggestions(condo));

    const exercise = await this.container.get('accounting').getCurrentExercise(condo._id);
    if (exercise && toDay(now) > exercise.todate) {
      suggestions.push({ type: 'sci_close', label: exercise.label, date: exercise.todate });
    }
    suggestions.push(...await this.container.get('bank').getSuggestions(condo), ...await this.container.get('einvoice').getSuggestions(condo));
    suggestions.push(...await this.container.get('scireport').getSuggestions(condo));
    // The return about a year is sent during the following spring
    const year = now.getUTCFullYear() - 1;
    const exercises = await this.container.get('accounting').getAllExercises(condo._id);
    if (condo.company.regime === 'ir' && [3, 4].includes(now.getUTCMonth()) && exercises.some(({ todate }) => todate.getUTCFullYear() === year)) {
      suggestions.push({ type: 'sci_return', label: year.toString() });
    }
    if (condo.company.regime === 'ir') {
      const { state } = await this.container.get('furnished').getShare(condo, now.getUTCFullYear());
      if (['close', 'average', 'exceeded'].includes(state)) {
        suggestions.push({ type: 'sci_furnished', label: now.getUTCFullYear().toString() });
      }
    }
    if (condo.company.regime === 'bic') {
      return suggestions;
    }
    for (const closing of await sci.closings.getAll(condo._id, { allocation: { $exists: false }, result: { $ne: 0 } })) {
      suggestions.push({ type: 'sci_allocate', label: exercises.find(({ _id }) => isSame(_id, closing.exercise))?.label });
    }
    return suggestions;
  }

  /** Every day: prepare the rents, the loan payments, and tell the managers about the late rents. */
  async runDaily() {
    for (const condo of (await condominiums.getAllByType('sci')).filter(({ archived }) => !archived)) {
      try {
        await this.container.get('rental').runDaily(condo);
        for (const loan of await sci.loans.getAll(condo._id)) {
          await change(condo._id, () => this.prepareLoanPayments(loan));
        }
      } catch (error) {
        this.logger.error(error);
      }
    }
  }

  /** Rounded to the cent, as the sums of amounts are not exact. */
  sum(amounts) {
    return roundAmount(amounts.reduce((sum, amount) => sum + amount, 0));
  }
}
