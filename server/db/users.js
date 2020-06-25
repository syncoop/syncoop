const Joi = require('@hapi/joi').extend(require('@hapi/joi-date'));
const db = require('./connection');
const models = require('./models');
const config = require('../config');

const users = db.get('users');

const pwdschema = Joi.string().required().min(4);
const pubschema = Joi.object().keys({
  username: Joi.string().alphanum().min(3).max(30).required(),
  contact: models.contact.fork(['email'], (s) => s.required())
});
const schema = pubschema.keys({
  password: pwdschema,
  created: Joi.date().required(),
  state: Joi.string().valid('active', 'unconfirmed', 'blocked').required()
});

users.createIndex('username', { unique: true });
users.createIndex('contact.email', { unique: true });

function getAll() {
  return users.find({}, '-password');
}

function getByUsernameOrEmail(username, secrets = false) {
  // This is safe because @ character is not allowed on username
  return users.findOne({ $or: [ { username: username }, { contact: { email: username } } ] }, (!secrets) ? '-password' : undefined);
}

function getById(userid, secrets = false) {
  return users.findOne({ _id: userid }, (!secrets) ? '-password' : undefined);
}

function create(user) {
  const result = pubnewschema.validate(user);
  if (result.error == null) {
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

function updatePassword(username, newpassword) {
  const result = pwdschema.validate(newpassword);
  if (result.error == null) {
    return users.update({ username: username }, { $set: { password: newpassword } })
  } else {
    return Promise.reject(result.error);
  }
}



module.exports = {
  schema,
  create,
  update,
  getAll,
  getByUsernameOrEmail,
  getById,
  updatePassword
};
