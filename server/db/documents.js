const Joi = require('@hapi/joi').extend(require('@hapi/joi-date')).extend(require('./joi-objectid'));
const db = require('./connection');
const models = require('./models');

const schema = Joi.object().keys({
  name: Joi.string().required(),
  filetype: Joi.string().valid('pdf').required(),
  category: Joi.string(),
  date: Joi.date().format('YYYY-MM-DD').utc().required(),
  condo: Joi.objectId().mongoid().required(),
  foruser: Joi.objectId().mongoid()
});

const documents = db.get('documents');

function getById(condoid, docid) {
  return documents.findOne({ condo: condoid, _id: docid});
}

function create(condoid, docid, doc) {
  doc.condo = condoid;
  if (!doc.date) {
    doc.date = new Date();
  }
  const result = schema.validate(doc);
  if (result.error == null) {
      doc._id = docid;
      return documents.insert(doc);
  } else {
      return Promise.reject(result.error);
  }
}

function getAll(condoid, userid) {
  // For year filter: { '$expr': { '$eq': [{ '$year': '$created' }, year] } }
  return documents.find({ $or: [ { 'condo': condoid, 'foruser': undefined }, { 'condo': condoid, 'foruser': userid } ] });
}

module.exports = {
  schema,
  create,
  getById,
  getAll
};
