import Joi from 'joi';
import db from './connection.js';
import * as models from './models.js';

const guests = db.get('guests');

const schema = Joi.object().keys({
  contact: models.contact.required(),
  invitcode: Joi.string()
});

function getById(guestid) {
  return guests.findOne({ _id: guestid }, { projection: { invitcode: 0 } });
}

function getByIds(guestids) {
  return guests.find({ _id: { $in: guestids } }, { projection: { invitcode: 0 } });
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

export {
  schema,
  create,
  update,
  getById,
  getByIds
};
