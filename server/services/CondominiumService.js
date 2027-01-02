import { portfolios, allows, specialist, managers, visible } from './portfolio.js';
import { supportRead } from './audit.js';
import db, { id } from '../db/connection.js';
import * as hoas from '../db/hoas.js';
import * as condominiums from '../db/condominiums.js';
import * as estates from '../db/estates.js';
import * as estatesets from '../db/estatesets.js';
import { count as countEntries } from '../db/accountingentries.js';
import { orders } from '../db/connectors.js';
import { mailings } from '../db/mail.js';
import { signatures } from '../db/signatures.js';
import { associates, properties } from '../db/sci.js';
import { RuleError } from './errors.js';
import { getPeople, isCurrentOwner } from './owners.js';

// Who did what stays known, and the consents have to be proved
const KEPT = ['tracks', 'meterlinks', 'auditEvents'];

export default class CondominiumService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  checkCondoPermissions(req, res, next, permission) {
    const condoid = id(req.params.condoid.toString());
    return condominiums.getById(condoid).then(async (condo) => {
      if (condo != null) {
        req.auditScope = { hoa: String(condo.hoa), condo: String(condoid) };
        const adminRead = await supportRead(req, res, req.auditScope.hoa, permission);
        if (adminRead === null) return;
        return this.getCondoPermissionsForUser(condo, req.user._id, adminRead).then(permissions => {
          if (permissions.includes('twofactor') && !req.user.secured) {
            throw new RuleError('twofactor_required', 'The two-step sign-in is required to manage this organisation.');
          }
          if (permissions && permissions.includes(permission)) {
            req.condo = condo;
            req.permissions = permissions;
            next();
          } else {
            this.logger.warn('User #' + req.user._id + ' do not have `' + permission + '` permission access on condominium #' + condoid);
            return res.sendStatus(401);
          }
        });
      } else {
        this.logger.warn('Cannot found condominium #' + condoid);
        return res.sendStatus(404);
      }
    });
  }

  getCondoPermissionsForUser(condo, userid, adminRead = false) {
    const condoid = id(condo._id.toString());
    userid = id(userid.toString());
    return hoas.getById(id(condo.hoa)).then(async (hoa) => {
      let permissions = [];
      if (adminRead) return ['read', 'audit', ...(hoa.twofactor ? ['twofactor'] : [])];
      let authorized = (hoa.owner.toString() === userid.toString());
      const profile = !authorized && await portfolios.findOne({ hoa: hoa._id, user: String(userid) });
      const assigned = !specialist(profile) && allows(profile, condoid);
      if (authorized) {
        permissions.push('read');
        permissions.push('write');
      } else {
        if (assigned && hoa.users) {
          hoa.users.forEach((u) => {
            if (u.toString() === userid.toString()) {
              permissions.push('read');
              permissions.push('write');
              authorized = true;
            }
          });
        }
      }

      // The accountants see everything, unlike the co-owners, but cannot change anything
      if (assigned && !authorized && (hoa.accountants || []).some((u) => u.toString() === userid.toString())) {
        permissions.push('read');
        permissions.push('audit');
        authorized = true;
      }
      const isAccountant = permissions.includes('audit');

      if (authorized && hoa.twofactor) {
        permissions.push('twofactor');
      }

      // An archive can only be read
      if (condo.archived && permissions.includes('write')) {
        permissions = [...permissions.filter((permission) => permission !== 'write'), 'audit'];
      }

      // The managers and the members answer, report a problem or write a message. The co-owners change nothing else
      if (permissions.includes('write')) {
        permissions.push('participate');
      }
      if (!authorized || isAccountant) {
        const isMember = condo.type === 'sci'
          ? await this.container.get('sci').isAssociate(condoid, userid)
          : (await estates.getCurrentlyOwnedEstates(userid, condoid)).length > 0;
        if (isMember && !authorized) {
          permissions.push('read');
        }
        if (isMember && !condo.archived) {
          permissions.push('participate');
        }
      }

      return permissions;
    });
  }

  getById(condoid) {
    return condominiums.getById(id(condoid.toString()));
  }

  /** What the user owns a part of, or manages. */
  async getAll({ _id: userid, secured }) {
    const user = id(userid.toString());
    const [owned, companies, organisations] = await Promise.all([estates.getCurrentlyOwnedEstates(user), this.container.get('sci').getAllByUser(userid), hoas.getAllByUser(user)]);
    const own = await Promise.all([...new Set(owned.map(({ condo }) => condo.toString()))].map((condoid) => this.getById(condoid)));
    const managed = await Promise.all(organisations.map(async hoa => visible(hoa, user, await condominiums.getAllByHOA(hoa._id))));
    const files = managed.flatMap((rows, i) => organisations[i].profile === 'professional'
      ? rows.map(row => row?.company?.regime === 'bic' ? { ...row, managedRental: true } : row) : rows);
    const found = new Map([...own, ...companies, ...files].filter((condo) => condo && !condo.archived).map((condo) => [condo._id.toString(), condo]));
    // The organisation asks for the two-step sign-in: only what is needed to open the page which explains it
    const isLocked = ({ hoa }) => !secured && organisations.some(({ _id, twofactor }) => twofactor && String(_id) === String(hoa));
    return [...found.values()].map((condo) => (isLocked(condo) ? { _id: condo._id, name: condo.name, type: condo.type } : condo)).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Only show rentals the current user can open, including those linked via an annex. */
  async addRentalLinks(condoid, lots, user) {
    if (!lots.length) return;
    const rentals = (await this.getAll(user)).filter(row => row.type === 'sci' && row.company?.regime === 'bic');
    if (!rentals.length) return;
    const links = await properties.collection.find({
      condo: { $in: rentals.map(row => row._id) }, 'link.condo': condoid, saledate: { $exists: false }
    }, { projection: { condo: 1, link: 1 } });
    const byId = new Map(lots.map(lot => [String(lot._id), lot]));
    for (const { condo, link } of links) {
      const { name } = rentals.find(row => String(row._id) === String(condo));
      for (const key of [link.estate, ...(link.annexes || [])]) {
        const lot = byId.get(String(key));
        if (lot) (lot.refs.rentals ||= []).push({ _id: condo, name });
      }
    }
  }

  async getCondoExtendedInfo (condo, userid = undefined, permissions) {
    let accounting = this.container.get('accounting');
    const exercise = await accounting.getCurrentExercise(condo._id);
    condo.refs = {};
    if (exercise !== undefined && exercise !== null) {
      const condonumber = await accounting.findAccountingNumber(condo.region, 'financial', '512-01', condo._id);
      if (condonumber !== undefined && condonumber !== null) {
        condo.refs.account = await accounting.getAccountByAccountingNumber(condo._id, exercise._id, condonumber._id);
      }
    }
    if (userid) {
      condo.refs.permissions = permissions ?? await this.getCondoPermissionsForUser(condo, userid);
      if (condo.type !== 'sci' && condo.refs.permissions.includes('participate') && !condo.refs.permissions.includes('write')) {
        if (condo.invoiceReviews) condo.refs.reviewCouncil = (await this.container.get('expense').council(condo)).some(m => m.user === String(userid));
        condo.refs.manager = (await this.getManagers(condo))[0];
      }
      if (await this.isKnown(condo, 'user', userid)) {
        const users = this.container.get('user');
        condo.refs.sharing = users.isSharing(await users.getById(userid), condo._id);
      }
    }
  }

  async update(condoid, condo) {
    delete condo.hoa;
    if ((await this.getById(condoid))?.type === 'sci') {
      // Its accounts depend on it
      delete condo.region;
    }
    this.logger.info('Updating condominium #' + condoid);
    return condominiums.update(id(condoid.toString()), condo);
  }

  getAllEstates(condoid) {
    return estates.getAllByCondo(id(condoid.toString())).then((list) => this.container.get('estate').addRefs(list));
  }

  getAllEstatesets(condoid) {
    return estatesets.getAllByCondo(id(condoid.toString()));
  }

  /** Identifiers of the users who manage the condominium. */
  async getManagers(condo) {
    const hoa = await hoas.getById(id(condo.hoa.toString()));
    return managers(hoa, condo._id);
  }

  /** Retrieve an owner or a manager of the condominium, nobody else. */
  async getMember(condo, userid) {
    const managers = await this.getManagers(condo);
    if (managers.includes(userid.toString()) || await this.isKnown(condo, 'user', userid)) {
      return this.container.get('user').getPerson(userid, condo._id);
    }
    return null;
  }

  /** Current and past owners, or associates. */
  async isKnown(condo, type, personid) {
    const person = id(personid.toString());
    return condo.type === 'sci' ? await associates.count(condo._id, { [type]: person }) > 0 : estates.hasOwner(condo._id, type, person);
  }

  async getGuest(condo, guestid) {
    if (await this.isKnown(condo, 'guest', guestid)) {
      return this.container.get('guest').getById(guestid);
    }
    return null;
  }

  /** The co-owners do not follow the contact details of the ones who left. */
  async hidePast(condo, person) {
    if (!person) {
      return person;
    }
    const current = [...await this.getManagers(condo), ...(await this.getCurrentOwners(condo._id)).map(({ owner }) => owner)];
    return current.includes(String(person._id)) ? person : this.getName(person);
  }

  getName({ _id, contact }) {
    return { _id, contact: { firstname: contact.firstname, lastname: contact.lastname }, limited: true };
  }

  hidePastOwners(estate) {
    for (const { refs } of (estate?.owners || []).filter((owner) => !isCurrentOwner(owner)).flatMap(getPeople)) {
      for (const key of ['user', 'guest'].filter((type) => refs?.[type])) {
        refs[key] = this.getName(refs[key]);
      }
    }
    return estate;
  }

  async getCurrentOwners(condoid, includeUsers = true, includeGuests = true) {
    if ((await this.getById(condoid))?.type === 'sci') {
      return (await this.container.get('sci').getAssociates(id(condoid.toString())))
        .filter(({ usufruct, bare, user }) => usufruct + bare > 0 && (user ? includeUsers : includeGuests))
        .map(({ user, guest }) => ({ owner: (user || guest).toString() }));
    }
    // Once, even with several lots
    const owners = new Map();
    for (const estate of await estates.getAllByCondo(id(condoid.toString()))) {
      for (const { user, guest } of (estate.owners || []).filter((owner) => isCurrentOwner(owner)).flatMap(getPeople)) {
        const owner = (includeUsers && user) || (includeGuests && guest);
        if (owner && !owners.has(owner.toString())) {
          owners.set(owner.toString(), { estate: estate._id.toString(), owner: owner.toString() });
        }
      }
    }
    return [...owners.values()];
  }

  /** With confirmed entries it is only archived: its books have to be kept for ten years. So are the paid invoices, the letters and the signed documents. */
  async remove(condoid) {
    const condo = id(condoid.toString());
    await this.container.get('meterlink').stopAll(condo);
    if (await db.get('agencyjournal').findOne({ condo }) || await countEntries({ condo, state: 'confirmed' }) > 0 || await orders.count(condo, { state: { $in: ['paid', 'refunded'] } }) > 0 || await mailings.count(condo, {}) > 0 || await signatures.count(condo, { $or: [{ state: { $in: ['signed', 'completing'] }, test: { $ne: true } }, { fund: { $exists: true } }] }) > 0) {
      this.logger.info('Archiving condominium #' + condoid);
      await condominiums.setArchived(condo, new Date());
      return { archived: 1 };
    }
    this.logger.info('Removing condominium #' + condoid);
    await this.container.get('bank').disconnectAll(condo);
    await this.container.get('signature').cancelAll(await condominiums.getById(condo));
    const names = (await db.getNames()).filter((name) => !KEPT.includes(name));
    const removal = await db.transaction(async () => {
      for (const name of names) {
        await db.get(name).remove({ condo });
      }
      return condominiums.removeById(condo);
    });
    await this.container.get('document').removeAllFiles(condo);
    return removal;
  }

  restore(condoid) {
    this.logger.info('Restoring condominium #' + condoid);
    return condominiums.setArchived(id(condoid.toString()));
  }
}
