const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');

const pubschema = Joi.object().keys({
  category: Joi.objectId().mongoid().required(),
  label: Joi.string().required(),
  fromdate: Joi.date().required(),
  todate: Joi.date(),
  frequency: Joi.object().keys({
    type: Joi.string().valid('once', 'daily', 'weekly', 'monthly', 'yearly').default('once'),
    factor: Joi.number().default(1),
  }).required(),
  division: Joi.object().keys({
    type: Joi.string().valid('fraction', 'equal', 'resident').required(),
    estates: Joi.array().items(Joi.objectId().mongoid()).sparse()
  }).required(),
  amount: Joi.number().required(),
  budget: Joi.objectId().mongoid(),
  note: Joi.string()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  lastupdate: Joi.date().required()
});

const expenses = db.get('expenses');

function getAll(condoid, fromdate = undefined, todate = undefined) {
  let filters = { condo: condoid };
  if (fromdate || todate) {
    filters['date'] = {};
    if (fromdate) {
      filters['date']['$gte'] = fromdate;
    }
    if (todate) {
      filters['date']['$lte'] = todate;
    }
  }
  return expenses.find(filters);
}

function getById(condoid, expenseid) {
  return expenses.findOne({ condo: condoid, _id: expenseid });
}

function create(expense) {
  expense.lastupdate = new Date();
  const result = schema.validate(expense);
  if (result.error == null) {
    return expenses.insert(expense);
  } else {
    return Promise.reject(result.error);
  }
}

function update(condoid, expenseid, expense) {
  expense.lastupdate = new Date();
  const result = schema.validate(expense);
  if (result.error == null) {
    return expenses.update({ condo: condoid, _id: expenseid }, { $set: expense });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(condoid, expenseid) {
  return expenses.remove({ condo: condoid, _id: expenseid });
}

module.exports = {
  schema,
  create,
  getAll,
  getById,
  update,
  removeById
};
