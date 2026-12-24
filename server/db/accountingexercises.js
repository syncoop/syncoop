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

function getAll(condoid, states = undefined) {
  const query = { condo: condoid };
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

function updateState(condoid, exerciseid, newstate) {
  const result = statesexercise.validate(newstate);
  if (result.error == null) {
    return exercises.update({ condo: condoid, _id: exerciseid }, { $set: { state: newstate } });
  } else {
    return Promise.reject(result.error);
  }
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
  removeById
};
