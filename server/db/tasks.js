import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const pubschema = Joi.object().keys({
  label: Joi.string().trim().required(),
  note: Joi.string().allow('', null),
  duedate: Joi.date().allow(null),
  done: Joi.boolean().required()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  created: Joi.date().required()
});

const tasks = db.get('tasks');
tasks.createIndex({ condo: 1 });

function getAll(condoid) {
  return tasks.find({ condo: condoid }, { sort: { created: 1 } });
}

async function create(task) {
  Joi.assert(task, schema);
  return tasks.insert(task);
}

async function update(condoid, taskid, task) {
  Joi.assert(task, pubschema);
  return tasks.update({ condo: condoid, _id: taskid }, { $set: task });
}

function removeById(condoid, taskid) {
  return tasks.remove({ condo: condoid, _id: taskid });
}

export {
  schema,
  create,
  getAll,
  update,
  removeById
};
