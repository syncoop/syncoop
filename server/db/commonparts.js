const Joi = require('@hapi/joi');
const db = require('./connection');
const addresses = require('./addresses');

// TMP TODO: utiliser ceci pour calculer les charges qui ne s'appliquent pas à tous les Copropriétaires
// pas certain de l'utilité car cela peut se résoudre via des entrées "charges" avec une possibilité de choisir les copropriétaires et fractions, dans la comptabilité
const schema = Joi.object().keys({
  condo: Joi.string().required(), // ObjectID
  estateset: Joi.string(), // ObjectID
  label: Joi.string().required(),
  description: Joi.string(),
  customfractions: Joi.boolean(),
  fractions: Joi.array.items(Joi.object.keys({
    lot: Joi.string().required(),
    fraction: Joi.number().required()
  }))
});

const commonparts = db.get('commonparts');

function getAllByCondo(condoid) {
  return commonparts.find({ condo: condoid });
}

function getAllByEstateSet(condoid, estatesetid) {
  return commonparts.find({ condo: condoid, estateset: estatesetid });
}

function getById(cpid) {
  return commonparts.find({ _id: cpid });
}

function create(commonpart) {
  const result = Joi.validate(commonpart, schema);
  if (result.error == null) {
      return commonparts.insert(commonpart);
  } else {
      return Promise.reject(result.error);
  }
}

module.exports = {
  schema,
  create,
  getAllByCondo,
  getAllByEstateSet,
  getById
};
