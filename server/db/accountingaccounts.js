import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  number: Joi.objectId().mongoid().required(),
  exercise: Joi.objectId().mongoid().required(),
  balance: Joi.object().keys({
    initial: Joi.number().required()
  })
});

const accounts = db.get('accountingaccounts');

accounts.createIndex({ condo: 1, exercise: 1, number: 1 }, { unique: true });

function getAll(condoid, exerciseid = undefined) {
  const filters = { condo: condoid };
  if (exerciseid) {
    filters.exercise = exerciseid;
  }
  return accounts.find(filters);
}

function getById(condoid, accountid) {
  return accounts.findOne({ condo: condoid, _id: accountid });
}

function getByAccountingNumber(condoid, exerciseid, numberid) {
  return accounts.findOne({ condo: condoid, exercise: exerciseid, number: numberid });
}

function getAllByNumbers(condoid, exerciseid, numberids) {
  return accounts.find({ condo: condoid, exercise: exerciseid, number: { $in: numberids } });
}

function createIfMissing(condoid, exerciseid, numberid) {
  const account = { condo: condoid, exercise: exerciseid, number: numberid };
  const balance = { initial: 0 };
  const result = schema.validate({ ...account, balance });
  if (result.error == null) {
    return accounts.insertIfMissing(account, { balance });
  } else {
    return Promise.reject(result.error);
  }
}

export {
  schema,
  getAll,
  getById,
  getByAccountingNumber,
  getAllByNumbers,
  createIfMissing
};
