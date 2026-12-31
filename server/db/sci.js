import Joi from 'joi';
import { ObjectId } from 'mongodb';
import db from './connection.js';
import * as models from './models.js';
import { InvalidRequestError } from '../services/errors.js';
import { LEASE_KINDS } from '../services/furnishedrules.js';

/** The identifiers are sent as texts, and stored as identifiers. */
export const oid = () => Joi.any().custom((value, helpers) => {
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
export const amount = () => Joi.number().min(0).max(1e10);

/** Documents of an SCI or a condominium: each one belongs to it, and is only found with it. With `single`, it has only one of them. */
export class Store {
  constructor(name, keys, { single = false } = {}) {
    this.fields = Object.keys(keys);
    this.schema = Joi.object().keys({ condo: oid().required(), created: Joi.date(), ...keys });
    this.collection = db.get(name);
    this.collection.createIndex({ condo: 1 }, single ? { unique: true } : undefined);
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
  regime: Joi.string().valid('ir', 'is', 'bic').required(), // `bic` is an owner in their own name, with furnished or unfurnished rentals
  micro: Joi.boolean(), // Flat rate instead of the real expenses
  previouslosses: amount(), // Before the first year managed here
  previousdeferred: amount(), // The same for the depreciation which was not deducted
  previousproperty: amount(), // The same for the deficits of the unfurnished rentals
  manager: text(),
  managerAssociate: oid(),
  vat: Joi.string().valid('month', 'quarter'), // It has to declare the VAT, on what it receives
  vatscope: Joi.string().valid('all', 'commissions'), // Only the commissions of the foreign platforms, for an exempted activity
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
  email: Joi.string().trim().email().allow(''),
  professional: Joi.boolean() // Professional owner of furnished rentals: it depends on the income of their household
});

export const moves = new Store('scisharemoves', {
  date: Joi.date().required(),
  from: oid(),
  to: oid(),
  right: Joi.string().valid('full', 'usufruct', 'bare').required(),
  count: Joi.number().integer().min(1).required(),
  note: text(1000)
});

/** Building with several properties, which are rented apart. What concerns all of them is divided with its key. */
export const buildings = new Store('scibuildings', {
  documents: Joi.array().items(oid()).max(200).unique(),
  label: text().required(),
  address: models.address,
  purchasedate: Joi.date(),
  key: oid(),
  note: text(2000)
});

export const prices = new Store('estateprices', {
  estate: oid().required(), date: Joi.date().iso().max('now').required(), price: amount().min(0.01).precision(2).required()
});
prices.collection.createIndex({ condo: 1, estate: 1, date: 1 }, { unique: true });

export const properties = new Store('sciproperties', {
  ownaddress: Joi.boolean(),
  label: text().required(),
  building: oid(),
  share: amount(), // Of the building
  type: Joi.string().valid('dwelling', 'commercial', 'parking', 'other').required(),
  address: models.address,
  area: amount(),
  dwellingtype: Joi.string().valid('house', 'flat').when('type', { is: 'dwelling', otherwise: Joi.forbidden() }),
  energyclass: Joi.string().valid('A', 'B', 'C', 'D', 'E', 'F', 'G', ''),
  purchasedate: Joi.date(),
  purchaseprice: amount().min(0.01).precision(2),
  saledate: Joi.date(),
  link: Joi.object().keys({ condo: oid().required(), estate: oid().required(), annexes: Joi.array().items(oid()) }),
  // Rented to tourists: registration number, end of the classification, and nights allowed by year for a main home
  tourism: Joi.object().keys({
    number: Joi.string().trim().uppercase().pattern(/^[0-9A-Z]{13}$/), classifieduntil: Joi.date(), mainhome: Joi.boolean(), limit: Joi.number().integer().min(1).max(366),
    services: Joi.boolean() // Like a hotel, with VAT: three services at least among the breakfast, the cleaning, the linen and the reception
  }),
  note: text(2000)
});

export const loans = new Store('sciloans', {
  label: text().required(),
  property: oid(),
  key: oid(), // Shared between several properties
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
  // Professional tenant, represented by these people
  business: Joi.object().keys({ name: text().required(), siren: Joi.string().trim().pattern(/^\d{9}$/).allow('') }),
  kind: Joi.string().valid(...Object.keys(LEASE_KINDS)),
  furnished: Joi.boolean(), // For the kinds `other` and `parking`
  flatcharges: Joi.boolean(), // Fixed amount, without settlement
  startdate: Joi.date().required(),
  enddate: Joi.date().min(Joi.ref('startdate')),
  callsfrom: Joi.date().required(), // The rents before it are not managed here
  paymentday: Joi.number().integer().min(1).max(28).required(),
  paymentmonths: Joi.array().items(Joi.number().integer().min(1).max(12)).unique().min(1).max(4), // Rural lease: its rent and charges are for a year
  deposit: amount().required(),
  vat: Joi.number().valid(5.5, 10, 20), // In addition to the rent and the charges
  emails: Joi.object().keys({ notices: Joi.boolean(), receipts: Joi.boolean() }), // Sent by themselves. A receipt needs the agreement of the tenant
  einvoice: Joi.boolean(), // The invoices are sent by themselves to the platform
  renewaldate: Joi.date(), // Last renewal, even tacit
  skippedRevision: Joi.date(), // Last annual reminder dismissed, without changing the rent
  // Housing benefit of the tenant: paid by the office to the owner when it is `direct`
  aid: Joi.object().keys({ office: Joi.string().valid('caf', 'msa').required(), claimnumber: text(40), direct: Joi.boolean(), amount: amount(), fromdate: Joi.date() }),
  // What was declared to the office: last year of a rent of July, unpaid rents, departure. `noticed`: the managers know about these unpaid rents
  aidsteps: Joi.object().keys({ rent: Joi.number().integer(), arrears: Joi.date(), departure: Joi.date(), noticed: Joi.date() }),
  index: Joi.object().keys({
    type: Joi.string().valid('IRL', 'ILC', 'ILAT', 'INF').required(), quarter: Joi.string().pattern(/^\d{4}(-T[1-4])?$/).required(), value: Joi.number().greater(0).required()
  }),
  terms: Joi.array().items(Joi.object().keys({
    date: Joi.date().required(), rent: amount().required(), charges: amount().required(),
    index: Joi.object().keys({ quarter: Joi.string().required(), value: Joi.number().required() })
  })).min(1).required(),
  note: text(2000)
});

export const rentcalls = new Store('scirentcalls', {
  lease: oid().required(),
  type: Joi.string().valid('rent', 'settlement', 'correction', 'fee').required(),
  period: Joi.string().required(), // Month of a rent, or year of a settlement
  fromdate: Joi.date().required(),
  todate: Joi.date().required(),
  duedate: Joi.date().required(),
  covers: Joi.object().keys({ fromdate: Joi.date().required(), todate: Joi.date().required() }), // What an instalment pays, when it is not its month
  rent: Joi.number().required(),
  fees: Joi.number(), // Interest or recovery costs of a late payment, without VAT
  label: text(300), // Of these fees
  vat: Joi.number(),
  number: Joi.string(), // Of the invoice, with the VAT
  noticed: Joi.date(),
  charges: Joi.number().required(), // Negative when the tenant paid too much
  rank: Joi.number(), // Several corrections of the same period, or another settlement after a canceled one
  corrects: oid(), // First invoice of the period: a correction is a credit note, or an additional invoice
  canceled: Joi.date(), // Settlement which has a credit note
  entry: oid(),
  receipt: oid(),
  latenotified: Joi.date(),
  einvoicenotified: Joi.date(), // The managers know that its electronic invoice cannot be sent
  receiptpending: Joi.boolean() // Its receipt is still to send
});
rentcalls.collection.createIndex({ lease: 1, type: 1, period: 1, rank: 1 }, { unique: true });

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
  payer: Joi.string().valid('tenant', 'aid'), // Of a rent: the tenant, or the office which pays the housing benefit
  paidby: oid(), // An associate or an owner paid it, or received it, on their own account
  loan: oid(),
  recoverable: amount(), // Part paid by the tenants with their charges
  interest: amount(), // Parts of a loan payment
  insurance: amount(),
  land: amount(), // Part of a purchase
  vat: amount(), // Part which is declared
  document: oid(), // The invoice
  invoice: models.invoice,
  entry: oid(),
  note: text(2000),
  online: Joi.boolean(), // On the account of a payment provider, not on the bank account
  opening: Joi.boolean(), // Before the first year managed here: no money moves
  source: Joi.string() // What created it, to never do it twice
});
operations.collection.createIndex({ source: 1 }, { unique: true, partialFilterExpression: { source: { $exists: true } } });
operations.collection.createIndex({ condo: 1, date: 1 });

