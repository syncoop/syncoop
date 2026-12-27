import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  user: Joi.objectId().mongoid(),
  condo: Joi.objectId().mongoid(),
  hoa: Joi.objectId().mongoid(),
  created: Joi.date().required(),
  action: Joi.string().required(),
  objecttype: Joi.string().required(),
  objectid: Joi.objectId().mongoid().required(),
  previous: Joi.object().unknown() // What was replaced, for the drafts of the accounts
});

const tracks = db.get('tracks');
tracks.createIndex({ condo: 1, created: -1 });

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
  return tracks.find({ hoa: hoaid, condo: condoid }, { limit: limit, sort: { created: -1 } });
}

function removeById(trackid) {
  return tracks.remove({ _id: trackid });
}

export {
  schema,
  create,
  getById,
  getAll,
  removeById
};
