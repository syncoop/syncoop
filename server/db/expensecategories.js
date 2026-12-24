import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  code: Joi.string().required(),
  region: Joi.string().required(),
  label: Joi.string().required(),
  recommended: Joi.boolean().required(),
  accountnumber: Joi.object().keys({
    debit: Joi.objectId().mongoid().required(),
    credit: Joi.objectId().mongoid().required()
  }).required()
});

const categories = db.get('expensecategories');

categories.createIndex( { 'code': 1, 'region': 1 }, { unique: true });

function getAll(region) {
  return categories.find({ region: region});
}

function getById(categoryid) {
  return categories.findOne({ _id: categoryid });
}

function create(category) {
  const result = schema.validate(category);
  if (result.error == null) {
      return categories.insert(category);
  } else {
      return Promise.reject(result.error);
  }
}

function update(categoryid, category) {
  const result = schema.validate(category);
  if (result.error == null) {
    return categories.update({ _id: categoryid }, { $set: category });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(categoryid) {
  return categories.remove({ _id: categoryid });
}

export {
  schema,
  create,
  getAll,
  getById,
  update,
  removeById
};
