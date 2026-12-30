import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const statesentry = Joi.string().required().valid('draft', 'confirmed', 'canceled');
const typesentry = Joi.string().valid('detail', 'payment', 'invoice', 'fundraising', 'closing', 'opening', 'funding', 'transfer');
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
  note: Joi.string().allow('')
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  exercise: Joi.objectId().mongoid().required(),
  state: statesentry,
  // Date of the expense occurrence, which stays the same when the date of the entry is modified
  period: Joi.date(),
  num: Joi.number().integer(), // Given with the confirmation, in the order of the confirmations of the year
  validated: Joi.date(),
  fec: Joi.object({ journal: Joi.string().required(), number: Joi.string().required(), reference: Joi.string().required() }),
  auto: Joi.boolean(), // Draft confirmed by itself on its date
  reversal: Joi.objectId().mongoid(), // The entry it cancels
  reversedby: Joi.objectId().mongoid(),
  linked: Joi.boolean(), // Written from an operation of an SCI, a loan, a subsidy, direct debits or late fees: it only changes with it
  funding: Joi.objectId().mongoid(), // The loan or the subsidy
  settled: Joi.array().items(Joi.objectId().mongoid()), // Accounts of the owners who paid their part with the sale of their estate, without calls for funds
  lastupdate: Joi.date().required()
});

const entries = db.get('accountingentries');
entries.createIndex({ state: 1, date: 1 });
entries.createIndex({ condo: 1, expense: 1 });

entries.createIndex({ condo: 1, exercise: 1, 'splits.accountnumber': 1 });
entries.createIndex({ exercise: 1, num: 1 }, { unique: true, partialFilterExpression: { num: { $exists: true } } });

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

/** Without the ones which were canceled by another entry. */
function getAllByExpense(condoid, expenseid) {
  return entries.find({ condo: condoid, expense: expenseid, reversal: null, reversedby: null });
}

/** All of them, even canceled: the total of an entry and its reversal is zero. */
function getAllByFunding(condoid, funding) {
  return entries.find({ condo: condoid, funding });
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

/** Only a draft changes. */
function update(condoid, entryid, entry, exercise) {
  const result = pubschema.validate(entry);
  if (result.error == null) {
    return entries.update({ condo: condoid, _id: entryid, state: 'draft' }, { $set: { ...entry, exercise, lastupdate: new Date() } });
  } else {
    return Promise.reject(result.error);
  }
}

function getAllConfirmed(condoid) {
  return entries.find({ condo: condoid, state: 'confirmed', fec: { $exists: false } }, { sort: { num: 1 } });
}

/** A draft which was not done during its year. */
function move(condoid, entryid, exercise, date) {
  return entries.update({ condo: condoid, _id: entryid, state: 'draft' }, { $set: { exercise, date, lastupdate: new Date() } });
}

function addSettled(condoid, entryids, numberid) {
  return entries.updateAll({ condo: condoid, _id: { $in: entryids } }, { $addToSet: { settled: numberid } });
}

function setReversed(condoid, entryid, reversedby) {
  return entries.update({ condo: condoid, _id: entryid }, { $set: { reversedby } });
}

function count(filters) {
  return entries.count(filters);
}

function updateState(condoid, entryid, state, values = {}) {
  const result = statesentry.validate(state);
  if (result.error == null) {
    let entry = { ...values };
    entry.state = state;
    entry.lastupdate = new Date();
    return entries.update({ condo: condoid, _id: entryid, state: 'draft' }, { $set: entry });
  } else {
    return Promise.reject(result.error);
  }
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
  getAllByFunding,
  getSums,
  createList,
  update,
  updateState,
  getAllConfirmed,
  move,
  addSettled,
  setReversed,
  count,
  removeDraftsByIds
};
