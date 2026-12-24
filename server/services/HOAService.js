import { id } from '../db/connection.js';
import * as hoas from '../db/hoas.js';
import * as condominiums from '../db/condominiums.js';
import { InvalidRequestError, RuleError } from './errors.js';

export default class HOAService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  checkHOAPermissions(req, res, next, permission) {
    return hoas.getById(id(req.params.hoaid)).then((hoa) => {
      if (hoa == null) {
        this.logger.warn('Cannot found HOA #' + req.params.hoaid);
        return res.sendStatus(404);
      }

      let authorized = (hoa.owner.toString() === req.user._id.toString());
      if (!authorized && permission === 'read') {
        [...(hoa.users || []), ...(hoa.accountants || [])].forEach((u) => {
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
    return hoas.getAllByUser(id(userid.toString()));
  }

  create(userid, hoa) {
    // The managers are added afterwards, from their email address
    delete hoa.users;
    delete hoa.accountants;

    this.logger.info('Creating new HOA for user #' + userid, hoa);
    return hoas.create(id(userid.toString()), hoa);
  }

  update(hoaid, hoa) {
    delete hoa._id;
    delete hoa.created;
    delete hoa.owner;
    delete hoa.users;
    delete hoa.accountants;

    this.logger.info('Updating HOA #' + hoaid, hoa);
    return hoas.update(id(hoaid.toString()), hoa);
  }

  getById(hoaid) {
    return hoas.getById(id(hoaid.toString()));
  }

  /** The owner of the association first, then the other managers, and the accountants. */
  async getManagers(hoaid) {
    const hoa = await this.getById(hoaid);
    const managers = await Promise.all([hoa.owner, ...(hoa.users || []), ...(hoa.accountants || [])].map((userid) => this.container.get('user').getById(userid)));
    return managers.filter((manager) => manager != null).map(({ _id, contact }) => ({
      _id,
      contact: { firstname: contact.firstname, lastname: contact.lastname, email: contact.email },
      owner: _id.toString() === hoa.owner.toString(),
      ...((hoa.accountants || []).some((userid) => userid.toString() === _id.toString()) && { accountant: true })
    }));
  }

  /** Only the users who confirmed their email address can manage an association. */
  async addManager(hoa, email, role = 'manager') {
    if (typeof email !== 'string' || !email.includes('@')) {
      throw new InvalidRequestError('An email address is required.');
    }
    if (!['manager', 'accountant'].includes(role)) {
      throw new InvalidRequestError('Unknown role.');
    }
    const user = await this.container.get('user').getByUsernameOrEmail(email.trim().toLowerCase());
    if (!user || user.state !== 'active') {
      throw new RuleError('manager_unknown', 'No active user has this email address.');
    }
    if ([hoa.owner, ...(hoa.users || []), ...(hoa.accountants || [])].some((userid) => userid.toString() === user._id.toString())) {
      throw new RuleError('manager_exists', 'This user is already a manager.');
    }
    this.logger.info('Adding ' + role + ' #' + user._id + ' to HOA #' + hoa._id);
    await hoas.addUser(hoa._id, user._id, role === 'accountant' ? 'accountants' : 'users');
    return this.getManagers(hoa._id);
  }

  async removeManager(hoa, userid) {
    const manager = [...(hoa.users || []), ...(hoa.accountants || [])].find((user) => user.toString() === userid);
    if (!manager) {
      return null;
    }
    this.logger.info('Removing manager #' + userid + ' from HOA #' + hoa._id);
    await hoas.removeUser(hoa._id, manager);
    return this.getManagers(hoa._id);
  }

  getByIdPublic(hoaid) {
    return hoas.getById(id(hoaid.toString())).then((hoa) => {
      delete hoa.owner;
      delete hoa.users;
      delete hoa.accountants;
      return hoa;
    })
  }

  /** The accounting and the documents of its condominiums depend on the association. */
  async remove(hoaid) {
    if ((await this.getAllCondominiums(hoaid)).length > 0) {
      throw new RuleError('hoa_not_empty', 'The association still has condominiums.');
    }
    this.logger.info('Removing HOA #' + hoaid);
    return hoas.removeById(id(hoaid.toString()));
  }

  createCondominium(hoaid, create) {
    this.logger.info('Creating new Condominium for HOA #' + hoaid, create);
    return condominiums.create(id(hoaid), create.condo).then(async (condo) => {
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
      });

      // Following data creation shouldn't fail but could be silently ignored in case of failure
      if (create.estatesets && create.estatesets.length > 0) {
        if (create.nbestates === undefined) {
          create.nbestates = 0;
        }
        const nbestates = create.nbestates;
        const step = Math.floor(nbestates / create.estatesets.length);
        const remainder = nbestates % create.estatesets.length;
        let countestates = 0;
        for (let i = 0; i < create.estatesets.length; ++i) {
          const estateset = await this.container.get('estateset').create(condo._id, create.estatesets[i]);
          if (nbestates > 0) {
            // The first estate sets take the remaining estates
            const cstep = step + (i < remainder ? 1 : 0);
            for (let j = 0; j < cstep; ++j) {
              const estateService = this.container.get('estate');
              await estateService.create(condo._id, {
                type: estateService.getDefaultEstateType(estateset.type),
                num: ++countestates,
                area: 0,
                fraction: 0,
                resident: 0,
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

  /** What needs attention in each condominium and SCI of the association. */
  async getOverview(hoaid) {
    const accounting = this.container.get('accounting');
    const result = [];
    for (const condo of await this.getAllCondominiums(hoaid)) {
      const { _id, name, type = 'condominium' } = condo;
      const tasks = (await this.container.get('task').getSuggestions(condo, hoaid, true)).map(({ type, count, label, date, target }) => ({ type, count, label, date, target }));
      if (type === 'sci') {
        result.push({ _id, name, type, regime: condo.company.regime, ...await this.container.get('sci').getOverview(condo), tasks });
      } else {
        const exercise = await accounting.getCurrentExercise(_id);
        const number = exercise && await accounting.findAccountingNumber(condo.region, 'financial', '512-01', _id);
        const account = number && await accounting.getAccountByAccountingNumber(_id, exercise._id, number._id);
        result.push({ _id, name, type, balance: account?.balance.current ?? 0, exercise: exercise && { label: exercise.label, todate: exercise.todate }, tasks });
      }
    }
    return result;
  }

  getAllCondominiums(hoaid) {
    return condominiums.getAllByHOA(id(hoaid.toString()));
  }
}
