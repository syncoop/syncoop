import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const statesexercise = Joi.string().required().valid('draft', 'opened', 'closed', 'canceled');
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  fromdate: Joi.date().required(),
  todate: Joi.date().required(),
  previousexercise: Joi.objectId().mongoid()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  state: statesexercise
});

const exercises = db.get('accountingexercices');
exercises.createIndex({ condo: 1 });

// Historical FECs do not drive operational closings, schedules or tax declarations.
function getAll(condoid, states = undefined, includeHistory = false) {
  const query = { condo: condoid, ...(!includeHistory && { imported: { $ne: true } }) };
  if (states !== undefined) {
    query['$or'] = [];
    states.forEach((state) => {
      query['$or'].push({ state: state });
    })
  }
  return exercises.find(query);
}

function getById(condoid, exerciseid) {
  return exercises.findOne({ condo: condoid, _id: exerciseid });
}

function create(exercise) {
  const result = schema.validate(exercise);
  if (result.error == null) {
    return exercises.insert(exercise);
  } else {
    return Promise.reject(result.error);
  }
}

function update(condoid, exerciseid, exercise) {
  const result = pubschema.validate(exercise);
  if (result.error == null) {
    return exercises.update({ condo: condoid, _id: exerciseid }, { $set: exercise });
  } else {
    return Promise.reject(result.error);
  }
}

const approvalschema = Joi.object().keys({
  state: Joi.string().valid('approved', 'refused').required(),
  date: Joi.date().required(),
  assembly: Joi.objectId().mongoid(),
  note: Joi.string().trim().allow('').max(2000)
});

/** Decision of the assembly about the accounts, or undefined to forget it. */
async function setApproval(condoid, exerciseid, approval) {
  if (!approval) {
    return exercises.update({ condo: condoid, _id: exerciseid }, { $unset: { approval: '' } });
  }
  const { value, error } = approvalschema.validate(approval);
  if (error) {
    throw error;
  }
  return exercises.update({ condo: condoid, _id: exerciseid }, { $set: { approval: value } });
}

function updateState(condoid, exerciseid, newstate) {
  const result = statesexercise.validate(newstate);
  if (result.error == null) {
    return exercises.update({ condo: condoid, _id: exerciseid }, { $set: { state: newstate } });
  } else {
    return Promise.reject(result.error);
  }
}

/** Reserve the numbers of new entries, and return the last one. */
async function reserveNumbers(condoid, exerciseid, count) {
  return (await exercises.increment({ condo: condoid, _id: exerciseid }, { lastnum: count })).lastnum;
}

function removeById(condoid, exerciseid) {
  return exercises.remove({ condo: condoid, _id: exerciseid });
}

export {
  schema,
  statesexercise,
  create,
  getAll,
  getById,
  update,
  updateState,
  setApproval,
  reserveNumbers,
  removeById
};
