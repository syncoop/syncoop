const monk = require('monk');
const hoas = require('../db/hoas');
const condominiums = require('../db/condominiums');
const estates = require('../db/estates');
const estatesets = require('../db/estatesets');
const users = require('../db/users');

export default class CondominiumService {
  constructor(container) {
    this.container = container;
  }

  checkCondoPermissions(req, res, next, permission) {
    return condominiums.getById(monk.id(req.params.condoid)).then((condo) => {
      if (condo == null) return res.sendStatus(404);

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
                return res.sendStatus(401);
              }
            });
          } else {
            return res.sendStatus(401);
          }
        }
      });
    });
  }

  update(condoid, condo) {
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

  getCurrentUsers(condoid) {
    return this.getAllEstates(condoid).then((estates) => {
      const users = [];
      estates.forEach((estate) => {
        if (estate.owners) {
          estate.owners.forEach((owner) => {
            if (owner.user && !users.includes(owner.user.toString()) && !owner.toDate) {
              users.push(owner.user.toString());
            }
          });
        }
      });

      return users;
    });
  }

  remove(condoid) {
    return condominiums.removeById(monk.id(condoid.toString()));
  }
}
