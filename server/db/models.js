const Joi = require('@hapi/joi').extend(require('joi-phone-number'));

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

module.exports = {
  address,
  contact
};
