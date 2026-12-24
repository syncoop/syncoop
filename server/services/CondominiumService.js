import { id } from '../db/connection.js';
import * as hoas from '../db/hoas.js';
import * as condominiums from '../db/condominiums.js';
import * as estates from '../db/estates.js';
import * as estatesets from '../db/estatesets.js';
import * as users from '../db/users.js';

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
          if (permissions && permissions.includes(permission)) {
            req.condo = condo;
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

      // Allow all co-owners in read-only
      if (!authorized) {
        const estatelist = await estates.getCurrentlyOwnedEstates(userid, condoid);
        if (estatelist.length > 0) {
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
          if (condo !== null) {
            condos.push(condo);
          }
        }
      }
      return condos;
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

  update(condoid, condo) {
    delete condo.hoa;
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
    if (managers.includes(userid.toString()) || await estates.hasOwner(condo._id, 'user', id(userid.toString()))) {
      return this.container.get('user').getById(userid);
    }
    return null;
  }

  async getGuest(condo, guestid) {
    if (await estates.hasOwner(condo._id, 'guest', id(guestid.toString()))) {
      return this.container.get('guest').getById(guestid);
    }
    return null;
  }

  getCurrentOwners(condoid, includeUsers = true, includeGuests = true) {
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

  remove(condoid) {
    this.logger.info('Removing condominium #' + condoid);
    return condominiums.removeById(id(condoid.toString()));
  }
}