export const assets = new Store('sciassets', {
  label: text().required(),
  property: oid(),
  component: Joi.string().valid('land', 'structure', 'facade', 'installations', 'fittings', 'furniture', 'other').required(),
  value: Joi.number().greater(0).required(),
  years: Joi.number().min(0).max(100).required(), // 0 when it is not depreciated
  startdate: Joi.date().required(),
  disposaldate: Joi.date().min(Joi.ref('startdate'))
});

/** Documents written for the tenants, with what they said on that day. */
export const letters = new Store('scileaseletters', {
  lease: oid().required(),
  kind: Joi.string().valid('lease', 'notice', 'revision', 'settlement', 'correction', 'formalnotice', 'insurance', 'guarantee', 'inspection').required(),
  date: Joi.date().required(),
  call: oid(),
  inspection: oid(),
  imported: Joi.boolean(),
  values: Joi.object().max(60).required(),
  document: oid(),
  sent: Joi.array().items(Joi.date())
});

const STATES = ['new', 'good', 'used', 'bad', 'missing'];
/** State of the property when a tenant comes or leaves (decree of March 30th, 2016). */
export const inspections = new Store('sciinspections', {
  lease: oid().required(),
  type: Joi.string().valid('in', 'out').required(),
  date: Joi.date().required(),
  address: text(300), // Of the tenant, when they leave
  meters: Joi.array().items(Joi.object().keys({ label: text(100).required(), value: text(100) })).max(20).required(),
  keys: Joi.array().items(Joi.object().keys({ label: text(100).required(), count: Joi.number().integer().min(0).max(100).required() })).max(20).required(),
  rooms: Joi.array().items(Joi.object().keys({
    name: text(100).required(), items: Joi.array().items(Joi.object().keys({ label: text(100).required(), state: Joi.string().valid(...STATES).required(), comment: text(1000) })).max(60).required()
  })).max(40).required(),
  // Inventory of a furnished dwelling
  furniture: Joi.array().items(Joi.object().keys({
    label: text(100).required(), count: Joi.number().integer().min(0).max(1000).required(), state: Joi.string().valid(...STATES).required(), comment: text(1000)
  })).max(200),
  note: text(5000)
});

