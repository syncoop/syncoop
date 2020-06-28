const Joi = require('@hapi/joi').extend(require('@hapi/joi-date')).extend(require('./joi-objectid'));
const db = require('./connection');

const schema = Joi.object().keys({
  name: Joi.string().required(),
  filetype: Joi.string().valid('pdf').required(),
  category: Joi.string(),
  condo: Joi.objectId().mongoid().required(),
  foruser: Joi.objectId().mongoid()
});

const documents = db.get('documents');

function getById(condoid, docid) {
  return documents.findOne({ condo: condoid, _id: docid});
}

function create(docid, doc) {
  const result = schema.validate(doc);
  if (result.error == null) {
      doc._id = docid;
      doc.created = new Date();
      return documents.insert(doc);
  } else {
      return Promise.reject(result.error);
  }
}

function getAll(condoid, userid) {
  // For year filter: { '$expr': { '$eq': [{ '$year': '$created' }, year] } }
  return documents.find({ $or: [ { 'condo': condoid, 'foruser': undefined }, { 'condo': condoid, 'foruser': userid } ] });
}

function removeById(condoid, docid) {
  return documents.remove({ condo: condoid, _id: docid });
}

module.exports = {
  schema,
  create,
  getById,
  getAll,
  removeById
};
