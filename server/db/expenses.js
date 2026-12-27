import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';
import * as models from './models.js';

const Joi = BaseJoi.extend(joiObjectId);

const pubschema = Joi.object().keys({
  category: Joi.objectId().mongoid().required(),
  label: Joi.string().required(),
  fromdate: Joi.date().required(),
  todate: Joi.date(),
  frequency: Joi.object().keys({
    type: Joi.string().valid('once', 'daily', 'weekly', 'monthly', 'yearly').default('once'),
    factor: Joi.number().default(1),
  }).required(),
  amount: Joi.number().required(),
  budget: Joi.objectId().mongoid(),
  division: models.division,
  document: Joi.objectId().mongoid(), // The file of the invoice
  invoice: models.invoice,
  note: Joi.string()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  lastupdate: Joi.date().required()
});

const expenses = db.get('expenses');
expenses.createIndex({ condo: 1 });

// A removed expense which is still in the books is kept for them, with its budget
const REMOVED = { removed: { $exists: false } };

function getAll(condoid, withRemoved = false) {
  return expenses.find({ condo: condoid, ...(!withRemoved && REMOVED) });
}

function getById(condoid, expenseid) {
  return expenses.findOne({ condo: condoid, _id: expenseid, ...REMOVED });
}

function setRemoved(condoid, expenseid) {
  return expenses.update({ condo: condoid, _id: expenseid }, { $set: { removed: new Date() } });
}

/** Throw an error if the expense is invalid. */
function validate(expense) {
  Joi.assert(expense, schema.fork(['lastupdate'], (s) => s.optional()));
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
    // The whole expense is given: remove the optional values which are not there anymore
    const missing = ['todate', 'budget', 'note', 'document', 'invoice'].filter((field) => expense[field] === undefined);
    const unset = (missing.length > 0) ? { $unset: Object.fromEntries(missing.map((field) => [field, ''])) } : {};
    return expenses.update({ condo: condoid, _id: expenseid }, { $set: expense, ...unset });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(condoid, expenseid) {
  return expenses.remove({ condo: condoid, _id: expenseid });
}

function forgetDocument(query) {
  return expenses.updateAll(query, { $unset: { document: '' } });
}

export {
  schema,
  validate,
  create,
  getAll,
  getById,
  update,
  removeById,
  setRemoved,
  forgetDocument
};
