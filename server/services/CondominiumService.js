import { id } from '../db/connection.js';
import * as hoas from '../db/hoas.js';
import * as condominiums from '../db/condominiums.js';
import * as estates from '../db/estates.js';
import * as estatesets from '../db/estatesets.js';
import { count as countEntries } from '../db/accountingentries.js';
import { associates } from '../db/sci.js';
import { RuleError } from './errors.js';

export default class CondominiumService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  checkCondoPermissions(req, res, next, permission) {
    const condoid = id(req.params.condoid.toString());
    return condominiums.getById(condoid).then((condo) => {
      if (condo != null) {
        return this.getCondoPermissionsForUser(condo, req.user._id).then(permissions => {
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

  getCondoPermissionsForUser(condo, userid) {
    const condoid = id(condo._id.toString());
    userid = id(userid.toString());
    return hoas.getById(id(condo.hoa)).then(async (hoa) => {
      let permissions = [];
      let authorized = (hoa.owner.toString() === userid.toString());
      if (authorized) {
        permissions.push('read');
        permissions.push('write');
      } else {
        if (hoa.users) {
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
      if (!authorized && (hoa.accountants || []).some((u) => u.toString() === userid.toString())) {
        permissions.push('read');
        permissions.push('audit');
        authorized = true;
      }

      if (authorized && hoa.twofactor) {
        permissions.push('twofactor');
      }

      // An archive can only be read
      if (condo.archived) {
        permissions = permissions.filter((permission) => permission !== 'write');
      }

      // Allow all co-owners in read-only
      if (!authorized) {
        const isMember = condo.type === 'sci'
          ? await this.container.get('sci').isAssociate(condoid, userid)
          : (await estates.getCurrentlyOwnedEstates(userid, condoid)).length > 0;
        if (isMember) {
          permissions.push('read');
        }
      }

      return permissions;
    });
  }

  getById(condoid) {
    return condominiums.getById(id(condoid.toString()));
  }

  getAll(userid) {
    return estates.getCurrentlyOwnedEstates(id(userid.toString())).then(async (ownedestates) => {
      let condos = [];
      for (let i = 0; i < ownedestates.length; ++i) {
        if (!condos.find(condo => condo._id === ownedestates[i].condo)) {
          const condo = await condominiums.getById(ownedestates[i].condo);
          if (condo !== null && !condo.archived) {
            condos.push(condo);
          }
        }
      }
      return condos.concat(await this.container.get('sci').getAllByUser(userid));
    });
  }

  async getCondoExtendedInfo (condo, userid = undefined) {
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
      condo.refs.permissions = await this.getCondoPermissionsForUser(condo, userid);
    }
  }

  async update(condoid, condo) {
    delete condo.hoa;
    if ((await this.getById(condoid))?.type === 'sci') {
      // Its accounts depend on it
      delete condo.region;
    }
    this.logger.info('Updating condominium #' + condoid, condo);
    return condominiums.update(id(condoid.toString()), condo);
  }

  getAllEstates(condoid) {
    return estates.getAllByCondo(id(condoid.toString())).then(async (estateslist) => {
      for (let i = 0; i < estateslist.length; ++i) {
        await this.container.get('estate').getEstateExtendedInfo(estateslist[i]);
      }
      return estateslist;
    });
  }

  getAllEstatesets(condoid) {
    return estatesets.getAllByCondo(id(condoid.toString()));
  }

  /** Identifiers of the users who manage the condominium. */
  async getManagers(condo) {
    const hoa = await hoas.getById(id(condo.hoa.toString()));
    return [hoa.owner, ...(hoa.users || [])].map(manager => manager.toString());
  }

  /** Retrieve an owner or a manager of the condominium, nobody else. */
  async getMember(condo, userid) {
    const managers = await this.getManagers(condo);
    if (managers.includes(userid.toString()) || await this.isKnown(condo, 'user', userid)) {
      return this.container.get('user').getPerson(userid);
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

  async getCurrentOwners(condoid, includeUsers = true, includeGuests = true) {
    if ((await this.getById(condoid))?.type === 'sci') {
      return (await this.container.get('sci').getAssociates(id(condoid.toString())))
        .filter(({ usufruct, bare, user }) => usufruct + bare > 0 && (user ? includeUsers : includeGuests))
        .map(({ user, guest }) => ({ owner: (user || guest).toString() }));
    }
    return this.getAllEstates(condoid).then((estates) => {
      const owners = [];
      estates.forEach((estate) => {
        if (estate.owners) {
          estate.owners.forEach((owner) => {
            let estateowner = { estate: estate._id.toString() };
            if (includeUsers && owner.user && !owners.includes(owner.user.toString()) && !owner.toDate) {
              estateowner.owner = owner.user.toString();
              owners.push(estateowner);
            }
            if (includeGuests && owner.guest && !owners.includes(owner.guest.toString()) && !owner.toDate) {
              estateowner.owner = owner.guest.toString();
              owners.push(estateowner);
            }
          });
        }
      });

      return owners;
    });
  }

  /** With confirmed entries it is only archived: its books have to be kept for ten years. */
  async remove(condoid) {
    const condo = id(condoid.toString());
    if (await countEntries({ condo, state: 'confirmed' }) > 0) {
      this.logger.info('Archiving condominium #' + condoid);
      await condominiums.setArchived(condo, new Date());
      return { archived: 1 };
    }
    this.logger.info('Removing condominium #' + condoid);
    return condominiums.removeById(condo);
  }

  restore(condoid) {
    this.logger.info('Restoring condominium #' + condoid);
    return condominiums.setArchived(id(condoid.toString()));
  }
}
