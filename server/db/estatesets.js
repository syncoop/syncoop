const Joi = require('@hapi/joi').extend(require('./joi-objectid'));
const db = require('./connection');
const models = require('./models');

const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  address: models.address,
  type: Joi.string().valid('house', 'building', 'parking')
});

const estatesets = db.get('estatesets');

function getAllByCondo(condoid) {
  return estatesets.find({ condo: condoid });
}

function getById(condoid, estatesetid) {
  return estatesets.findOne({ condo: condoid, _id: estatesetid });
}

function create(estateset) {
  const result = schema.validate(estateset);
  if (result.error == null) {
      return estatesets.insert(estateset);
  } else {
      return Promise.reject(result.error);
  }
}

function update(condoid, estatesetid, estateset) {
  delete estateset._id;
  estateset.condo = condoid;
  const result = schema.validate(estateset);
  if (result.error == null) {
    return estatesets.update({ condo: condoid, _id: estatesetid }, { $set: estateset }).then((newestateset) => {
      return newestateset;
    });
  } else {
      return Promise.reject(result.error);
  }
}

module.exports = {
  schema,
  create,
  update,
  getAllByCondo,
  getById
};
