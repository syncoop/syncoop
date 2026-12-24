import Joi from 'joi';
import { ObjectId } from 'mongodb';
import db from './connection.js';
import * as models from './models.js';
import { InvalidRequestError } from '../services/errors.js';

/** The identifiers are sent as texts, and stored as identifiers. */
const oid = () => Joi.any().custom((value, helpers) => {
  if (value instanceof ObjectId) {
    return value;
  }
  return /^[0-9a-f]{24}$/i.test(String(value)) ? ObjectId.createFromHexString(String(value)) : helpers.error('any.invalid');
});
/** Identifier given as a text or not. */
export const toId = (value) => check(value, oid().required());

/** The forms send the empty fields as null or as an empty text. */
const clean = (value) => {
  if (Array.isArray(value)) {
    return value.map(clean);
  }
  if (value === null || typeof value !== 'object' || value instanceof Date || value instanceof ObjectId) {
    return value;
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clean(item)]).filter(([, item]) => item !== null && item !== '' && item !== undefined));
};
/** A refused value is explained to the client. */
export const check = (doc, schema) => {
  const { value, error } = schema.validate(clean(doc));
  if (error) {
    throw new InvalidRequestError(error.message);
  }
  return value;
};
const text = (max = 200) => Joi.string().trim().allow('').max(max);
const amount = () => Joi.number().min(0).max(1e10);

/** Documents of an SCI: each one belongs to it, and is only found with it. */
class Store {
  constructor(name, keys) {
    this.fields = Object.keys(keys);
    this.schema = Joi.object().keys({ condo: oid().required(), created: Joi.date(), ...keys });
    this.collection = db.get(name);
  }

  getAll(condo, filters = {}, sort = { created: 1 }) {
    return this.collection.find({ ...filters, condo }, { sort });
  }

  getById(condo, _id) {
    return this.collection.findOne({ condo, _id });
  }

  count(condo, filters = {}) {
    return this.collection.count({ ...filters, condo });
  }

  /** The dates and numbers sent as texts are converted. */
  validate(doc) {
    return check(Object.fromEntries(['condo', ...this.fields].map((key) => [key, doc[key]])), this.schema);
  }

  async create(doc) {
    return this.collection.insert({ ...this.validate(doc), created: new Date() });
  }

  /** The whole document is given: the missing fields are removed. */
  async update(condo, _id, doc, filters = {}) {
    const values = this.validate({ ...doc, condo });
    const missing = this.fields.filter((key) => values[key] === undefined);
    return this.collection.update({ ...filters, condo, _id }, {
      $set: values, ...(missing.length > 0 && { $unset: Object.fromEntries(missing.map((key) => [key, ''])) })
    });
  }

  set(condo, _id, values, filters = {}) {
    return this.collection.update({ ...filters, condo, _id }, { $set: values });
  }

  unset(condo, _id, field) {
    return this.collection.update({ condo, _id }, { $unset: { [field]: '' } });
  }

  remove(condo, filters) {
    return this.collection.remove({ ...filters, condo });
  }
}

export const majorities = ['simple', 'absolute', 'double', 'unanimity'];

/** Stored with the entity itself. */
export const company = Joi.object().keys({
  siren: Joi.string().trim().pattern(/^\d{9}$/).allow(''),
  address: models.address,
  capital: amount(),
  regime: Joi.string().valid('ir', 'is').required(),
  manager: text(),
  reducedrate: Joi.boolean(), // The conditions of the reduced rate of the corporate tax are met
  majorities: Joi.object().keys({
    ordinary: Joi.string().valid(...majorities).required(),
    extraordinary: Joi.string().valid(...majorities).required()
  })
});

export const associates = new Store('sciassociates', {
  num: Joi.number().integer().required(), // Of its accounts
  user: oid(),
  guest: oid(),
  name: text().required(),
  email: Joi.string().trim().email().allow('')
});

export const moves = new Store('scisharemoves', {
  date: Joi.date().required(),
  from: oid(),
  to: oid(),
  right: Joi.string().valid('full', 'usufruct', 'bare').required(),
  count: Joi.number().integer().min(1).required(),
  note: text(1000)
});

export const properties = new Store('sciproperties', {
  label: text().required(),
  type: Joi.string().valid('dwelling', 'commercial', 'parking', 'other').required(),
  address: models.address,
  area: amount(),
  energyclass: Joi.string().valid('A', 'B', 'C', 'D', 'E', 'F', 'G', ''),
  purchasedate: Joi.date(),
  saledate: Joi.date(),
  link: Joi.object().keys({ condo: oid().required(), estate: oid().required() }), // Estate of a condominium managed here
  note: text(2000)
});