/** Last successful snapshots, one per property and platform. */
export const seasonfeeds = new Store('sciseasonfeeds', {
  property: oid().required(),
  source: Joi.string().trim().max(60).required(),
  credentials: Joi.string(),
  events: Joi.array(),
  statement: Joi.array(),
  synced: Joi.date(),
  failed: Joi.boolean()
});

export const seasons = new Store('sciseasons', {
  booking: Joi.string().hex().length(64),
  reference: Joi.string().hex().length(64),
  property: oid().required(),
  source: text(60).required(), // Platform, or direct rental
  fromdate: Joi.date().required(),
  todate: Joi.date().min(Joi.ref('fromdate')).required(),
  nights: Joi.number().integer().min(0).max(366).required(),
  gross: amount().required(), // Price of the nights
  cleaning: amount().required(), // And other fees paid by the guests
  commission: amount().required(), // Kept by the platform before its payment
  touristtax: amount().required(), // Received by the owner, who pays it to the city
  paydate: Joi.date(), // Of the money expected from the platform
  classified: Joi.boolean(), // At that time
  foreign: Joi.boolean(), // Platform established in another country: the owner has to pay the VAT of its commission
  commissionvat: amount(),
  commissiondeducted: Joi.boolean(), // This VAT is also deducted
  vat: amount(), // Included in the price
  note: text(2000),
  entry: oid()
});
seasons.collection.createIndex({ condo: 1, todate: 1 });

