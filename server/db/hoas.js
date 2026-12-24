import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';
import * as models from './models.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  name: Joi.string().required(),
  address: models.address,
  owner: Joi.objectId().mongoid().required(),
  users: Joi.array().items(Joi.objectId().mongoid()),
  accountants: Joi.array().items(Joi.objectId().mongoid()) // They see everything, and change nothing
});

// The owner and the managers are never changed with the properties
const updateschema = schema.fork(['owner', 'users', 'accountants'], (s) => s.forbidden());

const hoas = db.get('hoas');

function getById(hoaid) {
  return hoas.findOne({ _id: hoaid});
}

function create(userid, hoa) {
  hoa.owner = userid;
  if (!hoa.users) {
    hoa.users = [];
  }
  const result = schema.validate(hoa);
  if (result.error == null) {
      hoa.created = new Date();
      return hoas.insert(hoa);
  } else {
      return Promise.reject(result.error);
  }
}

function update(hoaid, hoa) {
  const result = updateschema.validate(hoa);
  if (result.error == null) {
    return hoas.update({ _id: hoaid }, { $set: hoa }).then((newhoa) => {
      return newhoa;
    });
  } else {
      return Promise.reject(result.error);
  }
}

/** Each user has a single role: `users` for the managers, or `accountants`. */
function addUser(hoaid, userid, role = 'users') {
  return hoas.update({ _id: hoaid, users: { $ne: userid }, accountants: { $ne: userid } }, { $addToSet: { [role]: userid } });
}

function removeUser(hoaid, userid) {
  return hoas.update({ _id: hoaid }, { $pull: { users: userid, accountants: userid } });
}

function removeById(hoaid) {
  return hoas.remove({ _id: hoaid });
}

function getAllByUser(userid) {
  return hoas.find({ $or: [ { 'owner': userid }, { 'users': userid }, { 'accountants': userid } ] });
}

export {
  schema,
  create,
  getById,
  getAllByUser,
  update,
  addUser,
  removeUser,
  removeById
};
