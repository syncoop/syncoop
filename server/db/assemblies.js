import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db, { id } from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const stateschema = Joi.string().required().valid('draft', 'published', 'opened', 'canceled', 'failed', 'closed');
const itemstateschema = Joi.string().required().valid('opened', 'notapplicable');
const agendaitemschema = Joi.object().keys({
  level: Joi.number().required(), // Determine the section 1.1.1., 2.2., 1. etc...
  label: Joi.string().required(),
  description: Joi.string().required(),
  majority: Joi.string().required().valid('none', 'simple', 'absolute', 'double'),
  state: itemstateschema,
  mention: Joi.string().allow('')
});
// Once the assembly is published, its agenda cannot change anymore: an item can only be commented or withdrawn
const agendanoteschema = Joi.object().keys({
  state: itemstateschema.optional(),
  mention: Joi.string().allow('')
}).min(1);
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  type: Joi.string().required().valid('ordinary', 'extraordinary'),
  date: Joi.date().required()
});
const voteschema = Joi.string().required().valid('skipped', 'refused', 'voted');
// One participant by owner, whatever the number of their estates
const participantsschema = Joi.array().items(Joi.object().keys({
  owner: Joi.objectId().mongoid().required(),
  estates: Joi.array().items(Joi.objectId().mongoid()).required(),
  fraction: Joi.number().min(0).required(), // Sum of the fractions of the estates
  weight: Joi.number().min(0).required(), // Number of votes: the fraction, unless the law reduces it
  code: Joi.string().required(),
  procuration: Joi.objectId().mongoid(),
  attend: Joi.boolean(),
  confirmed: Joi.array().items(Joi.objectId().mongoid()), // Agenda items whose vote cannot change anymore
  votes: Joi.object().pattern(Joi.string().hex().length(24), voteschema).required() // By agenda item
}));
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  created: Joi.date().required(),
  exercice: Joi.number().required(),
  state: stateschema,
  region: Joi.string().required(), // Its law gives the voting rules
  totalweight: Joi.number().min(0).required(), // Of all the estates, with the ones without owner
  participants: participantsschema.required(),
  // An item ended by a second vote keeps its votes, and is followed by the item of the second vote
  agenda: Joi.array().items(agendaitemschema.keys({
    _id: Joi.objectId().mongoid().required(),
    ended: Joi.boolean(),
    secondof: Joi.objectId().mongoid()
  }))
});

const assemblies = db.get('assemblies');

/** Most recent first */
function getAllByCondo(condoid, type = undefined, limit = 0) {
  const filters = { condo: condoid };
  if (type) {
    filters.type = type;
  }
  return assemblies.find(filters, { sort: { date: -1 }, limit });
}

function getById(condoid, assid) {
  return assemblies.findOne({ condo: condoid, _id: assid });
}

function getByParticipant(condoid, assid, code) {
  return assemblies.findOne({ condo: condoid, _id: assid, 'participants.code': code });
}

async function create(assembly) {
  Joi.assert(assembly, schema);
  return assemblies.insert(assembly);
}

async function createAgendaItem(condoid, assid, agendaitem) {
  Joi.assert(agendaitem, agendaitemschema);
  const item = { ...agendaitem, _id: id() };
  const res = await assemblies.update({ condo: condoid, _id: assid, state: 'draft' }, { $push: { agenda: item } });
  return res.matched ? item._id : undefined;
}

async function update(condoid, assid, assembly, states) {
  Joi.assert(assembly, pubschema);
  return assemblies.update({ condo: condoid, _id: assid, state: { $in: states } }, { $set: assembly });
}

/** The state only changes if the assembly is still the given one, so nothing recorded in the meantime is lost. */
async function updateState(assembly, state, { participants, ...values } = {}) {
  Joi.assert(state, stateschema);
  const query = { condo: assembly.condo, _id: assembly._id, state: assembly.state };
  const changes = { ...values, state };
  if (participants) {
    Joi.assert(participants, participantsschema);
    query.participants = assembly.participants;
    changes.participants = participants;
  }
  return assemblies.update(query, { $set: changes });
}

