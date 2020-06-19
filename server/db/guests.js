const Joi = require('@hapi/joi');
const db = require('./connection');
const models = require('./models');
const bcrypt = require('bcrypt');

const users = db.get('users');

const schema = Joi.object().keys({
  contact: models.contact,
  invitcode: Joi.string()
});

function getAll() {
  return users.find({}, '-password');
}

function getByUsernameOrEmail(username) {
  // This is safe because @ character is not allowed on username
  return users.findOne({ $or: [ { username: username }, { contact: { email: username } } ] }, '-password');
}

function create(user) {
  const result = schema.validate(user);
  if (result.error == null) {
    user.username = user.username.toLowerCase();
    user.email = user.email.toLowerCase();
    user.salt = bcrypt.genSaltSync(10);
    user.password = hashPassword(user.password, user.salt);
    user.created = new Date();
    return users.insert(user);
  } else {
    return Promise.reject(result.error);
  }
}

function update (username, user) {
  delete user._id;
  delete user.password;
  delete user.username;
  return users.update({ username: username }, { $set: user });
}

function hashPassword(password, salt) {
  return bcrypt.hashSync(password, salt);
}

function authenticate(username, password) {
  return users.findOne({ $or: [ { username: username }, { contact: { email: username } } ] }).then((user) => {
    return (user.password === hashPassword(password, user.salt));
  });
}

module.exports = {
  schema,
  create,
  update,
  getAll,
  getByUsernameOrEmail,
  hashPassword,
  authenticate
};