export const vatreturns = new Store('scivatreturns', {
  period: Joi.string().required(),
  fromdate: Joi.date().required(),
  todate: Joi.date().required(),
  lines: Joi.object().required(),
  declared: Joi.object().required(), // Exact amounts, to find what is added to the period afterwards
  entry: oid()
});
vatreturns.collection.createIndex({ condo: 1, period: 1 }, { unique: true });

/** What cannot be calculated for the income of a year. */
export const taxyears = new Store('scitaxyears', {
  year: Joi.number().integer().min(2000).max(2100).required(),
  prorata: Joi.boolean().required(),
  adjustments: Joi.array().items(Joi.object().keys({
    line: Joi.string().valid('2', '3', '4', '10', '11', '14', '15').required(), property: oid(), amount: Joi.number().required(), label: text()
  })).required(),
  flatrate: Joi.boolean(), // Choice of an owner between the flat rate and the real expenses
  energyworks: amount() // Works for the energy, which increase the limit of a deficit
});
taxyears.collection.createIndex({ condo: 1, year: 1 }, { unique: true });

/** Sale of a property, planned or done: only what is not the same as in the accounts. */
export const gains = new Store('scigains', {
  property: oid().required(),
  price: amount(),
  saledate: Joi.date(),
  salecosts: amount(),
  purchase: amount(),
  purchasecosts: amount(),
  works: amount(),
  depreciation: amount(), // Deducted before
  // Of an owner or an associate, on their share only: `rate` is the part of the property where they live, or of the price which pays for their home
  exemptions: Joi.array().max(100).unique('associate').items(Joi.object().keys({ associate: oid().required(), type: Joi.string().valid('home', 'first', 'care', 'modest', 'other').required(), rate: Joi.number().greater(0).max(100).required() })),
  residence: Joi.boolean() // For students, older people or care: the depreciation is not added back
});
gains.collection.createIndex({ condo: 1, property: 1 }, { unique: true });

/** Result of an accounting year, once closed. */
export const closings = new Store('sciclosings', {
  exercise: oid().required(),
  corporate: Joi.object({
    usedlosses: Joi.number().min(0).required(),
    base: Joi.number().min(0).required(),
    reducedbase: Joi.number().min(0).required()
  }),
  result: Joi.number().required(),
  tax: Joi.number().required(),
  taxable: Joi.number().required(),
  losses: Joi.number().min(0).required(), // To use on the next years
  adjustments: Joi.number().required(),
  allocation: Joi.object().keys({
    date: Joi.date().required(), dividends: amount().required(), reserves: amount().required(), carried: Joi.number().required(), entry: oid(),
    parts: Joi.array().items(Joi.object().keys({ associate: oid().required(), amount: amount().required() })).required()
  }),
  micro: Joi.boolean(), // Without depreciation in the books
  fiscal: Joi.object() // Tax result of the furnished rentals of an owner
});
closings.collection.createIndex({ exercise: 1 }, { unique: true });

// The tenants pay with their account number
leases.collection.createIndex({ condo: 1, num: 1 }, { unique: true });
associates.collection.createIndex({ condo: 1, num: 1 }, { unique: true });