/** Only if no vote was recorded in the meantime: the result of the first vote is the reason of the second one. */
async function startSecondVote(assembly, agenda) {
  Joi.assert(agenda, schema.extract('agenda'));
  const { condo, _id, participants, agenda: previous } = assembly;
  return assemblies.update({ condo, _id, state: 'opened', participants, agenda: previous }, { $set: { agenda } });
}

/** Only one generation of the minutes at a time, a failed one is forgotten after a few minutes. */
function startMinutes(condoid, assid, bureau) {
  return assemblies.update({
    condo: condoid, _id: assid, state: 'closed', minutes: null, $or: [{ generating: null }, { generating: { $lt: new Date(Date.now() - 3 * 60000) } }]
  }, { $set: { bureau, generating: new Date() } });
}

function endMinutes(condoid, assid, docid = undefined) {
  return assemblies.update({ condo: condoid, _id: assid }, { $unset: { generating: '' }, ...(docid && { $set: { minutes: docid } }) });
}

function unsetMinutes(condoid, docid) {
  return assemblies.update({ condo: condoid, minutes: docid }, { $unset: { minutes: '' } });
}

/** Until the participant confirmed some votes. */
function updateParticipantAttendance(condoid, assid, code, { attend, procuration }, resetvotes) {
  const set = { 'participants.$.attend': attend };
  const changes = { $set: set };
  if (procuration) {
    set['participants.$.procuration'] = procuration;
  } else {
    changes.$unset = { 'participants.$.procuration': '' };
  }
  if (resetvotes) {
    set['participants.$.votes'] = {};
  }
  return assemblies.update({
    condo: condoid, _id: assid, state: { $in: ['published', 'opened'] }, participants: { $elemMatch: { code, 'confirmed.0': { $exists: false } } }
  }, changes);
}

/** The confirmed votes cannot change anymore. */
function confirmParticipantVotes(condoid, assid, code, agendaitemids) {
  return assemblies.update({
    condo: condoid, _id: assid, state: 'opened', 'participants.code': code
  }, { $addToSet: { 'participants.$.confirmed': { $each: agendaitemids } } });
}

/** Record or replace a vote, or remove it without value. */
async function updateParticipantAgendaItemVote(condoid, assid, code, agendaitemid, vote = undefined) {
  if (vote !== undefined) {
    Joi.assert(vote, voteschema);
  }
  const field = 'participants.$[participant].votes.' + agendaitemid;
  return assemblies.update({
    condo: condoid,
    _id: assid,
    state: 'opened',
    agenda: { $elemMatch: { _id: agendaitemid, state: 'opened', majority: { $ne: 'none' }, ended: { $ne: true } } },
    participants: { $elemMatch: { code, confirmed: { $ne: agendaitemid } } }
  }, (vote !== undefined) ? { $set: { [field]: vote } } : { $unset: { [field]: '' } }, {
    arrayFilters: [{ 'participant.code': code, 'participant.confirmed': { $ne: agendaitemid } }]
  });
}

/** The whole item can change on a draft, then only its mention and state. */
async function updateAgendaItem(condoid, assid, agendaitemid, agendaitem, isDraft) {
  Joi.assert(agendaitem, isDraft ? agendaitemschema : agendanoteschema);
  const states = isDraft ? ['draft'] : ['published', 'opened'];
  // The result of an ended item is final
  const query = { _id: agendaitemid, ...(agendaitem.state && { ended: { $ne: true } }) };
  return assemblies.update(
    { condo: condoid, _id: assid, state: { $in: states }, agenda: { $elemMatch: query } },
    { $set: Object.fromEntries(Object.entries(agendaitem).map(([key, value]) => ['agenda.$.' + key, value])) }
  );
}

function removeById(condoid, assid, states) {
  return assemblies.remove({ condo: condoid, _id: assid, state: { $in: states } });
}

function removeAgendaItem(condoid, assid, agendaitemid) {
  return assemblies.update({ condo: condoid, _id: assid, state: 'draft' }, { $pull: { agenda: { _id: agendaitemid } } });
}

export {
  schema,
  create,
  createAgendaItem,
  getAllByCondo,
  getById,
  getByParticipant,
  updateState,
  startSecondVote,
  startMinutes,
  endMinutes,
  unsetMinutes,
  updateParticipantAttendance,
  updateParticipantAgendaItemVote,
  confirmParticipantVotes,
  update,
  updateAgendaItem,
  removeById,
  removeAgendaItem
};
