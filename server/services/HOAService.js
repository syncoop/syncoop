const monk = require('monk');
const config = require('../config.js');
const hoas = require('../db/hoas');
const condominiums = require('../db/condominiums');

export default class HOAService {
  constructor(container) {
    this.container = container;
  }

  checkHOAPermissions(req, res, next, permission) {
    return hoas.getById(monk.id(req.params.hoaid)).then((hoa) => {
      if (hoa == null) return res.sendStatus(404);

      let authorized = (hoa.owner.toString() === req.user._id.toString());
      if (!authorized && hoa.users && permission === 'read') {
        hoa.users.forEach((u) => {
          if (u.toString() === req.user._id.toString()) {
            authorized = true;
          }
        });
      }

      if (authorized) {
        req.hoa = hoa;
        next();
      } else {
        return res.sendStatus(401);
      }
    });
  }

  checkHOAReadPermissions(req, res, next) {
    return this.checkHOAPermissions(req, res, next, 'read');
  }

  checkHOAWritePermissions(req, res, next) {
    return this.checkHOAPermissions(req, res, next, 'write');
  }

  getAllByUser(userid) {
    return hoas.getAllByUser(monk.id(userid.toString()));
  }

  create(userid, hoa) {
    return hoas.create(monk.id(userid.toString()), hoa);
  }

  update(hoaid, hoa) {
    delete hoa._id;
    delete hoa.created;
    delete hoa.owner;

    return hoas.update(monk.id(hoaid.toString()), hoa);
  }

  getById(hoaid) {
    return hoas.getById(monk.id(hoaid.toString()));
  }

  getByIdPublic(hoaid) {
    return hoas.getById(monk.id(hoaid.toString())).then((hoa) => {
      delete hoa.owner;
      delete hoa.users;
      return hoa;
    })
  }

  remove(hoaid) {
    return hoas.removeById(monk.id(hoaid.toString()));
  }

  createCondominium(hoaid, create) {
    return condominiums.create(monk.id(hoaid), create.condo).then(async (condo) => {
      // Following data creation shouldn't fail but could be silently ignored in case of failure
      if (create.estatesets && create.estatesets.length > 0) {
        if (create.nbestates === undefined) {
          create.nbestates = 0;
        }
        const nbestates = create.nbestates;
        const step = Math.floor(nbestates / create.estatesets.length);
        const laststep = nbestates % create.estatesets.length
        let countestates = 0;
        for (let i = 0; i < create.estatesets.length; ++i) {
          const estateset = await this.container.get('estateset').create(condo._id, create.estatesets[i]);
          if (nbestates > 0) {
            let cstep = (i === create.estatesets.length - 1 && laststep > 0) ? laststep : step;
            for (let j = 0; j < cstep; ++j) {
              const estateService = this.container.get('estate');
              estateService.create(condo._id, {
                type: estateService.getDefaultEstateType(estateset.type),
                num: ++countestates,
                area: 0,
                fraction: 0,
                owners: []
              }, estateset._id);
            }
          }
        }
      }

      return condo;
    });
  }

  getAllCondominiums(hoaid) {
    return condominiums.getAllByHOA(monk.id(hoaid.toString()));
  }
}
