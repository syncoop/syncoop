const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');

const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  firstdate: Joi.date().required(),
  category: Joi.objectId().mongoid(),
  note: Joi.string()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  lastupdate: Joi.date().required()
});

const expenses = db.get('expenses');
