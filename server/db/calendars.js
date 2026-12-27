import Joi from 'joi';
import db from './connection.js';
import { Store } from './sci.js';

const provider = () => Joi.string().max(50).required();

/** Own calendar of a user, where the dates are sent: `condo` is the identifier of the user, as for their account in `connectors`. */
export const calendars = new Store('calendars', {
  provider: provider(),
  done: Joi.date(), // Last time that everything worked
  failed: Joi.date(), // First failure since then
  error: Joi.string().max(50),
  notified: Joi.boolean()
});
calendars.collection.createIndex({ condo: 1, provider: 1 }, { unique: true });

/** What was sent: only these ones are changed or removed there. `hash` is the one of the content. */
export const sentdates = new Store('calendardates', {
  provider: provider(),
  name: Joi.string().required(),
  hash: Joi.string().required(),
  kept: Joi.date() // A deadline is not listed anymore after this day, and stays there
});
sentdates.collection.createIndex({ condo: 1, provider: 1, name: 1 }, { unique: true });

/** Password of the calendar applications of a user: `user`, `hash`, `version` (of the sessions of the user), `created`, `used`. */
export const accesses = db.get('calendaraccesses');
accesses.createIndex({ user: 1 }, { unique: true });
accesses.createIndex({ hash: 1 }, { unique: true });
