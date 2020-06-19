const Joi = require('@hapi/joi').extend(require('@hapi/joi-date'));
const db = require('./connection');
const models = require('./models');
const config = require('../config')
const bcrypt = require('bcrypt');

const users = db.get('users');

const pwdschema = Joi.string().required().min(4);
const pubschema = Joi.object().keys({
  username: Joi.string().alphanum().min(3).max(30).required(),
  contact: models.contact.fork(['email'], (s) => s.required())
});
const pubnewschema = pubschema.keys({
  password: pwdschema
});
const schema = pubnewschema.keys({
  created: Joi.date().required(),
  state: Joi.string().valid('active', 'unconfirmed', 'blocked').required()
});

users.createIndex('username', { unique: true });
users.createIndex('contact.email', { unique: true });

function getAll() {
  return users.find({}, '-password');
}

function getByUsernameOrEmail(username) {
  // This is safe because @ character is not allowed on username
  return users.findOne({ $or: [ { username: username }, { contact: { email: username } } ] }, '-password');
}

function getById(userid) {
  return users.findOne({ _id: userid }, '-password');
}

function confirmEmail(user) {
  if (config.mail.enabled) {
    // TODO: Send confirmation email here
    user.state = 'unconfirmed';
  } else {
    user.state = 'active';
  }
}

function create(user) {
  const result = pubnewschema.validate(user);
  if (result.error == null) {
    user.username = user.username.toLowerCase();
    user.contact.email = user.contact.email.toLowerCase();
    user.contact.address = {};
    user.salt = bcrypt.genSaltSync(10);
    user.password = hashPassword(user.password, user.salt);
    confirmEmail(user);
    user.created = new Date();
    return users.insert(user);
  } else {
    return Promise.reject(result.error);
  }
}

function sanitizeInput(user) {
  delete user._id;
  delete user.state;
  delete user.created;
  delete user.salt;
}

function update (username, user) {
  if (username !== user.username) {
    return Promise.reject("Unauthorized.");
  }
  sanitizeInput(user);
  const result = pubschema.validate(user);
  if (result.error == null) {
    return users.update({ username: username }, { $set: user }).then((newuser) => {
      confirmEmail(newuser);
      return newuser;
    });
  } else {
    return Promise.reject(result.error);
  }
}

function hashPassword(password, salt) {
  return bcrypt.hashSync(password, salt);
}

function authenticate(username, password) {
  return users.findOne({ $and: [ { state: 'active' }, { $or: [ { username: username }, { contact: { email: username } } ] } ]}).then((user) => {
    if (!user || user.password !== hashPassword(password, user.salt)) return undefined;
    return user;
  });
}

function changePassword(username, password, newpassword) {
  const result = pwdschema.validate(newpassword);
  if (result.error == null) {
    return users.findOne({ state: 'active', username: username }).then((user) => {
      if (!user || user.password !== hashPassword(password, user.salt)) return false;
        return users.update({ username: username }, { $set: { password: hashPassword(newpassword, user.salt) } }).then(() => {
          return true;
        });
    });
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
  hashPassword,
  authenticate,
  changePassword
};
