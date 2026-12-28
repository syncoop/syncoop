import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  name: Joi.string().required(),
  filetype: Joi.string().valid('pdf', 'jpg', 'docx', 'xlsx', 'odt', 'ods').required(),
  category: Joi.string(),
  tags: Joi.array().max(20).items(Joi.string().max(60)),
  effective: Joi.string().isoDate().allow(null),
  condo: Joi.objectId().mongoid().required(),
  // The managers and only these users can see the document, or every co-owner without it
  signed: Joi.date(), // Replaced by its signed version
  uploaded: Joi.boolean(), // Added by a manager, who can change who sees it
  forusers: Joi.array().items(Joi.objectId().mongoid())
});

const documents = db.get('documents');
documents.createIndex({ condo: 1 });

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

/** Only the guide for managers needs to know which reference files exist. */
export function getReferenceTags(condo, tags) {
  const filters = [{ tags: { $in: tags } }];
  if (tags.includes('condominium_rules')) filters.push({ tags: { $exists: false }, category: 'condominium_rules' });
  return documents.find({ condo, $or: filters }, { projection: { tags: 1, category: 1 } })
    .then(files => new Set(files.flatMap(file => file.tags ?? [file.category])));
}

function getAll(condoid, reader) {
  // For year filter: { '$expr': { '$eq': [{ '$year': '$created' }, year] } }
  return documents.find({ condo: condoid, ...getReaderFilter(reader) });
}

async function update(condoid, docid, values, forusers) {
  Joi.assert(values, schema.fork(['condo', 'filetype'], (field) => field.optional()));
  return documents.update({ condo: condoid, _id: docid, uploaded: true }, forusers ? { $set: { ...values, forusers } } : { $set: values, $unset: { forusers: '' } });
}

function setSigned(condoid, docid) {
  return documents.update({ condo: condoid, _id: docid }, { $set: { signed: new Date() } });
}

function removeById(condoid, docid) {
  return documents.remove({ condo: condoid, _id: docid });
}

export {
  schema,
  create,
  update,
  setSigned,
  getById,
  getAll,
  removeById
};