export const loans = new Store('sciloans', {
  label: text().required(),
  property: oid(),
  amount: Joi.number().greater(0).required(),
  rate: Joi.number().min(0).max(30).required(), // By year, in percents
  months: Joi.number().integer().min(1).max(480).required(),
  firstdate: Joi.date().required(),
  insurance: amount() // By month
});

export const leases = new Store('scileases', {
  num: Joi.number().integer().required(), // Of its account
  property: oid().required(),
  tenants: Joi.array().items(Joi.object().keys({
    firstname: text().required(), lastname: text().required(), email: Joi.string().trim().email().allow(''), phone: text(40)
  })).min(1).required(),
  startdate: Joi.date().required(),
  enddate: Joi.date().min(Joi.ref('startdate')),
  callsfrom: Joi.date().required(), // The rents before it are not managed here
  paymentday: Joi.number().integer().min(1).max(28).required(),
  deposit: amount().required(),
  renewaldate: Joi.date(), // Last renewal, even tacit
  index: Joi.object().keys({
    type: Joi.string().valid('IRL', 'ILC', 'ILAT').required(), quarter: Joi.string().pattern(/^\d{4}-T[1-4]$/).required(), value: Joi.number().greater(0).required()
  }),
  terms: Joi.array().items(Joi.object().keys({
    date: Joi.date().required(), rent: amount().required(), charges: amount().required(),
    index: Joi.object().keys({ quarter: Joi.string().required(), value: Joi.number().required() })
  })).min(1).required(),
  note: text(2000)
});

export const rentcalls = new Store('scirentcalls', {
  lease: oid().required(),
  type: Joi.string().valid('rent', 'settlement').required(),
  period: Joi.string().required(), // Month of a rent, or year of a settlement
  fromdate: Joi.date().required(),
  todate: Joi.date().required(),
  duedate: Joi.date().required(),
  rent: Joi.number().required(),
  charges: Joi.number().required(), // Negative when the tenant paid too much
  entry: oid(),
  receipt: oid(),
  reminders: Joi.array().items(Joi.date()),
  latenotified: Joi.date()
});
rentcalls.collection.createIndex({ lease: 1, type: 1, period: 1 }, { unique: true });

export const operations = new Store('scioperations', {
  date: Joi.date().required(),
  category: Joi.string().required(),
  label: text().required(),
  amount: Joi.number().greater(0).required(),
  state: Joi.string().valid('draft', 'confirmed', 'dismissed').required(),
  property: oid(),
  key: oid(), // Shared between several properties
  lease: oid(),
  associate: oid(),
  loan: oid(),
  recoverable: amount(), // Part paid by the tenants with their charges
  interest: amount(), // Parts of a loan payment
  insurance: amount(),
  land: amount(), // Part of a purchase
  entry: oid(),
  note: text(2000),
  source: Joi.string() // What created it, to never do it twice
});
operations.collection.createIndex({ source: 1 }, { unique: true, partialFilterExpression: { source: { $exists: true } } });
operations.collection.createIndex({ condo: 1, date: 1 });

export const assets = new Store('sciassets', {
  label: text().required(),
  property: oid(),
  component: Joi.string().valid('land', 'structure', 'facade', 'installations', 'fittings', 'other').required(),
  value: Joi.number().greater(0).required(),
  years: Joi.number().min(0).max(100).required(), // 0 when it is not depreciated
  startdate: Joi.date().required(),
  disposaldate: Joi.date().min(Joi.ref('startdate'))
});

/** What cannot be calculated for the income of a year. */
export const taxyears = new Store('scitaxyears', {
  year: Joi.number().integer().min(2000).max(2100).required(),
  prorata: Joi.boolean().required(),
  adjustments: Joi.array().items(Joi.object().keys({
    line: Joi.string().valid('3', '10', '11', '14').required(), property: oid(), amount: Joi.number().required(), label: text()
  })).required()
});
taxyears.collection.createIndex({ condo: 1, year: 1 }, { unique: true });

/** Result of an accounting year, once closed. */
export const closings = new Store('sciclosings', {
  exercise: oid().required(),
  result: Joi.number().required(),
  tax: Joi.number().required(),
  taxable: Joi.number().required(),
  losses: Joi.number().min(0).required(), // To use on the next years
  adjustments: Joi.number().required(),
  allocation: Joi.object().keys({
    date: Joi.date().required(), dividends: amount().required(), reserves: amount().required(), carried: Joi.number().required(), entry: oid(),
    parts: Joi.array().items(Joi.object().keys({ associate: oid().required(), amount: amount().required() })).required()
  })
});
closings.collection.createIndex({ exercise: 1 }, { unique: true });

// The tenants pay with their account number
leases.collection.createIndex({ condo: 1, num: 1 }, { unique: true });
associates.collection.createIndex({ condo: 1, num: 1 }, { unique: true });
