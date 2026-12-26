import { id } from '../db/connection.js';
import * as estates from '../db/estates.js';
import { InvalidRequestError, RuleError } from './errors.js';

export default class EstateService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getById(condoid, estateid, withRefs = false) {
    return estates.getById(id(condoid.toString()), id(estateid.toString())).then(async (estate) => {
      if (estate && withRefs) {
        await this.getEstateExtendedInfo(estate);
      }
      return estate;
    });
  }

  async getEstateExtendedInfo (estate) {
    // TODO: use MongoDb aggregate/lookup instead...
    estate.refs = {};
    const accounting = this.container.get('accounting');
    const condominium = this.container.get('condominium');
    const condo = await condominium.getById(estate.condo);
    if (condo !== undefined && condo !== null) {
      const exercise = await accounting.getCurrentExercise(estate.condo);
      if (exercise !== undefined && exercise !== null) {
        const estatenumber = await accounting.findAccountingNumber(condo.region, 'thirdparty', '450-' + estate.num, estate.condo, estate._id);
        if (estatenumber !== undefined && estatenumber !== null) {
          estate.refs.account = await accounting.getAccountByAccountingNumber(estate.condo, exercise._id, estatenumber._id);
        }
      }
    }
    if (estate.owners && estate.owners.length > 0) {
      for (let i = 0; i < estate.owners.length; ++i) {
        let owner = estate.owners[i];
        owner.refs = {};
        if (owner.user) {
          owner.refs.user = await this.container.get('user').getPerson(owner.user, estate.condo);
          if (i === (estate.owners.length - 1)) {
            estate.refs.owner = owner.refs.user;
          }
        } else {
          owner.refs.guest = await this.container.get('guest').getById(owner.guest);
          if (i === (estate.owners.length - 1)) {
            estate.refs.owner = owner.refs.guest;
          }
        }
      }
    } else {
      estate.refs.owner = undefined;
    }
  }

  /** The forms send the numbers as texts. */
  sanitizeInput(estate) {
    ['num', 'area', 'fraction', 'resident'].forEach((field) => {
      if (typeof estate[field] === 'string' && estate[field].trim() !== '') {
        estate[field] = Number(estate[field]);
      }
    });
  }

  /** Update the area, fraction and residents of several estates, or none if one of them is invalid. */
  async updateShares(condoid, shares) {
    this.logger.info('Updating the estate shares of condominium #' + condoid, shares);
    condoid = id(condoid.toString());
    const known = (await estates.getAllByCondo(condoid)).map(estate => estate._id.toString());
    const updates = (shares || []).map(({ _id, ...share }) => {
      if (!known.includes(String(_id))) {
        throw new Error('Unknown estate #' + _id);
      }
      this.sanitizeInput(share);
      estates.validateShares(share);
      return { estateid: id(_id.toString()), share };
    });
    await Promise.all(updates.map(({ estateid, share }) => estates.updateShares(condoid, estateid, share)));
    return { updated: updates.length };
  }

  async checkEstateset(estate) {
    if (estate.estateset) {
      estate.estateset = id(estate.estateset.toString());
      if (!await this.container.get('estateset').getById(estate.condo, estate.estateset)) {
        throw new InvalidRequestError('Unknown estate set.');
      }
    }
  }

  async create(condoid, estate, region = undefined) {
    this.sanitizeInput(estate);
    estate.condo = id(condoid.toString());
    // They are only added with `changeOwner`, from their email address
    estate.owners = [];
    await this.checkEstateset(estate);
    this.logger.info('Creating new estate for condominium #' + condoid);
    return estates.create(estate).then((res) => {
      const accounting = this.container.get('accounting');
      this.logger.info('Creating default accounting for newly created estate #' + res._id);
      return accounting.findAccountingNumber(region, 'thirdparty', '450').then((number) => {
        if (number !== undefined && number !== null) {
          return accounting.createAccountingNumber({
            label: number.label + ' ' + res.num,
            region: region,
            nclass: 'thirdparty',
            code: number.code + '-' + res.num.toString(),
            parent: number._id
          }, condoid, res._id);
        } else {
          this.logger.error('Cannot found thirdparty accounting number 450 on region `' + region + '`');
        }
      }).then(() => { return res; });
    });
  }

  async update(condoid, estateid, estate) {
    this.sanitizeInput(estate);
    condoid = id(condoid.toString());
    delete estate._id;
    delete estate.owners;
    delete estate.refs;
    estate.condo = condoid;
    await this.checkEstateset(estate);

    this.logger.info('Updating estate #' + estateid);
    return estates.update(condoid, id(estateid), estate);
  }

  async changeOwner(condoid, estateid, owner, date = new Date()) {
    const userService = this.container.get('user');
    const guestService = this.container.get('guest');
    const newowner = {
      fromDate: date
    };
    condoid = id(condoid.toString());
    estateid = id(estateid.toString());

    this.logger.info('Changing owner for estate #' + estateid, owner);
    // The next owner did not agree to anything
    await this.container.get('sepa').revokeAll(condoid, estateid);
    if (owner.type === 'user') {
      return Promise.resolve(userService.getByEmail(owner.user?.email)).then((user) => {
        if (!user) throw new RuleError('user_unknown', 'No user has this email address.');
        newowner.user = user._id;
        return estates.changeOwner(condoid, estateid, newowner);
      });
    } else {
      return guestService.create(owner.guest).then((guest) => {
        newowner.guest = guest._id;
        return estates.changeOwner(condoid, estateid, newowner);
      });
    }
  }

  remove(condoid, estateid) {
    this.logger.info('Removing estate #' + estateid);
    return estates.removeById(id(condoid.toString()), id(estateid.toString()));
  }

  getDefaultEstateType(estatesettype) {
    if (estatesettype === 'parking') {
      return 'parking_space';
    }

    return 'appartment';
  }
}
