import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const fundraisingstate = Joi.string().required().valid('draft', 'published', 'canceled');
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
      sentAt: Joi.date(),
      document: Joi.objectId().mongoid(),
      pending: Joi.date() // Since then, its document has to be made
    })).required(),
    amounts: Joi.array().items(Joi.number()).required()
  })).required()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
});

const fundraisings = db.get('fundraisings');
fundraisings.createIndex({ condo: 1 });
fundraisings.createIndex({ 'splits.entries.accountingentries': 1 });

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

/** Only a draft can be modified: once published, the calls are recorded in the accounting. */
function updateDraft(condoid, fundraisingid, fundraising) {
  const result = schema.validate(fundraising);
  if (result.error == null) {
    return fundraisings.update({ condo: condoid, _id: fundraisingid, state: 'draft' }, { $set: fundraising });
  } else {
    return Promise.reject(result.error);
  }
}

function updateSplits(condoid, fundraisingid, splits) {
  const result = schema.extract('splits').validate(splits);
  if (result.error == null) {
    return fundraisings.update({ condo: condoid, _id: fundraisingid }, { $set: { splits } });
  } else {
    return Promise.reject(result.error);
  }
}

function setDocument(condoid, fundraisingid, entryids, docid) {
  return fundraisings.update(
    { condo: condoid, _id: fundraisingid, state: 'published',
      'splits.entries': { $all: entryids.map(entryid => ({ $elemMatch: { accountingentries: entryid, sentAt: { $exists: false }, document: { $exists: false } } })) } },
    { $set: { 'splits.$[].entries.$[entry].document': docid, 'splits.$[].entries.$[entry].sentAt': new Date() }, $unset: { 'splits.$[].entries.$[entry].pending': '' } },
    { arrayFilters: [{ 'entry.accountingentries': { $in: entryids } }] }
  );
}

function setPending(condoid, fundraisingid, entryid) {
  return fundraisings.update({ condo: condoid, _id: fundraisingid }, { $set: { 'splits.$[].entries.$[entry].pending': new Date() } }, { arrayFilters: [{ 'entry.accountingentries': entryid, 'entry.sentAt': { $exists: false }, 'entry.document': { $exists: false } }] });
}

function getAllPending() {
  return fundraisings.find({ 'splits.entries.pending': { $exists: true } });
}

function unsetDocument(condoid, docid) {
  return fundraisings.update(
    { condo: condoid, 'splits.entries.document': docid },
    { $unset: { 'splits.$[].entries.$[entry].document': '' } },
    { arrayFilters: [{ 'entry.document': docid }] }
  );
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

export {
  schema,
  create,
  getAll,
  getById,
  getByAccountingEntry,
  updateDraft,
  updateSplits,
  setDocument,
  setPending,
  getAllPending,
  unsetDocument,
  updateState,
  removeById
};
