const Joi = require('@hapi/joi');
const db = require('./connection');
const models = require('./models');

const guests = db.get('guests');

const schema = Joi.object().keys({
  contact: models.contact,
  invitcode: Joi.string()
});

function getById(guestid) {
  return guests.findOne({ _id: guestid });
}

function create(guest) {
  const result = schema.validate(guest);
  if (result.error == null) {
    return guests.insert(guest);
  } else {
    return Promise.reject(result.error);
  }
}

function update (guestid, guest) {
  const result = schema.validate(guest);
  if (result.error == null) {
    return guests.update({ _id: guestid }, { $set: guest });
  } else {
    return Promise.reject(result.error);
  }
}

module.exports = {
  schema,
  create,
  update,
  getById
};
