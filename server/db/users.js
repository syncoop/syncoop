import Joi from 'joi';
import db from './connection.js';
import * as models from './models.js';
import config from '../config.js';

const users = db.get('users');

const pwdschema = Joi.string().required().min(4);
const stateschema = Joi.string().valid('active', 'unconfirmed', 'blocked').required();
const notificationentry = Joi.object().keys({
  enabled: Joi.boolean().required(),
  email: Joi.boolean()
});
const pubschema = Joi.object().keys({
  username: Joi.string().alphanum().min(3).max(30).required(),
  contact: models.contact.fork(['email'], (s) => s.required()),
  language: Joi.string(),
  notifications: Joi.object().keys({
    document: notificationentry,
    message: notificationentry,
    other: notificationentry
  })
});
// An administrator can update a user who did not fill the address yet
const restschema = pubschema.keys({
  contact: models.contact.keys({
    address: Joi.alternatives(Joi.object().max(0), models.address)
  }).fork(['email'], (s) => s.required()),
  state: stateschema,
  roles: Joi.array().items(Joi.string().valid('ROLE_USER', 'ROLE_ADMIN')).required(),
  confirmcode: Joi.string(),
  confirmexpire: Joi.date()
});
const schema = restschema.keys({
  password: pwdschema,
  created: Joi.date().required(),
  salt: Joi.string()
});

// Never returned unless explicitly requested: the confirmation code allows to reset the password
const secretfields = { password: 0, salt: 0, confirmcode: 0, confirmexpire: 0 };

users.createIndex('username', { unique: true });
users.createIndex('contact.email', { unique: true });
users.createIndex( { 'contact.email': 'text', 'contact.firstname': 'text', 'contact.lastname': 'text' });

function getAll(offset, limit, criteria) {
  let query = (criteria) ? { $text: { $search: criteria } } : { };
  return users.count(query).then((count) => {
    return users.find(query, { projection: secretfields, skip: offset, limit: limit }).then((results) => {
      return {
        totalDocs: count,
        docs: results
      };
    });
  });
}

function getByUsernameOrEmail(username, secrets = false) {
  // This is safe because @ character is not allowed on username
  return users.findOne({ $or: [ { username: username }, { 'contact.email': username } ] }, (!secrets) ? { projection: secretfields } : undefined);
}

function getById(userid, secrets = false) {
  return users.findOne({ _id: userid }, (!secrets) ? { projection: secretfields } : undefined);
}

function create(user) {
  const result = schema.validate(user);
  if (result.error == null) {
    user.contact.address = {};
    return users.insert(user);
  } else {
    return Promise.reject(result.error);
  }
}

function update (username, user) {
  const result = pubschema.validate(user);
  if (result.error == null) {
    return users.update({ username: username }, { $set: user });
  } else {
    return Promise.reject(result.error);
  }
}

function updateById (userid, user) {
  const result = restschema.validate(user);
  if (result.error == null) {
    return users.update({ _id: userid }, { $set: user });
  } else {
    return Promise.reject(result.error);
  }
}

/** To be used on the password itself, before it is hashed. */
function validatePassword(password) {
  const result = pwdschema.validate(password);
  return (result.error == null) ? Promise.resolve() : Promise.reject(result.error);
}

function updatePassword(username, newpassword) {
  const result = pwdschema.validate(newpassword);
  if (result.error == null) {
    // A confirmation code cannot be used anymore once the password changed
    return users.update({ username: username }, { $set: { password: newpassword }, $unset: { confirmcode: '', confirmexpire: '' } });
  } else {
    return Promise.reject(result.error);
  }
}

function updateConfirmCode(userid, code, expire) {
  return users.update({ _id: userid }, { $set: { confirmcode: code, confirmexpire: expire } });
}

function updateState (username, state) {
  const result = stateschema.validate(state);
  if (result.error == null) {
    return users.update({ username: username }, { $set: { state: state } });
  } else {
    return Promise.reject(result.error);
  }
}

function removeAll () {
  return users.remove({});
}

export {
  schema,
  pubschema,
  create,
  update,
  updateById,
  getAll,
  getByUsernameOrEmail,
  getById,
  validatePassword,
  updatePassword,
  updateConfirmCode,
  updateState,
  removeAll
};
