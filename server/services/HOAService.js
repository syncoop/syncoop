const monk = require('monk');
const config = require('../config.js');
const hoas = require('../db/hoas');
const condominiums = require('../db/condominiums');

export default class HOAService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  checkHOAPermissions(req, res, next, permission) {
    return hoas.getById(monk.id(req.params.hoaid)).then((hoa) => {
      if (hoa == null) {
        this.logger.warn('Cannot found HOA #' + req.params.hoaid);
        return res.sendStatus(404);
      }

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
        this.logger.warn('User #' + req.user._id + ' do not have `' + permission + '` permission access on HOA #' + req.params.hoaid);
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
    this.logger.info('Creating new HOA for user #' + userid, hoa);
    return hoas.create(monk.id(userid.toString()), hoa);
  }

  update(hoaid, hoa) {
    delete hoa._id;
    delete hoa.created;
    delete hoa.owner;

    this.logger.info('Updating HOA #' + hoaid, hoa);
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
    this.logger.info('Removing HOA #' + hoaid);
    return hoas.removeById(monk.id(hoaid.toString()));
  }

  createCondominium(hoaid, create) {
    this.logger.info('Creating new Condominium for HOA #' + hoaid, create);
    return condominiums.create(monk.id(hoaid), create.condo).then(async (condo) => {
      this.logger.info('Condominium #' + condo._id + ' created, initializing default accounting...')
      const accounting = this.container.get('accounting');
      accounting.findAccountingNumber(condo.region, 'financial', '512').then((number) => {
        if (number !== undefined && number !== null) {
          return accounting.createAccountingNumber({
            label: number.label + ' ' + condo.name,
            region: condo.region,
            nclass: 'financial',
            code: '512-01',
            parent: number._id
          }, condo._id);
        } else {
          this.logger.error('Cannout found financial accounting number 512 on region `' + condo.region + '`');
        }
      }).then(() => { return res; });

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
              await estateService.create(condo._id, {
                type: estateService.getDefaultEstateType(estateset.type),
                num: ++countestates,
                area: 0,
                fraction: 0,
                owners: [],
                estateset: estateset._id
              }, condo.region);
            }
          }
        }
      }

      create.exercise.fromdate = new Date(create.exercise.fromdate);
      create.exercise.todate = new Date(create.exercise.fromdate.getTime());
      create.exercise.todate.setFullYear(create.exercise.todate.getFullYear() + 1);
      create.exercise.todate.setDate(create.exercise.todate.getDate() - 1);
      create.exercise.label = create.exercise.fromdate.getFullYear().toString();
      accounting.createExercise(condo._id, create.exercise, condo.region).then((exercise) => {
        this.logger.info('Setting new accounting exercise #' + exercise._id + ' as opened.');
        accounting.updateExerciseState(condo._id, exercise._id, 'opened');
      });

      return condo;
    });
  }

  getAllCondominiums(hoaid) {
    return condominiums.getAllByHOA(monk.id(hoaid.toString()));
  }
}
