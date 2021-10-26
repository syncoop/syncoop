const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');

const fundraisingstate = Joi.string().required().valid('draft', 'published');
const pubschema = Joi.object().keys({
  label: Joi.string(),
  budgets: Joi.array().items(Joi.objectId().mongoid()).sparse(),
  exercise: Joi.objectId().mongoid().required(),
  state: fundraisingstate,
  splits: Joi.array().items(Joi.object().keys({
    requestdate: Joi.date().required(),
    duedate: Joi.date().required(),
    entries: Joi.array().items(Joi.object().keys({
      estate: Joi.objectId().mongoid().required(),
      accountingentries: Joi.array().items(Joi.objectId().mongoid()).sparse().required(),
      document: Joi.objectId().mongoid()
    })).required(),
    amounts: Joi.array().items(Joi.number()).required()
  })).required()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
});

const fundraisings = db.get('fundraisings');

function getAll(condoid, budget = undefined) {
  let filters = { condo: condoid };
  if (budget) {
    filters.budgets = budget;
  }
  return fundraisings.find(filters);
}

function getById(condoid, fundraisingid) {
  return fundraisings.findOne({ condo: condoid, _id: fundraisingid });
}

function getByAccountingEntry(condoid, entryid) {
  return fundraisings.findOne({ condo: condoid, 'splits.entries.accountingentries': entryid });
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

function updateState(condoid, fundraisingid, state) {
  const result = fundraisingstate.validate(state);
  if (result.error == null) {
    let fundraising = {};
    fundraising.state = state;
    return fundraisings.update({ condo: condoid, _id: fundraisingid, state: 'draft' }, { $set: fundraising });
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
  updateState,
  removeById
};
