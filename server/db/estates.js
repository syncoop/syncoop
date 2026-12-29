import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  estateset: Joi.objectId().mongoid(),
  type: Joi.string().valid('appartment', 'cellar', 'parking_space', 'attic', 'garden'),
  num: Joi.number().required(),
  area: Joi.number().required(),
  fraction: Joi.number().required(),
  resident: Joi.number().integer().min(0).required(),
  owners: Joi.array().items(Joi.object().keys({
    fromDate: Joi.date().required(),
    toDate: Joi.date(),
    guest: Joi.objectId().mongoid(),
    user: Joi.objectId().mongoid(),
    joint: Joi.array().items(Joi.object().keys({ guest: Joi.objectId().mongoid(), user: Joi.objectId().mongoid() }).xor('guest', 'user')), // The other ones of a joint ownership
    mandated: Joi.boolean(), // This owner was designated as their common representative
    separated: Joi.boolean(), // The accounts were separated with the sale
    account: Joi.objectId().mongoid() // Own account of the seller
  }).xor('guest', 'user'))
});

const sharesschema = Joi.object().keys({
  area: Joi.number().min(0),
  fraction: Joi.number().min(0),
  resident: Joi.number().integer().min(0)
}).min(1);

const estates = db.get('estates');
estates.createIndex({ condo: 1, estateset: 1 });
estates.createIndex({ 'owners.user': 1 });
estates.createIndex({ 'owners.joint.user': 1 });

/** Throw an error if the values are invalid. */
function validateInitialEstates(rows, count) {
  const initial = sharesschema.keys({ type: schema.extract('type') }).min(0);
  Joi.assert(rows, Joi.array().length(count).items(initial).strict());
}

function validateShares(shares) {
  Joi.assert(shares, sharesschema);
}

function updateShares(condoid, estateid, shares) {
  return estates.update({ condo: condoid, _id: estateid }, { $set: shares });
}

function getAllByCondo(condoid) {
  return estates.find({ condo: condoid });
}

function getAllByEstateset(condoid, estatesetid) {
  return estates.find({ condo: condoid, estateset: estatesetid });
}

function getFractionTotal(condoid) {
  return estates.aggregate({ $group: { condo: condoid, total: { $sum: 'fraction' } } }).then((res) => {
    return res.total;
  });
}

function getById(condoid, estateid) {
  return estates.findOne({ condo: condoid, _id: estateid });
}

function create(estate) {
  const result = schema.validate(estate);
  if (result.error == null) {
      return estates.insert(estate);
  } else {
      return Promise.reject(result.error);
  }
}

function update(condoid, estateid, estate, clearSet = false) {
  const result = schema.validate(estate);
  if (result.error == null) {
    return estates.update({ condo: condoid, _id: estateid }, { $set: estate, ...(clearSet && { $unset: { estateset: '' } }) });
  } else {
      return Promise.reject(result.error);
  }
}

function removeById(condoid, estateid) {
  return estates.remove({ condo: condoid, _id: estateid });
}

function getCurrentlyOwnedEstates(userid, condoid) {
  const now = new Date();
  // The conditions must be on the same owner: the estate keeps its past ones
  const criterias = {
    owners: { $elemMatch: { $and: [{ $or: [{ user: userid }, { 'joint.user': userid }] }, { $or: [{ toDate: null }, { toDate: { $gte: now } }] }], fromDate: { $lte: now } } }
  };
  if (condoid) {
    criterias.condo = condoid;
  }
  return estates.find(criterias);
}

function setOwners(condoid, estateid, owners) {
  return estates.update({ condo: condoid, _id: estateid }, { $set: { owners } });
}

/** Current and past owners are both known by the condominium. */
function hasOwner(condoid, ownertype, ownerid) {
  return estates.findOne({ condo: condoid, $or: [{ ['owners.' + ownertype]: ownerid }, { ['owners.joint.' + ownertype]: ownerid }] }).then((estate) => estate !== null);
}

/** The previous owners leave the day the new one comes. */
function changeOwner(condoid, estateid, owner) {
  return estates.update({ condo: condoid, _id: estateid, 'owners.toDate': null }, {
    '$set': {
      'owners.$.toDate': owner.fromDate
    }
  }).then(() =>
    estates.update({ condo: condoid, _id: estateid }, {
        '$push': {
          owners: owner
        }
      }
    )
  );
}

export {
  setOwners,
  schema,
  create,
  getAllByCondo,
  getAllByEstateset,
  getById,
  update,
  updateShares,
  validateInitialEstates,
  validateShares,
  removeById,
  getCurrentlyOwnedEstates,
  hasOwner,
  changeOwner
};
