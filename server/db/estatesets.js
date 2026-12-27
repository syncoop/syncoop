import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';
import * as models from './models.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  address: models.address,
  type: Joi.string().valid('house', 'building', 'parking')
});

const estatesets = db.get('estatesets');
estatesets.createIndex({ condo: 1 });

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
  const result = schema.validate(estateset);
  if (result.error == null) {
    return estatesets.update({ condo: condoid, _id: estatesetid }, { $set: estateset });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(condoid, estatesetid) {
  return estatesets.remove({ condo: condoid, _id: estatesetid });
}

export {
  schema,
  create,
  update,
  getAllByCondo,
  getById,
  removeById
};
