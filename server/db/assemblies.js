const Joi = require('joi').extend(require('./joi-objectid'));
const monk = require('monk');
const db = require('./connection');
const models = require('./models');

const stateschema = Joi.string().required().valid('draft', 'published', 'opened', 'canceled', 'failed', 'closed');
const agendaitemschema = Joi.object().keys({
  level: Joi.number().required(), // Determine the section 1.1.1., 2.2., 1. etc...
  label: Joi.string().required(),
  description: Joi.string().required(),
  majority: Joi.string().required().valid('none', 'simple', 'absolute'),
  state: Joi.string().required('opened', 'notapplicable', 'refused', 'voted'),
  mention: Joi.string()
});
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  type: Joi.string().required().valid('ordinary', 'extraordinary'),
  date: Joi.date().required()
});
const voteschema = Joi.string().required().valid('skipped', 'refused', 'voted');
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  created: Joi.date().required(),
  exercice: Joi.number().required(),
  state: stateschema,
  participants: Joi.array().items(Joi.object().keys({
    owner: Joi.objectId().mongoid().required(),
    estate: Joi.objectId().mongoid().required(),
    code: Joi.string().required(),
    procuration: Joi.objectId().mongoid(),
    attend: Joi.boolean(),
    voted: Joi.boolean(),
    votes: Joi.array().items(Joi.object().keys({
      agendaitem: Joi.objectId().mongoid().required(),
      vote: voteschema
    }))
  })),
  agenda: Joi.array().items(agendaitemschema)
});

const assemblies = db.get('assemblies');

function getAllByCondo(condoid) {
  return assemblies.find({ condo: condoid });
}

function getById(condoid, assid) {
  return assemblies.findOne({ condo: condoid, _id: assid });
}

function getByParticipant(condoid, assid, code) {
  return assemblies.findOne({ condo: condoid, _id: assid, 'participants.code': code });
}

function create(assembly) {
  const result = schema.validate(assembly);
  if (result.error == null) {
      return assemblies.insert(assembly);
  } else {
      return Promise.reject(result.error);
  }
}

function createAgendaItem(condoid, assid, agendaitem) {
  const result = agendaitemschema.validate(agendaitem);
  if(result.error == null) {
    agendaitem._id = monk.id();
    return assemblies.update({ condo: condoid, _id: assid }, { $push: { agenda: agendaitem } }).then(() => {
      return agendaitem._id;
    });
  } else {
    return Promise.reject(result.error);
  }
}

function update (condoid, assid, assembly) {
  const result = pubschema.validate(assembly);
  if (result.error == null) {
    return assemblies.update({ condo: condoid, _id: assid }, { $set: assembly });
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

function updateParticipantProcuration(condoid, assid, code, procurationid) {
  return assemblies.update({ condo: condoid, _id: assid, 'participants.code': code }, { $set: { 'participants.$.procuration': procurationid } });
}

function updateParticipantAttend(condoid, assid, code, attend = true) {
  return assemblies.update({ condo: condoid, _id: assid, 'participants.code': code }, { $set: { 'participants.$.attend': attend } });
}

function updateParticipantVote(condoid, assid, code, voted) {
  return assemblies.update({ condo: condoid, _id: assid, state: 'opened', 'participants.code': code }, { $set: { 'participants.$.voted': voted } });
}

function updateParticipantAgendaItemVote(condoid, assid, code, agendaitemid, vote) {
  const result = voteschema.validate(vote);
  if (result.error == null) {
    return assemblies.update({ condo: condoid, _id: assid, state: 'opened', 'participants.code': code }, { $push: { 'participants.$.votes': { agendaitem: agendaitemid, vote: vote } } });
  } else {
    return Promise.reject(result.error);
  }
}

function updateAgendaItem (condoid, assid, agendaitemid, agendaitem) {
  const result = agendaitemschema.validate(agendaitem);
  if (result.error == null) {
    return assemblies.update({ condo: condoid, _id: assid, 'agenda._id': agendaitemid }, { $set: models.mongoflatten(agendaitem, 'agenda.$') });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(condoid, assid) {
  return assemblies.remove({ condo: condoid, _id: assid });
}

function removeAgendaItem (condoid, assid, agendaitemid) {
    return assemblies.update({ condo: condoid, _id: assid }, { $pull: { agenda: { _id: agendaitemid} } });
}

module.exports = {
  schema,
  create,
  createAgendaItem,
  getAllByCondo,
  getById,
  getByParticipant,
  updateState,
  updateParticipantProcuration,
  updateParticipantAttend,
  updateParticipantVote,
  updateParticipantAgendaItemVote,
  update,
  updateAgendaItem,
  removeById,
  removeAgendaItem
};
