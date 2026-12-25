import Joi from 'joi';
import db from './connection.js';
import * as models from './models.js';
import { Store, amount, oid } from './sci.js';

const text = (max = 500) => Joi.string().trim().allow('').max(max);

export const KINDS = ['convocation', 'minutes', 'formalnotice', 'notice', 'fundraising', 'lease', 'other'];
/** Always in this order, with one of the last ones as the end. */
export const STATES = ['prepared', 'queued', 'sending', 'waiting', 'deposited', 'notified', 'presented', 'received', 'refused', 'unclaimed', 'undeliverable', 'failed', 'canceled'];
export const ENDS = ['received', 'refused', 'unclaimed', 'undeliverable'];

/** One letter to one person: what was sent, and what is known about it since. Its files are kept apart from the documents. */
export const mailings = new Store('mailings', {
  batch: oid().required(), // Sent together
  kind: Joi.string().valid(...KINDS).required(),
  subject: text(200).required(),
  document: oid().required(),
  assembly: oid(),
  owner: oid(), // Participant of the assembly: its convening letter is its own one
  sender: Joi.object().keys({ name: text(200).required(), email: Joi.string().email().required(), address: models.address }).required(),
  recipient: Joi.object().keys({
    key: text(200).required(), firstname: text(200), lastname: text(200), company: text(200), email: Joi.string().email(), address: models.address
  }).required(),
  channel: Joi.string().valid('manual', 'tracked', 'ar24', 'mysendingbox', 'maileva').required(),
  method: Joi.string().valid('electronic', 'registered', 'simple', 'hand').required(),
  language: Joi.string().valid('en', 'fr').required(),
  state: Joi.string().valid(...STATES).required(),
  events: Joi.array().items(Joi.object().keys({
    state: Joi.string().valid(...STATES).required(), date: Joi.date().required(), source: Joi.string().valid('user', 'provider', 'service').required(), ip: text(100), identity: Joi.string().valid('code')
  })).required(),
  number: text(100), // Of the registered letter
  acknowledged: Joi.boolean(), // The sender was told that it has not the value of a registered letter
  reference: text(200), // Of the provider
  test: Joi.boolean(), // Nothing was really sent
  auth: text(2000), // Encrypted, until it is sent
  fund: oid(), // Order of the plan which includes this letter: it is sent with the account of the operator
  units: Joi.number().integer(), // A long letter counts for several ones
  price: amount(),
  file: oid(),
  hash: text(64),
  proofs: Joi.array().items(Joi.object().keys({ type: text(50).required(), file: oid().required(), date: Joi.date().required(), hash: text(64).required(), stamped: Joi.boolean() })).required(),
  deadline: Joi.string().isoDate(), // Last day to accept
  code: Joi.object().keys({ hash: Joi.string().required(), expires: Joi.date().required(), attempts: Joi.number().required() }),
  reminded: Joi.date(),
  claimed: Joi.date(),
  checked: Joi.date(),
  error: text(100), // Code of the reason
  reason: text(500) // Given by the provider
});
mailings.collection.createIndex({ condo: 1, created: -1 });
mailings.collection.createIndex({ state: 1, channel: 1 });
mailings.collection.createIndex({ document: 1 });
mailings.collection.createIndex({ fund: 1 });

/** How somebody wants to be written to. */
export const choices = new Store('mailchoices', {
  key: text(200).required(),
  paper: Joi.boolean().required(), // They asked for the paper
  consent: Joi.boolean().required(), // They accept the electronic registered letters
  date: Joi.date().required(), // Of their request
  note: text(500)
});
choices.collection.createIndex({ condo: 1, key: 1 }, { unique: true });

/** Accounts of an organisation with the providers, shared by what it manages. */
export const connections = db.get('mailconnections');
connections.createIndex({ hoa: 1, provider: 1 }, { unique: true });
