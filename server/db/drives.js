import Joi from 'joi';
import { Store, oid } from './sci.js';

const provider = () => Joi.string().max(50).required();

/** What is copied to the drive of an organisation or of a user: `condo` is its identifier, as for its account in `connectors`. */
export const drives = new Store('drives', {
  provider: provider(),
  level: Joi.string().valid('organisation', 'user').required(),
  // For a user: what every co-owner can read, and what is only for them
  shared: Joi.boolean().required(),
  personal: Joi.boolean().required(),
  used: Joi.date(), // Last time that the access given on the page of a service was used
  done: Joi.date(), // Last time that everything worked
  failed: Joi.date(), // First failure since then
  error: Joi.string().max(50),
  notified: Joi.boolean()
});
drives.collection.createIndex({ condo: 1, provider: 1 }, { unique: true });

/** `version` is the date of the file: a signed document is copied again. */
export const copies = new Store('drivecopies', {
  provider: provider(),
  document: oid().required(),
  version: Joi.date(),
  attempts: Joi.number().integer().min(0).required()
});
copies.collection.createIndex({ condo: 1, provider: 1, document: 1 }, { unique: true });
