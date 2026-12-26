import Joi from 'joi';
import db from './connection.js';

/** Legal interest rates, the same for everybody. Only the confirmed ones are used. */
const schema = Joi.object().keys({
  period: Joi.string().pattern(/^20\d{2}-[12]$/).required(), // Half-year
  state: Joi.string().valid('missing', 'proposed', 'confirmed').required(), // `missing`: not found in time, the administrators were told
  rate: Joi.number().min(0).max(30).when('state', { is: 'missing', then: Joi.forbidden(), otherwise: Joi.required() }),
  found: Joi.date(), // On service-public.fr
  confirmed: Joi.date(),
  user: Joi.any() // Who confirmed it
});

const legalrates = db.get('legalrates');
legalrates.createIndex({ period: 1 }, { unique: true });

export const getAll = () => legalrates.find({}, { sort: { period: -1 } });

export const getByPeriod = (period) => legalrates.findOne({ period });

/** The whole document is replaced. */
export function save(values) {
  Joi.assert(values, schema);
  const missing = ['rate', 'found', 'confirmed', 'user'].filter((key) => values[key] === undefined);
  return legalrates.update({ period: values.period }, { $set: values, ...(missing.length > 0 && { $unset: Object.fromEntries(missing.map((key) => [key, ''])) }) }, { upsert: true });
}
