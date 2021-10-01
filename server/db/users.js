const Joi = require('joi');
const db = require('./connection');
const models = require('./models');
const config = require('../config');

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
const restschema = pubschema.keys({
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

users.createIndex('username', { unique: true });
users.createIndex('contact.email', { unique: true });
users.createIndex( { 'contact.email': 'text', 'contact.firstname': 'text', 'contact.lastname': 'text' });

function getAll(offset, limit, criteria) {
  let query = (criteria) ? { $text: { $search: criteria } } : { };
  return users.count(query).then((count) => {
    return users.find(query, { projection: { 'password': 0, 'salt': 0, 'confirmcode': 0 }, skip: offset, limit: limit }).then((results) => {
      return {
        totalDocs: count,
        docs: results
      };
    });
  });
}

function getByUsernameOrEmail(username, secrets = false) {
  // This is safe because @ character is not allowed on username
  return users.findOne({ $or: [ { username: username }, { 'contact.email': username } ] }, (!secrets) ? { projection: { 'password': 0 } } : undefined);
}

function getById(userid, secrets = false) {
  return users.findOne({ _id: userid }, (!secrets) ? { projection: { 'password': 0 } } : undefined);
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

function updatePassword(username, newpassword) {
  const result = pwdschema.validate(newpassword);
  if (result.error == null) {
    return users.update({ username: username }, { $set: { password: newpassword } })
  } else {
    return Promise.reject(result.error);
  }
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

module.exports = {
  schema,
  pubschema,
  create,
  update,
  updateById,
  getAll,
  getByUsernameOrEmail,
  getById,
  updatePassword,
  updateState,
  removeAll
};
