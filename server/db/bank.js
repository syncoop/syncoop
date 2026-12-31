import Joi from 'joi';
import { Store, amount, oid } from './sci.js';

const text = (max = 500) => Joi.string().trim().allow('').max(max);

/** Bank accounts of a condominium or an SCI, each one with its account in the books. */
export const bankaccounts = new Store('bankaccounts', {
  label: text(100).required(),
  number: oid().required(),
  iban: text(34),
  bic: text(11),
  // Read from the bank by a provider, instead of the files
  sync: Joi.object().keys({
    provider: text(50), // Bank which gave a key to its customer. Otherwise there is a session, until the end of the agreement
    session: Joi.string(), account: Joi.string().required(), hash: Joi.string().allow(''), bank: text(100), validuntil: Joi.date(),
    last: Joi.date(), error: text(200), noticed: Joi.date()
  })
});
bankaccounts.collection.createIndex({ condo: 1, number: 1 }, { unique: true });

/** What the bank gave. A match is an entry of the books, or an operation of an SCI. */
export const transactions = new Store('banktransactions', {
  account: oid().required(),
  date: Joi.date().required(),
  valuedate: Joi.date(),
  amount: Joi.number().required(),
  label: text(1000).required(),
  counterparty: text(200),
  iban: text(34),
  reference: text(200),
  source: Joi.string().valid('camt', 'ofx', 'cfonb', 'csv', 'pdf', 'sync').required(),
  fingerprint: Joi.string().required(),
  state: Joi.string().valid('new', 'matched', 'ignored').required(),
  links: Joi.array().items(oid()), // Entries of a condominium, or operations of an SCI
  made: Joi.string().valid('created', 'confirmed', 'found', 'expense', 'batch'), // What the match did in the books, to undo it
  origin: oid(), // The expense or the direct debits it recorded
  rest: Joi.object().keys({ made: Joi.string().required(), origin: oid(), links: Joi.array().items(oid()).required() }) // Still in the books after a part of its match was removed
});
transactions.collection.createIndex({ account: 1, fingerprint: 1 }, { unique: true });
transactions.collection.createIndex({ account: 1, date: 1 });
transactions.collection.createIndex({ links: 1 });
transactions.collection.createIndex({ condo: 1, state: 1 });

/** Balance given by the bank with a file or a synchronization. */
export const statements = new Store('bankstatements', {
  account: oid().required(),
  date: Joi.date().required(),
  balance: Joi.number().required()
});
statements.collection.createIndex({ account: 1, date: 1 }, { unique: true });

/** What the user chose for a label: the same is suggested the next time. */
export const rules = new Store('bankrules', {
  key: Joi.string().required(),
  choice: Joi.object().required()
});
rules.collection.createIndex({ condo: 1, key: 1 }, { unique: true });

/** A connection with a bank which is not finished yet. */
export const connections = new Store('bankconnections', {
  account: oid().required(),
  user: oid().required(),
  state: Joi.string().required()
});
connections.collection.createIndex({ created: 1 }, { expireAfterSeconds: 3600 });

/* ---- Direct debits ---- */

export const creditors = new Store('sepacreditors', {
  name: text(70).required(),
  ics: text(35).required(),
  iban: text(34).required(),
  bic: text(11),
  city: text(35).required(),
  postalcode: text(16),
  country: Joi.string().length(2).uppercase().required()
}, { single: true });

export const mandates = new Store('sepamandates', {
  target: oid().required(), // Estate of a condominium, or lease of an SCI
  reference: text(35).required(),
  signed: Joi.date().required(),
  name: text(70).required(),
  iban: text(34).required(),
  bic: text(11),
  city: text(35).required(),
  postalcode: text(16),
  country: Joi.string().length(2).uppercase().required(),
  revoked: Joi.date(),
  used: Joi.date() // Last direct debit: a mandate ends after 36 months without any
});
mandates.collection.createIndex({ condo: 1, reference: 1 }, { unique: true });

export const batches = new Store('sepabatches', {
  num: Joi.number().integer().required(),
  date: Joi.date().required(),
  label: text(100).required(),
  state: Joi.string().valid('created', 'collected').required(),
  links: Joi.array().items(oid()), // What it wrote in the books
  lines: Joi.array().items(Joi.object().keys({
    mandate: oid().required(), target: oid().required(), payer: text(100), amount: amount().greater(0).required(), details: Joi.object().required()
  })).min(1).required()
});
batches.collection.createIndex({ condo: 1, num: 1 }, { unique: true });
