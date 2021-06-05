const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');

const schema = Joi.object().keys({
  code: Joi.string().required(),
  region: Joi.string().required(),
  label: Joi.string().required(),
  recommended: Joi.boolean().required()
});

const expenses = db.get('expensecategories');

expenses.createIndex( { 'code', 'region' }, { unique: true });
