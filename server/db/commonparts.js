const Joi = require('@hapi/joi');
const db = require('./connection');
const addresses = require('./addresses');

const schema = Joi.object().keys({
  hoa: Joi.string().required(), // ObjectID
  estateset: Joi.string(), // ObjectID
  label: Joi.string().required(),
  description: Joi.string(),
  fractions: Joi.array.items(Joi.object.keys({
    lot: Joi.string().required(),
    fraction: Joi.number().required()
  }))
});

const commonparts = db.get('commonparts');

function getAllByHOA(hoaid) {
  return commonparts.find({ hoa: hoaid });
}

function getAllByEstateSet(estatesetid) {
  return commonparts.find({ estateset: estatesetid });
}

function getById(cpid) {
  return commonparts.find({ _id: cpid });
}

function create(commonpart) {
  const result = Joi.validate(commonpart, schema);
  if (result.error == null) {
      return commonparts.insert(commonpart);
  } else {
      return Promise.reject(result.error);
  }
}

module.exports = {
  schema,
  create,
  getAllByHOA,
  getAllByEstateSet,
  getById
};
