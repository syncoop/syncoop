import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';
import * as models from './models.js';

const Joi = BaseJoi.extend(joiObjectId);

const budgettype = Joi.string().required().valid('regular', 'exceptional', 'worksfund');
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  type: budgettype,
  amount: Joi.number().required(),
  division: models.division.required()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  lastupdate: Joi.date().required(),
  finished: Joi.date(), // Of the works, once their cost is divided between the owners
  history: Joi.array().items(Joi.object().keys({
    exercise: Joi.objectId().mongoid().required(),
    amount: Joi.number().required()
  })).required()
});

const budgets = db.get('budgets');
budgets.createIndex({ condo: 1 });

function getAll(condoid, type = undefined) {
  let filters = { condo: condoid };
  if (type) {
    filters.type = type;
  }
  return budgets.find(filters);
}

function getById(condoid, budgetid) {
  return budgets.findOne({ condo: condoid, _id: budgetid });
}

function create(budget) {
  const result = schema.validate(budget);
  if (result.error == null) {
    return budgets.insert(budget);
  } else {
    return Promise.reject(result.error);
  }
}

function update(condoid, budgetid, budget) {
  const result = pubschema.validate(budget);
  if (result.error == null) {
    budget.lastupdate = new Date();
    return budgets.update({ condo: condoid, _id: budgetid }, { $set: budget });
  } else {
    return Promise.reject(result.error);
  }
}

/** Keep the amount of a budget for an accounting year, instead of the previous one if it was already recorded. */
async function setHistory(condoid, budgetid, exerciseid, amount) {
  await budgets.update({ condo: condoid, _id: budgetid }, { $pull: { history: { exercise: exerciseid } } });
  return budgets.update({ condo: condoid, _id: budgetid }, { $push: { history: { exercise: exerciseid, amount } } });
}

function setFinished(condoid, budgetid, finished) {
  return budgets.update({ condo: condoid, _id: budgetid }, { $set: { finished } });
}

function removeById(condoid, budgetid) {
  return budgets.remove({ condo: condoid, _id: budgetid });
}

export {
  schema,
  create,
  getAll,
  getById,
  update,
  setHistory,
  setFinished,
  removeById
};
