const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');
const models = require('./models');

const budgettype = Joi.string().required().valid('regular', 'exceptional');
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  type: budgettype,
  amount: Joi.number().required(),
  division: models.division.required()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  lastupdate: Joi.date().required(),
  history: Joi.array().items(Joi.object().keys({
    exercise: Joi.objectId().mongoid().required(),
    amount: Joi.number().required()
  })).required()
});

const budgets = db.get('budgets');

function getAll(condoid, type = undefined, exercise = undefined) {
  let filters = { condo: condoid };
  if (exercise) {
    filters.type = type;
  }
  if (exercise) {
    filters.exercises.exercise = exercise;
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

function removeById(condoid, budgetid) {
  return budgets.remove({ condo: condoid, _id: budgetid });
}

module.exports = {
  schema,
  create,
  getAll,
  getById,
  update,
  removeById
};
