import db from './connection.js';
import { amount, check, oid } from './sci.js';
import Joi from 'joi';

/** What the assembly voted for the current operations of a year, by account and by share key: without key, for all the estates. */
const schema = Joi.object().keys({
  condo: oid().required(),
  year: Joi.number().integer().min(2000).max(2100).required(),
  lines: Joi.array().max(500).items(Joi.object().keys({ number: oid().required(), key: oid(), amount: amount().required() })).required()
});

const votedbudgets = db.get('votedbudgets');

votedbudgets.createIndex({ condo: 1, year: 1 }, { unique: true });

function getAll(condoid) {
  return votedbudgets.find({ condo: condoid });
}

function save(condoid, year, lines) {
  const values = check({ condo: condoid, year, lines }, schema);
  return votedbudgets.update({ condo: condoid, year: values.year }, { $set: values }, { upsert: true });
}

export {
  getAll,
  save
};
