import { id } from '../db/connection.js';
import * as estates from '../db/estates.js';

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
          owner.refs.user = await this.container.get('user').getById(owner.user);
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

  create(condoid, estate, region = undefined) {
    this.sanitizeInput(estate);
    estate.condo = id(condoid.toString());
    if (estate.estateset) {
      estate.estateset = id(estate.estateset.toString());
    }
    this.logger.info('Creating new estate for condominium #' + condoid, estate);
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

  update(condoid, estateid, estate) {
    this.sanitizeInput(estate);
    condoid = id(condoid.toString());
    delete estate._id;
    delete estate.owners;
    delete estate.refs;
    estate.condo = condoid;
    if (estate.estateset) {
      estate.estateset = id(estate.estateset.toString());
    }

    this.logger.info('Updating estate #' + estateid, estate);
    return estates.update(condoid, id(estateid), estate);
  }

  async changeOwner(condoid, estateid, owner) {
    const userService = this.container.get('user');
    const guestService = this.container.get('guest');
    const newowner = {
      fromDate: new Date()
    };
    condoid = id(condoid.toString());
    estateid = id(estateid.toString());

    this.logger.info('Changing owner for estate #' + estateid, owner);
    if (owner.type === 'user') {
      return userService.getByUsernameOrEmail(owner.user.email).then((user) => {
        if (!user) throw new Error("Unknown user/email address.");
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
