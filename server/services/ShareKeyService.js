import db, { id } from '../db/connection.js';
import * as sharekeys from '../db/sharekeys.js';
import { divideAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { toDay } from './scirules.js';

// Where a key can be used, with its field
const USAGES = { expenses: 'division.key', budgets: 'division.key', scioperations: 'key', sciloans: 'key', fundings: 'division.key' };

export default class ShareKeyService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid) {
    return sharekeys.getAll(id(condoid.toString()));
  }

  getById(condoid, keyid) {
    return sharekeys.getById(id(condoid.toString()), id(keyid.toString()));
  }

  /** The items without share are not concerned: they are not kept. */
  async prepare(condoid, { label, shares }) {
    const condo = id(condoid.toString());
    const known = new Set((await db.get('estates').find({ condo })).concat(await db.get('sciproperties').find({ condo })).map(({ _id }) => _id.toString()));
    const values = (shares || []).map(({ item, value }) => ({ item: String(item), value: Number(value) || 0 })).filter(({ value }) => value !== 0);
    if (values.some(({ item, value }) => !known.has(item) || value < 0)) {
      throw new InvalidRequestError('The shares are not valid.');
    }
    if (values.length === 0 || !String(label ?? '').trim()) {
      throw new RuleError('key_empty', 'The key needs a name and at least one share.');
    }
    return { condo, label: String(label).trim(), shares: values.map(({ item, value }) => ({ item: id(item), value })) };
  }

  async create(condoid, key) {
    this.logger.info('Creating new share key for condominium #' + condoid);
    return sharekeys.create(await this.prepare(condoid, key));
  }

  async checkEditable(condoid, keyid) {
    if ((await this.getById(condoid, keyid))?.building) {
      throw new RuleError('key_building', 'The key follows the properties of its building.');
    }
  }

  async isUsed(condoid, keyid) {
    const counts = await Promise.all(Object.entries(USAGES).map(([collection, field]) => db.get(collection).count({ condo: id(condoid.toString()), [field]: id(keyid.toString()) })));
    return counts.some((count) => count > 0);
  }

  /** The key of a building, with the shares of its properties: [{ item, value }]. Without any, it is removed. Returns its identifier. */
  async saveBuilding(condo, { _id, label, key }, shares) {
    if (shares.length === 0) {
      return key && sharekeys.removeById(condo, key).then(() => undefined);
    }
    const values = { condo, label, building: _id, shares };
    return key ? sharekeys.update(condo, key, values).then(() => key) : (await sharekeys.create(values))._id;
  }

  /**
   * How the operations of an SCI are divided between its properties, with a key or not. A property which was sold before the operation has no
   * part of it. Without property, `item` is undefined.
   */
  async getDivider(condoid) {
    const condo = id(condoid.toString());
    const keys = new Map((await sharekeys.getAll(condo)).map(({ _id, shares }) => [String(_id), shares]));
    const sales = new Map((await db.get('sciproperties').find({ condo, saledate: { $exists: true } })).map(({ _id, saledate }) => [String(_id), toDay(saledate)]));
    const getShares = ({ key, property, date }) => {
      const shares = key ? keys.get(String(key)) : undefined;
      const left = shares?.filter(({ item }) => !(sales.get(String(item)) < toDay(date)));
      return (left?.length > 0 ? left : shares) || [{ item: property, value: 1 }];
    };
    const divide = (operation, amount) => {
      const shares = getShares(operation);
      const amounts = divideAmount(amount, shares.map(({ value }) => value));
      return shares.map(({ item }, index) => ({ item, amount: amounts[index] }));
    };
    /** Undefined when the property has no part of it. */
    const getPart = (operation, propertyid, amount = operation.amount) => divide(operation, amount).find(({ item }) => String(item) === String(propertyid))?.amount;
    return { getShares, divide, getPart };
  }

  /** The expenses which already exist keep their entries. */
  async update(condoid, keyid, key) {
    await this.checkEditable(condoid, keyid);
    this.logger.info('Updating share key #' + keyid);
    return sharekeys.update(id(condoid.toString()), id(keyid.toString()), await this.prepare(condoid, key));
  }

  async remove(condoid, keyid) {
    const condo = id(condoid.toString());
    const key = id(keyid.toString());
    await this.checkEditable(condoid, keyid);
    if (await this.isUsed(condoid, keyid)) {
      throw new RuleError('key_used', 'The key is used by an expense, a budget, a loan or a subsidy.');
    }
    this.logger.info('Removing share key #' + keyid);
    return sharekeys.removeById(condo, key);
  }
}
