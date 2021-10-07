const monk = require('monk');
const hoas = require('../db/hoas');
const condominiums = require('../db/condominiums');
const estates = require('../db/estates');
const estatesets = require('../db/estatesets');
const users = require('../db/users');

export default class CondominiumService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  checkCondoPermissions(req, res, next, permission) {
    const condoid = monk.id(req.params.condoid.toString());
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
    const condoid = monk.id(condo._id.toString());
    userid = monk.id(userid.toString());
    return hoas.getById(monk.id(condo.hoa)).then(async (hoa) => {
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
    return condominiums.getById(monk.id(condoid.toString()));
  }

  getAll(userid) {
    return estates.getCurrentlyOwnedEstates(monk.id(userid.toString())).then(async (ownedestates) => {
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
    return condominiums.update(monk.id(condoid.toString()), condo);
  }

  getAllEstates(condoid) {
    return estates.getAllByCondo(monk.id(condoid.toString())).then(async (estateslist) => {
      for (let i = 0; i < estateslist.length; ++i) {
        await this.container.get('estate').getEstateExtendedInfo(estateslist[i]);
      }
      return estateslist;
    });
  }

  getAllEstatesets(condoid) {
    return estatesets.getAllByCondo(monk.id(condoid.toString()));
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

  getEstatesTotal(estates) {
    let total = {
      fraction: 0,
      estate: estates.length,
      resident: 0
    };
    estates.forEach((estate) => {
      total.fraction += estate.fraction;
      total.resident += estate.resident;
    });
    return total;
  }

  remove(condoid) {
    this.logger.info('Removing condominium #' + condoid);
    return condominiums.removeById(monk.id(condoid.toString()));
  }
}
