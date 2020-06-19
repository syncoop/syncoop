const Joi = require('@hapi/joi').extend(require('./joi-objectid'));
const db = require('./connection');
const models = require('./models');

const schema = Joi.object().keys({
  hoa: Joi.objectId().mongoid().required(),
  address: models.address,
  type: Joi.string().valid('house', 'building', 'parking')
});

const estatesets = db.get('estatesets');

function getAllByHOA(hoaid) {
  return estatesets.find({ hoa: hoaid });
}

function getById(estatesetid) {
  return estatesets.findOne({ _id: estatesetid });
}

function create(estateset) {
  const result = schema.validate(estateset);
  if (result.error == null) {
      return estatesets.insert(estateset);
  } else {
      return Promise.reject(result.error);
  }
}

module.exports = {
  schema,
  create,
  getAllByHOA,
  getById
};
