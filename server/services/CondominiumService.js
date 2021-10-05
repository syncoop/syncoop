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
    return condominiums.getById(monk.id(req.params.condoid)).then((condo) => {
      if (condo == null) {
        this.logger.warn('Cannot found condominium #' + req.params.condoid);
        return res.sendStatus(404);
      }

      return hoas.getById(monk.id(condo.hoa)).then((hoa) => {
        let authorized = (hoa.owner.toString() === req.user._id.toString());
        if (!authorized && hoa.users) {
          hoa.users.forEach((u) => {
            if (u.toString() === req.user._id.toString()) {
              authorized = true;
            }
          });
        }

        // Allow all co-owners in read-only
        if (authorized) {
          req.condo = condo;
          next();
        } else {
          if (permission === 'read') {
            return estates.getCurrentlyOwnedEstates(req.user._id, condo._id).then((estates) => {
              if (estates.length > 0) {
                req.hoa = hoa;
                next();
              } else {
                this.logger.warn('User #' + req.user._id + ' do not have `read` permission access on condominium #' + condo._id);
                return res.sendStatus(401);
              }
            });
          } else {
            this.logger.warn('User #' + req.user._id + ' do not have `' + permission + '` permission access on condominium #' + condo._id);
            return res.sendStatus(401);
          }
        }
      });
    });
  }

  getById(condoid) {
    return condominiums.getById(monk.id(condoid.toString()));
  }

  async getCondoExtendedInfo (condo) {
    let accounting = this.container.get('accounting');
    const exercise = await accounting.getCurrentExercise(condo._id);
    condo.refs = {};
    if (exercise !== undefined && exercise !== null) {
      const condonumber = await accounting.findAccountingNumber(condo.region, 'financial', '512-01', condo._id);
      if (condonumber !== undefined && condonumber !== null) {
        condo.refs.account = await accounting.getAccountByAccountingNumber(condo._id, exercise._id, condonumber._id);
      }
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
