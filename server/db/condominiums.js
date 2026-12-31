import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  name: Joi.string().required(),
  type: Joi.string().valid('condominium', 'sci'), // Without type, it is a condominium
  hoa: Joi.objectId().mongoid(),
  region: Joi.string(),
  invoiceReviews: Joi.boolean().strict(),
  ownerBroadcasts: Joi.boolean().strict(),
  shareTotal: Joi.number().positive().strict(),
  simplified: Joi.boolean(), // Accounts of a small condominium
  privatebalances: Joi.boolean(), // A co-owner does not see what the others owe
  registration: Joi.string(), // Number in the national register
  siren: Joi.string(), // Of the condominium itself
  company: Joi.object(), // Of an SCI, checked with its own model
  unit_surface: Joi.string().valid('meter', 'feet'),
  unit_money: Joi.string().valid('euro', 'dollar')
});

const condominiums = db.get('condominiums');
condominiums.createIndex({ hoa: 1 });

function getById(condoid) {
  return condominiums.findOne({ _id: condoid});
}

function create(hoaid, condo) {
  condo.hoa = hoaid;
  const result = schema.validate(condo);
  if (result.error == null) {
      condo.created = new Date();
      return condominiums.insert(condo);
  } else {
      return Promise.reject(result.error);
  }
}

function update(condoid, condo) {
  delete condo._id;
  delete condo.created;
  delete condo.refs;
  delete condo.archived;
  delete condo.shareTotal;
  delete condo.simplified; // Only when it is allowed
  delete condo.privatebalances;
  // Checked by their own action
  delete condo.registration;
  delete condo.siren;
  // Its accounts and data depend on it
  delete condo.type;
  delete condo.company;
  const result = schema.validate(condo);
  if (result.error == null) {
    return condominiums.update({ _id: condoid }, { $set: condo }).then((newcondo) => {
      return newcondo;
    });
  } else {
      return Promise.reject(result.error);
  }
}

export function updateManagerName(condoid, associate, name) {
  return condominiums.update({ _id: condoid, 'company.managerAssociate': associate }, { $set: { 'company.manager': name } });
}

function setCompany(condoid, name, company) {
  return condominiums.update({ _id: condoid, type: 'sci' }, { $set: { name, company } });
}

function getAllByType(type) {
  return condominiums.find({ type });
}

/** The books and the documents have to stay available for years. */
function setArchived(condoid, archived) {
  return condominiums.update({ _id: condoid }, archived ? { $set: { archived } } : { $unset: { archived: '' } });
}

function setSimplified(condoid, simplified) {
  return condominiums.update({ _id: condoid }, { $set: { simplified } });
}

function setPrivateBalances(condoid, privatebalances) {
  return condominiums.update({ _id: condoid }, { $set: { privatebalances } });
}

function setRegistration(condoid, values) {
  const known = Object.entries(values).filter(([, value]) => value);
  const missing = Object.keys(values).filter((key) => !values[key]);
  return condominiums.update({ _id: condoid }, {
    ...(known.length > 0 && { $set: Object.fromEntries(known) }), ...(missing.length > 0 && { $unset: Object.fromEntries(missing.map((key) => [key, ''])) })
  });
}

function removeById(condoid) {
  return condominiums.remove({ _id: condoid });
}

function getAllByHOA(hoaid) {
  return condominiums.find({ hoa: hoaid});
}

export {
  schema,
  create,
  getById,
  getAllByHOA,
  getAllByType,
  setCompany,
  setArchived,
  setSimplified,
  setPrivateBalances,
  setRegistration,
  update,
  removeById
};
