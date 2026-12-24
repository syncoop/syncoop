import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const statesentry = Joi.string().required().valid('draft', 'confirmed', 'canceled');
const typesentry = Joi.string().valid('detail', 'payment', 'invoice', 'fundraising', 'closing', 'opening');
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
  // Date of the expense occurrence, which stays the same when the date of the entry is modified
  period: Joi.date(),
  linked: Joi.boolean(), // Written from an operation of an SCI: it only changes with it
  lastupdate: Joi.date().required()
});

const entries = db.get('accountingentries');

entries.createIndex({ condo: 1, exercise: 1, 'splits.accountnumber': 1 });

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

function getAllByExpense(condoid, expenseid) {
  return entries.find({ condo: condoid, expense: expenseid });
}

function getById(condoid, entryid) {
  return entries.findOne({ condo: condoid, _id: entryid });
}

function getByIds(condoid, entryids) {
  return entries.find({ condo: condoid, _id: { $in: entryids } });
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

/**
 * Sum the confirmed and draft movements of an exercise, by accounting number and state.
 */
function getSums(condoid, exerciseid, numberid = undefined) {
  const query = { condo: condoid, exercise: exerciseid, state: { $in: ['confirmed', 'draft'] } };
  const numberquery = (numberid) ? { 'splits.accountnumber': numberid } : {};
  return entries.aggregate([
    { $match: { ...query, ...numberquery } },
    { $unwind: '$splits' },
    { $match: numberquery },
    { $group: {
      _id: { number: '$splits.accountnumber', state: '$state' },
      debit: { $sum: '$splits.debit' },
      credit: { $sum: '$splits.credit' }
    } }
  ]).then((sums) => sums.map(({ _id, debit, credit }) => ({ ..._id, debit, credit })));
}

function createList(entrylist) {
  const result = Joi.array().items(schema).validate(entrylist);
  if (result.error == null) {
    return entries.insert(entrylist);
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

function removeByIds(condoid, entryids) {
  return entries.remove({ condo: condoid, _id: { $in: entryids } });
}

function removeDraftsByIds(condoid, entryids) {
  return entries.remove({ condo: condoid, _id: { $in: entryids }, state: 'draft' });
}

export {
  schema,
  create,
  getAll,
  getAllByCondo,
  getById,
  getByIds,
  getAllByExpense,
  getSums,
  createList,
  update,
  updateState,
  removeById,
  removeByIds,
  removeDraftsByIds
};
