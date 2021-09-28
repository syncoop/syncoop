const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');

const statesentry = Joi.string().required().valid('draft', 'confirmed', 'canceled');
const typesentry = Joi.string().valid('detail', 'payment', 'invoice', 'fundraising', 'closing');
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  date: Joi.date().required(),
  splits: Joi.array().items(Joi.object().keys({
    accountnumber: Joi.objectId().mongoid().required(),
    credit: Joi.number(),
    debit: Joi.number()
  })),
  type: typesentry,
  expense: Joi.objectId(),
  note: Joi.string()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  exercise: Joi.objectId().mongoid().required(),
  state: statesentry,
  lastupdate: Joi.date().required()
});

const entries = db.get('accountingentries');

function getAll(fromdate = undefined, todate = undefined, state = undefined, type = undefined) {
  let filters = { };
  if (fromdate || todate) {
    filters['date'] = {};
    if (fromdate) {
      filters['date']['$gte'] = fromdate;
    }
    if (todate) {
      filters['date']['$lte'] = todate;
    }
  }
  if (state) {
    filters['state'] = state;
  }
  if (type) {
    filters['type'] = type;
  }
  return entries.find(filters);
}

function getAllByCondo(condoid, exerciseid, numberid = undefined, fromdate = undefined, todate = undefined, state = undefined, type = undefined) {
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
  if (state) {
    filters['state'] = state;
  }
  if (type) {
    filters['type'] = type;
  }
  return entries.find(filters);
}

function getLatestForExpense(condoid, expenseid, type = undefined, state = undefined) {
  let query = { condo: condoid, expense: expenseid };
  if (type !== undefined) {
    query.type = type;
  }
  if (state !== undefined) {
    query.state = state;
  }
  return entries.findOne(query, { sort: { date: -1 } });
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
    return entries.update({ condo: condoid, _id: entryid, state: 'draft' }, { $set: entry });
  } else {
    return Promise.reject(result.error);
  }
}

function updateState(condoid, entryid, state) {
  const result = statesentry.validate(state);
  if (result.error == null) {
    let entry = {};
    entry.state = state;
    entry.lastupdate = new Date();
    return entries.update({ condo: condoid, _id: entryid, state: 'draft' }, { $set: entry });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(condoid, entryid) {
  return entries.remove({ condo: condoid, _id: entryid });
}

function removeByExpense(condoid, expenseid, state, afterDate = undefined) {
  statesentry.validate(state);
  const query = { condo: condoid, expense: expenseid, state: state };
  if (afterDate !== undefined) {
    query.date = { $gte: afterDate}
  }
  return entries.remove(query);
}

module.exports = {
  schema,
  create,
  getAll,
  getAllByCondo,
  getById,
  getLatestForExpense,
  update,
  updateState,
  removeById,
  removeByExpense
};
