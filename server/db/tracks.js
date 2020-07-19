const Joi = require('@hapi/joi').extend(require('@hapi/joi-date')).extend(require('./joi-objectid'));
const db = require('./connection');

const schema = Joi.object().keys({
  user: Joi.objectId().mongoid().required(),
  condo: Joi.objectId().mongoid(),
  hoa: Joi.objectId().mongoid(),
  created: Joi.date().format('YYYY-MM-DD').utc().required(),
  action: Joi.string().required(),
  objecttype: Joi.string().required(),
  objectid: Joi.objectId().mongoid().required()
});

const tracks = db.get('tracks');

function getById(trackid) {
  return tracks.findOne({ _id: trackid });
}

function create(track) {
  let result = schema.validate(track);
  if (result.error == null) {
    return tracks.insert(track);
  } else {
    return Promise.reject(result.error);
  }
}

function getAll(hoaid, condoid, limit) {
  return notifications.find({ hoa: hoaid, condo: condoid }, { limit: limit, sort: { created: -1 } });
}

function removeById(trackid) {
  return tracks.remove({ _id: trackid });
}

module.exports = {
  schema,
  create,
  getById,
  getAll,
  removeById
};
