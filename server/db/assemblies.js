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
  majority: Joi.string().required().valid('none', 'simple', 'absolute', 'double', 'unanimity'),
  profits: Joi.boolean(), // Allocation of the result of an SCI: voted by those who have the usufruct of the shares
  state: itemstateschema,
  mention: Joi.string().allow('')
});
// Once the assembly is published, its agenda cannot change anymore: an item can only be commented or withdrawn
const agendanoteschema = Joi.object().keys({
  state: itemstateschema.optional(),
  mention: Joi.string().allow(''),
  amended: Joi.boolean() // During the assembly
}).min(1);
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  type: Joi.string().required().valid('ordinary', 'extraordinary'),
  date: Joi.date().required(),
  place: Joi.string().allow('').max(500),
  consultation: Joi.string().allow('').max(1000) // How to consult the supporting documents before the assembly
});
const voteschema = Joi.string().required().valid('skipped', 'refused', 'voted');
// One participant by owner, whatever the number of their estates
const participantsschema = Joi.array().items(Joi.object().keys({
  owner: Joi.objectId().mongoid().required(),
  estates: Joi.array().items(Joi.objectId().mongoid()).required(),
  fraction: Joi.number().min(0).required(), // Sum of the fractions of the estates
  weight: Joi.number().min(0).required(), // Number of votes: the fraction, unless the law reduces it
  profitweight: Joi.number().min(0), // Number of votes for the allocation of the result, when it is not the same
  code: Joi.string().required(),
  procuration: Joi.objectId().mongoid(),
  attend: Joi.boolean(),
  left: Joi.boolean(), // During the assembly
  correspondence: Joi.string().isoDate(), // Day the form to vote by correspondence was received
  confirmed: Joi.array().items(Joi.objectId().mongoid()), // Agenda items whose vote cannot change anymore
  votes: Joi.object().pattern(Joi.string().hex().length(24), voteschema).required() // By agenda item
}));
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid().required(),
  created: Joi.date().required(),
  exercice: Joi.number().required(),
  electronic: Joi.boolean(), // Minutes without place to sign by hand
  sheet: Joi.object().keys({ electronic: Joi.boolean().required(), signed: Joi.array().items(Joi.objectId().mongoid()).required() }), // Attendance sheet signed on a screen, see signatures.js
  state: stateschema,
  region: Joi.string().required(), // Its law gives the voting rules
  accounts: Joi.objectId().mongoid().allow(null), // Closed year whose accounts are in the convening letters
  papers: Joi.array().items(Joi.objectId().mongoid()), // Supporting documents that the participants can read before the assembly
  smsdate: Joi.date(), // Last reminder by text message
  checklist: Joi.array().items(Joi.string()), // What the manager checked while preparing it
  movements: Joi.array().items(Joi.object().keys({ owner: Joi.objectId().mongoid().required(), type: Joi.string().valid('arrival', 'departure').required(), date: Joi.date().required(), agendaitem: Joi.objectId().mongoid() })),
  totalweight: Joi.number().min(0).required(), // Of all the estates, with the ones without owner
  participants: participantsschema.required(),
  // An item ended by a second vote keeps its votes, and is followed by the item of the second vote
  agenda: Joi.array().items(agendaitemschema.keys({
    _id: Joi.objectId().mongoid().required(),
    ended: Joi.boolean(),
    amended: Joi.boolean(),
    secondof: Joi.objectId().mongoid()
  }))
});

const assemblies = db.get('assemblies');
assemblies.createIndex({ condo: 1 });

const notGenerating = () => ({ $or: [{ generating: null }, { generating: { $lt: new Date(Date.now() - 3 * 60000) } }] });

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

