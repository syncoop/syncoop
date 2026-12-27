import Joi from 'joi';
import { Store, oid } from './sci.js';

const text = (max = 200) => Joi.string().trim().allow('').max(max);
const day = () => Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);

/** `revoking`: it ends here, but the service did not answer yet. */
export const LINK_STATES = ['waiting', 'active', 'refused', 'ended', 'failed', 'revoking'];

/**
 * Meter which is read by a service of its network, with the consent of the holder of its contract. It is kept after its end, and after the removal of
 * its condominium: the operator has to prove the consent.
 */
export const meterlinks = new Store('meterlinks', {
  meter: oid().required(),
  provider: text(50).required(),
  number: text(50).required(), // Of the delivery point
  current: Joi.boolean(), // Only one for a meter, and for a delivery point
  state: Joi.string().valid(...LINK_STATES).required(),
  holder: Joi.object().keys({ company: Joi.boolean().required(), name: text().required(), email: Joi.string().trim().lowercase().email().max(200).required(), postalcode: Joi.string().pattern(/^\d{5}$/).required() }),
  from: day().required(), // Of the data
  until: day(), // Of the consent
  consent: Joi.object().keys({ user: oid().required(), name: text().required(), date: Joi.date().required(), ip: text(100), language: Joi.string().valid('en', 'fr').required(), text: text(3000).required() }),
  credentials: Joi.string(), // Encrypted token of the holder, instead of the consent
  uncertain: Joi.boolean(), // Asked, without any answer
  reference: text(),
  accessuntil: day(), // The service gives a shorter access than the consent, to ask again
  checked: Joi.date(),
  next: Joi.date(), // Next reading
  read: Joi.date(), // Last answer
  last: day(), // Last reading
  proof: Joi.string().valid('asked', 'sent', 'accepted', 'refused'),
  ended: Joi.date(),
  error: text(100),
  reason: text(500)
});
meterlinks.collection.createIndex({ meter: 1 }, { unique: true, partialFilterExpression: { current: true } });
meterlinks.collection.createIndex({ provider: 1, number: 1 }, { unique: true, partialFilterExpression: { current: true } });

/** Meter whose holder is on the page of a service, to agree. */
export const meterrequests = new Store('meterrequests', {
  meter: oid().required(),
  provider: text(50).required(),
  number: text(50).required(),
  from: day().required(),
  user: oid().required(),
  state: text(100).required()
});
meterrequests.collection.createIndex({ created: 1 }, { expireAfterSeconds: 3600 });
