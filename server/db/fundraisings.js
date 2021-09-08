const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');

const pubschema = Joi.object().keys({
  label: Joi.string(),
  requestdate: Joi.date().required(),
  duedate: Joi.date().required(),
  budget: Joi.objectId().mongoid().required(),
  entries: Joi.array(Joi.object().keys({
    estate: Joi.objectId().mongoid().required(),
    accountingentry: Joi.objectId().mongoid().required()
  })).required()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
});

const fundraisings = db.get('fundraisings');

function getAll(condoid, budget = undefined) {
  let filters = { condo: condoid };
  if (budget) {
    filters.budget = budget;
  }
  return fundraisings.find(filters);
}

function getById(condoid, fundraisingid) {
  return fundraisings.findOne({ condo: condoid, _id: fundraisingid });
}

function create(fundraising) {
  const result = schema.validate(fundraising);
  if (result.error == null) {
    return fundraisings.insert(fundraising);
  } else {
    return Promise.reject(result.error);
  }
}

function update(condoid, fundraisingid, fundraising) {
  const result = schema.validate(fundraising);
  if (result.error == null) {
    return fundraisings.update({ condo: condoid, _id: fundraisingid }, { $set: fundraising });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(condoid, fundraisingid) {
  return fundraisings.remove({ condo: condoid, _id: fundraisingid });
}

module.exports = {
  schema,
  create,
  getAll,
  getById,
  update,
  removeById
};
