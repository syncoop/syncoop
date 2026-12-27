import BaseJoi from 'joi';
import joiPhoneNumber from 'joi-phone-number';
import joiObjectId from './joi-objectid.js';

const Joi = BaseJoi.extend(joiPhoneNumber).extend(joiObjectId);

const address = Joi.object().keys({
  street: Joi.string().required(),
  city: Joi.string().required(),
  postalcode: Joi.string().required(),
  state: Joi.string().empty(''),
  country: Joi.string().required()
});

const contact = Joi.object().keys({
  firstname: Joi.string().required(),
  lastname: Joi.string().required(),
  address: address,
  email: Joi.string().email(),
  mobile: Joi.string().empty('').phoneNumber({ defaultCountry: 'FR' }) // Other countries: with their prefix
});

const division = Joi.object().keys({
  type: Joi.string().valid('fraction', 'equal', 'resident', 'key').required(),
  key: Joi.objectId().mongoid().when('type', { is: 'key', then: Joi.required(), otherwise: Joi.forbidden() }),
  estates: Joi.array().items(Joi.objectId().mongoid()).sparse()
});

/** What an expense or an operation keeps of its invoice, to recognise another one. */
const invoice = Joi.object().keys({
  supplier: Joi.string().trim().max(300),
  siren: Joi.string().pattern(/^\d{9}$/),
  number: Joi.string().trim().max(100),
  date: Joi.date()
});

function mongoflatten (obj, prefix = undefined) {
  let flat = {};
  if (obj !== undefined) {
    Object.keys(obj).forEach((key) => {
      let flatkey = key;
      if (prefix !== undefined) {
        flatkey = prefix + '.' + flatkey;
      }

      if (typeof obj[key] === 'object' && obj[key] !== null) {
        flat[flatkey] = mongoflatten(obj[key], flatkey);
      } else {
        flat[flatkey] = obj[key];
      }
    });
  }
  return flat;
}

export {
  address,
  contact,
  division,
  invoice,
  mongoflatten
};
