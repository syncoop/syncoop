const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');

const statesentry = Joi.string().required().valid('draft', 'confirmed', 'canceled');
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  date: Joi.date().required(),
  splits: Joi.array().items(Joi.object().keys({
    accountnumber: Joi.objectId().mongoid().required(),
    credit: Joi.number(),
    debit: Joi.number()
  })),
  state: statesentry,
  expense: Joi.objectId(),
  note: Joi.string()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  exercise: Joi.objectId().mongoid().required(),
  lastupdate: Joi.date().required()
});

const entries = db.get('accountingentries');

function getAllByCondo(condoid, exerciseid, numberid = undefined, fromdate = undefined, todate = undefined) {
  let filters = { condo: condoid, exercise: exerciseid };
  if (numberid) {
    filters['splits.accountnumber'] = numberid
  }
  if (fromdate || todate) {
    filters['date'] = {};
    if (fromdate) {
      filters['date']['$gte'] = fromdate;
    }
    if (todate) {
      filters['date']['$lte'] = todate;
    }
  }
  return entries.find(filters);
}

function getById(condoid, entryid) {
  return entries.findOne({ condo: condoid, _id: entryid });
}

function create(entry) {
  const result = schema.validate(entry);
  if (result.error == null) {
    entry.lastupdate = new Date();
    return entries.insert(entry);
  } else {
    return Promise.reject(result.error);
  }
}

function createList(entries) {
  const result = Joi.array().items(schema).validate(entries);
  if (result.error == null) {
    return entries.insert(entries);
  } else {
    return Promise.reject(result.error);
  }
}

function update(condoid, entryid, entry) {
  const result = pubschema.validate(entry);
  if (result.error == null) {
    entry.lastupdate = new Date();
    return entries.update({ condo: condoid, _id: entryid }, { $set: entry });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(condoid, entryid) {
  return entries.remove({ condo: condoid, _id: entryid });
}

module.exports = {
  schema,
  create,
  getAllByCondo,
  getById,
  update,
  removeById
};
