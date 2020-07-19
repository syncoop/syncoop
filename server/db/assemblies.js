const Joi = require('@hapi/joi').extend(require('@hapi/joi-date')).extend(require('./joi-objectid'));
const db = require('./connection');

const stateschema = Joi.string().required().valid('draft', 'published', 'open', 'failed', 'closed');
const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  exercice: Joi.number().required(),
  label: Joi.string().required(),
  type: Joi.string().required().valid('ordinary', 'extraordinary'),
  created: Joi.date().format('YYYY-MM-DD').utc().required(),
  date: Joi.date().format('YYYY-MM-DD').utc().required(),
  state: stateschema,
  participants: Joi.array().items(Joi.object().keys({
    owner: Joi.objectId().mongoid().required(),
    procuration: Joi.objectId().mongoid(),
    attend: Joi.boolean()
  })),
  agenda: Joi.array().items(Joi.object().keys({
    level: Joi.number().required(), // Determine the section 1.1.1., 2.2., 1. etc...
    label: Joi.string().required(),
    description: Joi.string().required(),
    majority: Joi.string().required().valid('none', 'simple', 'absolute'),
    state: Joi.string().required('open', 'notapplicable', 'refused', 'voted'),
    votes: Joi.array().items(Joi.object().keys({
      owner: Joi.objectId().mongoid().required(),
      vote: Joi.string().required().valid('skipped', 'refused', 'voted')
    })),
    mention: Joi.string()
  }))
});

const assemblies = db.get('assemblies');

function getAllByCondo(condoid) {
  return assemblies.find({ condo: condoid });
}

function getById(condoid, assid, withRefs = false) {
  return assemblies.findOne({ condo: condoid, _id: assid });
}

function create(assembly) {
  const result = schema.validate(assembly);
  if (result.error == null) {
      return assemblies.insert(assembly);
  } else {
      return Promise.reject(result.error);
  }
}

function updateState(condoid, assid, state) {
  const result = stateschema.validate(state);
  if (result.error == null) {
    return assemblies.update({ condo: condoid, _id: assid }, { $set: { state: state } }).then((newass) => {
      return newass;
    });
  } else {
      return Promise.reject(result.error);
  }
}

module.exports = {
  schema,
  create,
  getAllByCondo,
  getById,
  updateState
};
