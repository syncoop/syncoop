import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  name: Joi.string().required(),
  hoa: Joi.objectId().mongoid(),
  region: Joi.string(),
  unit_surface: Joi.string().valid('meter', 'feet'),
  unit_money: Joi.string().valid('euro', 'dollar')
});

const condominiums = db.get('condominiums');

function getById(condoid) {
  return condominiums.findOne({ _id: condoid});
}

function create(hoaid, condo) {
  condo.hoa = hoaid;
  const result = schema.validate(condo);
  if (result.error == null) {
      condo.created = new Date();
      return condominiums.insert(condo);
  } else {
      return Promise.reject(result.error);
  }
}

function update(condoid, condo) {
  delete condo._id;
  delete condo.created;
  const result = schema.validate(condo);
  if (result.error == null) {
    return condominiums.update({ _id: condoid }, { $set: condo }).then((newcondo) => {
      return newcondo;
    });
  } else {
      return Promise.reject(result.error);
  }
}

function removeById(condoid) {
  return condominiums.remove({ _id: condoid });
}

function getAllByHOA(hoaid) {
  return condominiums.find({ hoa: hoaid});
}

export {
  schema,
  create,
  getById,
  getAllByHOA,
  update,
  removeById
};