/** Whatever its condominium: only for the representatives, who have a link to the assembly. */
function getByLink(assid) {
  return assemblies.findOne({ _id: assid });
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

/** Not once the convening letters exist, they would be wrong. */
async function update(condoid, assid, assembly, states) {
  Joi.assert(assembly, pubschema);
  return assemblies.update({ condo: condoid, _id: assid, state: { $in: states }, convocation: null, ...notGenerating() }, { $set: assembly });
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

/**
 * Only one generation of a document at a time, a failed one is forgotten after a few minutes.
 * The key is `convocation`, `attendancesheet` or `minutes`, and the previous document is the one to replace.
 */
function startDocument(condoid, assid, key, states, values, previous = null) {
  return assemblies.update({ condo: condoid, _id: assid, state: { $in: states }, [key]: previous, ...notGenerating() }, { $set: { ...values, generating: new Date() } });
}

function endDocument(condoid, assid, key, docid = undefined) {
  return assemblies.update({ condo: condoid, _id: assid }, { $unset: { generating: '' }, ...(docid && { $set: { [key]: docid } }) });
}

function unsetDocument(condoid, key, docid) {
  return assemblies.update({ condo: condoid, [key]: docid }, { $unset: { [key]: '' } });
}

function setPapers(condoid, assid, papers, states) {
  return assemblies.update({ condo: condoid, _id: assid, state: { $in: states } }, { $set: { papers } });
}

function forgetPaper(condoid, docid) {
  return assemblies.updateAll({ condo: condoid, papers: docid }, { $pull: { papers: docid } });
}

/** Until the participant confirmed some votes, except for the ones received by correspondence. The votes of the ended items are final. */
function updateParticipantAttendance({ condo, _id, agenda }, { code, votes }, { attend, ...values }, resetvotes) {
  const set = { 'participants.$.attend': attend };
  const unset = {};
  ['procuration', 'correspondence'].forEach((key) => {
    if (values[key]) {
      set['participants.$.' + key] = values[key];
    } else {
      unset['participants.$.' + key] = '';
    }
  });
  const query = {
    condo,
    _id,
    state: { $in: ['published', 'opened'] },
    participants: { $elemMatch: { code, $or: [{ 'confirmed.0': { $exists: false } }, { correspondence: { $exists: true } }] } }
  };
  if (resetvotes) {
    const ended = agenda.filter((item) => item.ended).map((item) => item._id);
    set['participants.$.votes'] = Object.fromEntries(ended.map(String).filter((key) => votes[key]).map((key) => [key, votes[key]]));
    set['participants.$.confirmed'] = [];
    // Not if another item ended in the meantime
    query.agenda = { $not: { $elemMatch: { ended: true, _id: { $nin: ended } } } };
  }
  return assemblies.update(query, { $set: set, $unset: unset });
}

/** The forms received by correspondence can be recorded before the assembly. */
const votesOpened = (code) => ({ $or: [{ state: 'opened' }, { state: 'published', participants: { $elemMatch: { code, correspondence: { $exists: true } } } }] });

/** The confirmed votes cannot change anymore. */
function confirmParticipantVotes(condoid, assid, code, agendaitemids) {
  return assemblies.update({
    condo: condoid, _id: assid, ...votesOpened(code), 'participants.code': code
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
    ...votesOpened(code),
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
  const query = { _id: agendaitemid, ...((agendaitem.state || agendaitem.amended !== undefined) && { ended: { $ne: true } }) };
  return assemblies.update(
    { condo: condoid, _id: assid, state: { $in: states }, agenda: { $elemMatch: query } },
    { $set: Object.fromEntries(Object.entries(agendaitem).map(([key, value]) => ['agenda.$.' + key, value])) }
  );
}

/** Only one of several calls at the same time changes it. */
function setSmsDate(condoid, assid, date, before) {
  return assemblies.update({ condo: condoid, _id: assid, state: 'published', $or: [{ smsdate: { $exists: false } }, { smsdate: { $lt: before } }] }, { $set: { smsdate: date } });
}

function setCheck(condoid, assid, key, done) {
  return assemblies.update({ condo: condoid, _id: assid }, done ? { $addToSet: { checklist: key } } : { $pull: { checklist: key } });
}

/** Somebody comes or leaves during the assembly, before the vote of the given item. Only when it changes something. */
function addMovement(condoid, assid, code, { owner, type, agendaitem }) {
  const isArrival = type === 'arrival';
  return assemblies.update(
    { condo: condoid, _id: assid, state: 'opened', participants: { $elemMatch: { code, ...(isArrival ? { $or: [{ left: true }, { attend: { $ne: true }, procuration: null }] } : { left: { $ne: true }, $or: [{ attend: true }, { procuration: { $ne: null } }] }) } } },
    { $push: { movements: { owner, type, date: new Date(), ...(agendaitem && { agendaitem }) } }, ...(isArrival ? { $unset: { 'participants.$.left': '' } } : { $set: { 'participants.$.left': true } }) }
  );
}

/** Without value, the attendance sheet is on paper. */
function setSheet(condoid, assid, sheet) {
  return assemblies.update({ condo: condoid, _id: assid }, sheet ? { $set: { sheet } } : { $unset: { sheet: '' } });
}

function addSheetPerson(condoid, assid, person) {
  return assemblies.update({ condo: condoid, _id: assid, sheet: { $exists: true } }, { $addToSet: { 'sheet.signed': person } });
}

function removeSheetPerson(condoid, assid, person) {
  return assemblies.update({ condo: condoid, _id: assid, sheet: { $exists: true } }, { $pull: { 'sheet.signed': person } });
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
  getByLink,
  updateState,
  setCheck,
  setSmsDate,
  addMovement,
  startSecondVote,
  startDocument,
  endDocument,
  unsetDocument,
  setPapers,
  setSheet,
  addSheetPerson,
  removeSheetPerson,
  forgetPaper,
  updateParticipantAttendance,
  updateParticipantAgendaItemVote,
  confirmParticipantVotes,
  update,
  updateAgendaItem,
  removeById,
  removeAgendaItem
};
