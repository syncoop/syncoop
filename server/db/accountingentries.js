const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');
const accountingnumbers = require('./accountingnumbers');

const statesentry = Joi.string().required().valid('draft', 'confirmed', 'completed', 'canceled');
const account = Joi.object().keys({
  class: accountingnumbers.accountclasses,
  number: Joi.objectId().mongoid()
});
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  date: Joi.date().required(),
  value: Joi.number(),
  account_credit: account,
  account_debit: account,
  state: statesentry,
  note: Joi.string()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  lastupdate: Joi.date().required()
});

const entries = db.get('accountingentries');

function getAllByCondo(condoid) {
  return entries.find({ condo: condoid });
}

function getById(condoid, entryid) {
  return entries.findOne({ condo: condoid, _id: entryid });
}

function create(entry) {
  const result = schema.validate(entry);
  if (result.error == null) {
      return entries.insert(entry);
  } else {
      return Promise.reject(result.error);
  }
}

function update(condoid, entryid, entry) {
  const result = pubschema.validate(entry);
  if (result.error == null) {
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
