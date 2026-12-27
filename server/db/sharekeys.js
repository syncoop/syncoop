import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

/** Shares used for some charges only, such as the ones of a lift: of the estates of a condominium, or of the properties of an SCI. */
const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  label: Joi.string().trim().max(200).required(),
  building: Joi.objectId().mongoid(), // Building of an SCI: the key follows its properties by itself
  shares: Joi.array().items(Joi.object().keys({
    item: Joi.objectId().mongoid().required(),
    value: Joi.number().greater(0).required()
  })).unique('item', { ignoreUndefined: true }).min(1).required()
});

const sharekeys = db.get('sharekeys');
sharekeys.createIndex({ condo: 1 });

function getAll(condoid) {
  return sharekeys.find({ condo: condoid }, { sort: { label: 1 } });
}

function getById(condoid, keyid) {
  return sharekeys.findOne({ condo: condoid, _id: keyid });
}

function create(key) {
  Joi.assert(key, schema);
  return sharekeys.insert(key);
}

function update(condoid, keyid, key) {
  Joi.assert(key, schema);
  return sharekeys.update({ condo: condoid, _id: keyid }, { $set: key });
}

function removeById(condoid, keyid) {
  return sharekeys.remove({ condo: condoid, _id: keyid });
}

export {
  schema,
  create,
  getAll,
  getById,
  update,
  removeById
};
