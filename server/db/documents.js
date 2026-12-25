import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  name: Joi.string().required(),
  filetype: Joi.string().valid('pdf', 'jpg', 'docx', 'xlsx', 'odt', 'ods').required(),
  category: Joi.string(),
  condo: Joi.objectId().mongoid().required(),
  // The managers and only these users can see the document, or every co-owner without it
  uploaded: Joi.boolean(), // Added by a manager, who can change who sees it
  forusers: Joi.array().items(Joi.objectId().mongoid())
});

const documents = db.get('documents');

/** The reader is the user who asks for the documents: { userid, manager } */
function getReaderFilter({ userid, manager }) {
  return manager ? {} : { $or: [{ forusers: { $exists: false } }, { forusers: userid }] };
}

function getById(condoid, docid, reader) {
  return documents.findOne({ condo: condoid, _id: docid, ...getReaderFilter(reader) });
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

function getAll(condoid, reader) {
  // For year filter: { '$expr': { '$eq': [{ '$year': '$created' }, year] } }
  return documents.find({ condo: condoid, ...getReaderFilter(reader) });
}

async function update(condoid, docid, values, forusers) {
  Joi.assert(values, schema.fork(['condo', 'filetype'], (field) => field.optional()));
  return documents.update({ condo: condoid, _id: docid, uploaded: true }, forusers ? { $set: { ...values, forusers } } : { $set: values, $unset: { forusers: '' } });
}

function removeById(condoid, docid) {
  return documents.remove({ condo: condoid, _id: docid });
}

export {
  schema,
  create,
  update,
  getById,
  getAll,
  removeById
};
