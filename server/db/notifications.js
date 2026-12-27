import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  title: Joi.string().required(),
  description: Joi.string().required(),
  user: Joi.objectId().mongoid().required(),
  condo: Joi.objectId().mongoid(),
  created: Joi.date().required(),
  read: Joi.boolean(),
  icon: Joi.string(),
  category: Joi.string(),
  label: Joi.string(),
  route: Joi.string()
});

const notifications = db.get('notifications');
notifications.createIndex({ user: 1, created: -1 });

function getById(userid, notifid) {
  return notifications.findOne({ _id: notifid, user: userid});
}

function create(notif) {
  let result;
  if (Array.isArray(notif)) {
    result = Joi.array().items(schema).validate(notif);
  } else {
    result = schema.validate(notif);
  }
  if (result.error == null) {
    return notifications.insert(notif);
  } else {
    return Promise.reject(result.error);
  }
}

function getAll(userid, condoid, readIncluded, limit) {
  const filter = { user: userid };
  if (condoid) {
    filter.condo = condoid;
  }
  if (!readIncluded) {
    filter.read = false;
  }

  return notifications.find(filter, { limit: limit, sort: { created: -1 } });
}

function removeById(userid, notifid) {
  return notifications.remove({ user: userid, _id: notifid });
}

function markAsRead(userid, notifid) {
  return notifications.update({ user: userid, _id: notifid }, { '$set': { read: true } });
}

/** All the ones of a user, or only about a condominium. */
function markAllAsRead(userid, condoid) {
  return notifications.updateAll({ user: userid, read: false, ...(condoid && { condo: condoid }) }, { $set: { read: true } });
}

export {
  schema,
  create,
  getById,
  getAll,
  removeById,
  markAsRead,
  markAllAsRead
};
