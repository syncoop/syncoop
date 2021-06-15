const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');

const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  number: Joi.objectId().mongoid().required(),
  exercise: Joi.objectId().mongoid().required(),
  balance: Joi.object().keys({
    initial: Joi.number().required(),
    current: Joi.number().required()
  })
});

const accounts = db.get('accountingaccounts');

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

function createList(accountlist) {
  const result = Joi.array().items(schema).validate(accountlist);
  if (result.error == null) {
    return accounts.insert(accountlist);
  } else {
    return Promise.reject(result.error);
  }
}

function updateAccountBalance(condoid, accountid, amount) {
  return accounts.update({ condo: condoid, _id: accountid }, { $set: { 'balance.current': amount } });
}

module.exports = {
  schema,
  getAll,
  getById,
  getByAccountingNumber,
  createList,
  updateAccountBalance
};
