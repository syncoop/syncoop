import db, { id } from '../db/connection.js';
import * as sharekeys from '../db/sharekeys.js';
import { InvalidRequestError, RuleError } from './errors.js';

// Where a key can be used, with its field
const USAGES = { expenses: 'division.key', budgets: 'division.key', scioperations: 'key', fundings: 'division.key' };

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

  /** The expenses which already exist keep their entries. */
  async update(condoid, keyid, key) {
    this.logger.info('Updating share key #' + keyid);
    return sharekeys.update(id(condoid.toString()), id(keyid.toString()), await this.prepare(condoid, key));
  }

  async remove(condoid, keyid) {
    const condo = id(condoid.toString());
    const key = id(keyid.toString());
    for (const [collection, field] of Object.entries(USAGES)) {
      if (await db.get(collection).count({ condo, [field]: key }) > 0) {
        throw new RuleError('key_used', 'The key is used by an expense, a budget, a loan or a subsidy.');
      }
    }
    this.logger.info('Removing share key #' + keyid);
    return sharekeys.removeById(condo, key);
  }
}
