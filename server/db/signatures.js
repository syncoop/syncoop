import Joi from 'joi';
import { Store, oid } from './sci.js';

const text = (max = 200) => Joi.string().trim().allow('').max(max);

export const STATES = ['sending', 'waiting', 'completing', 'signed', 'refused', 'expired', 'canceled', 'failed'];
/** How somebody signed: on the device of a manager, with their own link or session, or on the site of a provider. */
export const METHODS = ['device', 'link', 'session', 'provider'];

/** Electronic signature of a document by some people. The document is replaced by its signed version, and the original one is kept. */
export const signatures = new Store('signatures', {
  document: oid().required(),
  name: text(300).required(),
  current: Joi.boolean(), // Not refused, canceled or late: only one for a document
  channel: Joi.string().pattern(/^[a-z][a-z0-9]*$/).max(50).required(), // `own`, or a provider
  state: Joi.string().valid(...STATES).required(),
  language: Joi.string().valid('en', 'fr').required(),
  user: oid().required(), // Who asked for it
  signers: Joi.array().min(1).max(20).items(Joi.object().keys({
    key: Joi.string().hex().length(12).required(),
    role: text(100),
    firstname: text().required(),
    lastname: text(),
    email: Joi.string().trim().lowercase().email(),
    state: Joi.string().valid('waiting', 'signed', 'refused').required(),
    date: Joi.date(),
    method: Joi.string().valid(...METHODS),
    ip: text(100),
    witness: text(), // The manager whose device was used
    image: Joi.string(), // Encrypted, until the signed document is made
    reason: text(500)
  })).required(),
  codes: Joi.object(), // By signer: { hash, expires, attempts }
  file: oid(), // Original document
  hash: Joi.string().hex().length(64).required(),
  proof: oid(), // Record of the provider
  reference: text(),
  fund: oid(), // Order of the plan which includes it
  units: Joi.number().integer().min(1),
  test: Joi.boolean(),
  deadline: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  reminded: Joi.date(),
  claimed: Joi.date(),
  checked: Joi.date(),
  ended: Joi.date(),
  error: text(100),
  reason: text(500)
});
signatures.collection.createIndex({ document: 1 }, { unique: true, partialFilterExpression: { current: true } });
signatures.collection.createIndex({ condo: 1, created: -1 });
signatures.collection.createIndex({ state: 1 });
signatures.collection.createIndex({ fund: 1 }, { sparse: true });

/** Signatures of the attendance sheet of an assembly, made when the people arrive. The one of the chair certifies the sheet. */
export const sheetsignatures = new Store('sheetsignatures', {
  assembly: oid().required(),
  key: Joi.string().required(), // Identifier of the person, or `president`
  person: oid(),
  name: text(300).required(),
  image: Joi.string().required(), // Encrypted
  date: Joi.date().required(),
  method: Joi.string().valid(...METHODS).required(),
  ip: text(100),
  witness: text()
});
sheetsignatures.collection.createIndex({ assembly: 1, key: 1 }, { unique: true });
