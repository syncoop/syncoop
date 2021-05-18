const Joi = require('joi').extend(require('joi-phone-number'));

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
  mobile: Joi.string().empty('').phoneNumber()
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

module.exports = {
  address,
  contact,
  mongoflatten
};
