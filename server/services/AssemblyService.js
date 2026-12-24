import crypto from 'node:crypto';
import { id } from '../db/connection.js';
import * as assemblies from '../db/assemblies.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getRules } from './assemblyrules.js';
import { getTexts } from './texts.js';

const TRANSITIONS = {
  draft: ['published', 'canceled'],
  published: ['opened', 'canceled'],
  opened: ['closed', 'failed']
};

const CHOICES = { voted: 'for', refused: 'against', skipped: 'abstention' };

const NOTIFICATIONS = { published: 'newassembly', opened: 'voteopened', closed: 'voteclosed' };

const isSame = (a, b) => a !== undefined && a !== null && b !== undefined && b !== null && a.toString() === b.toString();

const isVotable = (item) => item.majority !== 'none' && item.state === 'opened';

/** The votes can still change, unlike the ones of an item which has a second vote. */
const isActive = (item) => isVotable(item) && !item.ended;

const isConfirmed = (participant, item) => (participant.confirmed || []).some((itemid) => isSame(itemid, item._id));

/** Nothing is waited from this participant anymore. */
export const hasVoted = (assembly, participant) => assembly.agenda.filter(isActive).every((item) => isConfirmed(participant, item));

const add = (sum, participant) => ({ weight: Math.round((sum.weight + participant.weight) * 1000) / 1000, count: sum.count + 1 });
const none = () => ({ weight: 0, count: 0 });

/**
 * - simple: more votes for than against, the abstentions and the missing votes are ignored
 * - absolute: more than half of the votes of all the co-owners
 * - double: at least two thirds of the votes of all the co-owners, and more than half of the co-owners themselves
 */
function isAdopted(majority, votes, total) {
  switch (majority) {
    case 'absolute':
      return votes.for.weight * 2 > total.weight;
    case 'double':
      return votes.for.weight * 3 >= total.weight * 2 && votes.for.count * 2 > total.count;
    default:
      return votes.for.weight > votes.against.weight;
  }
}

/** Each participant has the votes of their estates. The results are provisional until the assembly is closed. */
export function getResults(assembly) {
  const total = { weight: assembly.totalweight, count: assembly.participants.length };
  const attendance = { present: none(), represented: none(), absent: none() };
  assembly.participants.forEach((participant) => {
    const key = participant.procuration ? 'represented' : (participant.attend ? 'present' : 'absent');
    attendance[key] = add(attendance[key], participant);
  });
  const items = assembly.agenda.filter(isVotable).map((item) => {
    const votes = { for: none(), against: none(), abstention: none() };
    assembly.participants.forEach((participant) => {
      const choice = CHOICES[participant.votes[item._id.toString()]];
      if (choice) {
        votes[choice] = add(votes[choice], participant);
      }
    });
    const adopted = isAdopted(item.majority, votes, total);
    const secondvote = (!adopted && isActive(item) && !item.secondof) ? getRules(assembly.region).getSecondMajority(item.majority, votes, total, attendance) : undefined;
    return { agendaitem: item._id, ...votes, adopted, ...(secondvote && { secondvote }) };
  });
  return { total, attendance, items };
}

export default class AssemblyService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid, type = undefined, limit = 50) {
    return assemblies.getAllByCondo(id(condoid.toString()), type, limit);
  }

  /** The current owners with their votes. What the known participants already did is kept. */
  async buildParticipants(condoid, region, known = []) {
    const now = new Date();
    const estates = await this.container.get('condominium').getAllEstates(condoid);
    estates.sort((a, b) => a.num - b.num);
    const participants = new Map();
    let total = 0;
    estates.forEach((estate) => {
      const weight = Number(estate.fraction) || 0;
      total += weight;
      const current = (estate.owners || []).findLast((owner) => !owner.toDate || new Date(owner.toDate) > now);
      const ownerid = current && (current.user || current.guest);
      if (ownerid) {
        const key = ownerid.toString();
        if (!participants.has(key)) {
          const previous = known.find((participant) => isSame(participant.owner, ownerid));
          participants.set(key, {
            code: crypto.randomBytes(16).toString('hex'), votes: {}, ...previous, owner: ownerid, estates: [], fraction: 0
          });
        }
        const participant = participants.get(key);
        participant.estates.push(estate._id);
        participant.fraction += weight;
      }
    });
    return { estates, ...getRules(region).getWeights([...participants.values()], total) };
  }

  async create(condoid, { label, type, date }, createfrom = undefined) {
    const { region = 'en' } = await this.container.get('condominium').getById(condoid);
    const assembly = {
      region,
      label,
      type,
      date: date ? new Date(date) : undefined,
      condo: id(condoid.toString()),
      created: new Date(),
      state: 'draft',
      exercice: new Date().getFullYear(), // TODO: replace this by comptability fiscal exercice?
      agenda: []
    };
    if (createfrom === 'previous') {
      const [previous] = await this.getAll(condoid, type, 1);
      if (!previous) {
        throw new InvalidRequestError('No previous assembly found.');
      }
      assembly.agenda = previous.agenda.filter((item) => !item.secondof).map((item) => ({
        _id: id(),
        level: item.level,
        label: item.label,
        description: item.description,
        majority: item.majority,
        state: 'opened'
      }));
    }
    // TODO: populate default list of agenda items based on local regulation (using HOA country?)
    this.logger.info('Creating new assembly for condominium #' + condoid, assembly);
    const { participants, totalweight } = await this.buildParticipants(condoid, region);
    return assemblies.create({ ...assembly, participants, totalweight });
  }

  /** The participants without account can only vote with a manager. */
  canVoteFor(participant, userid) {
    return isSame(participant.procuration || participant.owner, userid);
  }

  /**
   * Prepare an assembly for a user. The code allows to vote: only give to a co-owner the ones of the participants they are concerned by.
   * The votes of the other participants are only known by the managers, and the results by everybody once the assembly is closed.
   */
  prepareForUser(assembly, userid, isManager) {
    if (assembly.state === 'closed' || (isManager && assembly.state === 'opened')) {
      assembly.results = getResults(assembly);
    }
    assembly.participants.forEach((participant) => {
      const concerned = isSame(participant.owner, userid) || isSame(participant.procuration, userid);
      participant.voted = assembly.state !== 'published' && assembly.state !== 'draft' && hasVoted(assembly, participant);
      participant.canvote = isManager || this.canVoteFor(participant, userid);
      if (!isManager && !concerned) {
        delete participant.code;
      }
      if (!participant.canvote) {
        delete participant.votes;
        delete participant.confirmed;
      }
    });
    return assembly;
  }

  async createAgendaItem(condoid, assemblyid, agendaitem) {
    this.logger.info('Creating new agenda item for assembly #' + assemblyid, agendaitem);
    const _id = await assemblies.createAgendaItem(id(condoid), id(assemblyid), agendaitem);
    if (!_id) {
      throw new RuleError('assembly_state', 'The agenda can only change on a draft assembly.');
    }
    return { _id };
  }

  async update(condoid, assemblyid, { label, type, date }) {
    this.logger.info('Updating assembly #' + assemblyid);
    const res = await assemblies.update(
      id(condoid.toString()), id(assemblyid.toString()), { label, type, date: new Date(date) }, ['draft', 'published']
    );
    if (!res.matched) {
      throw new RuleError('assembly_state', 'The assembly cannot change anymore.');
    }
    return res;
  }

  async updateState(condoid, assemblyid, state) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    if (!TRANSITIONS[assembly.state]?.includes(state)) {
      throw new RuleError('assembly_state', 'The assembly cannot be changed from `' + assembly.state + '` to `' + state + '`.');
    }

    let res;
    if (state === 'published' || state === 'opened') {
      if (assembly.agenda.length === 0) {
        throw new RuleError('assembly_agenda', 'The agenda is empty.');
      }
      const { region = 'en' } = await this.container.get('condominium').getById(condoid);
      // The estates can be sold and their fractions completed until the votes start
      const { estates, participants, totalweight } = await this.buildParticipants(condoid, region, assembly.participants);
      if (participants.length === 0) {
        throw new RuleError('assembly_participants', 'The estates have no owner.');
      }
      if (state === 'opened') {
        this.container.get('accounting').checkEstateShares({ type: 'fraction' }, estates);
        // The votes are only known now
        await this.checkProcurations({ ...assembly, region, participants, totalweight });
      }
      res = await assemblies.updateState(assembly, state, { participants, totalweight, region, ...(state === 'opened' && { opendate: new Date() }) });
    } else {
      res = await assemblies.updateState(assembly, state, (state === 'closed') ? { closedate: new Date() } : {});
    }
    if (!res.matched) {
      throw new RuleError('assembly_changed', 'The assembly changed in the meantime, please try again.');
    }
    this.logger.info('Assembly #' + assemblyid + ' state updated to `' + state + '`');
    if (NOTIFICATIONS[state]) {
      await this.notifyParticipants(await this.getById(condoid, assemblyid), NOTIFICATIONS[state]).catch((error) => this.logger.error(error));
    }
    return res;
  }

  /** The law can limit who represents the co-owners, and how many of them. */
  async checkProcurations(assembly) {
    const condo = await this.container.get('condominium').getById(assembly.condo);
    const hoa = await this.container.get('hoa').getById(condo.hoa);
    getRules(assembly.region).checkProcurations(assembly.participants, assembly.totalweight, hoa.owner);
  }

  /** End the vote of a rejected item, and vote again immediately with a lower majority when the law allows it. */
  async startSecondVote(condoid, assemblyid, agendaitemid) {
    const assembly = await this.getById(condoid, assemblyid);
    const index = assembly ? assembly.agenda.findIndex((item) => isSame(item._id, agendaitemid)) : -1;
    if (index === -1) {
      return null;
    }
    const item = assembly.agenda[index];
    const majority = getResults(assembly).items.find((result) => isSame(result.agendaitem, item._id))?.secondvote;
    if (assembly.state !== 'opened' || !majority) {
      throw new RuleError('secondvote_refused', 'This item cannot have a second vote.');
    }
    this.logger.info('Starting a second vote for agenda item #' + agendaitemid + ' of assembly #' + assemblyid);
    const { level, label, description } = item;
    const res = await assemblies.startSecondVote(assembly, assembly.agenda.toSpliced(index, 1,
      { ...item, ended: true }, { _id: id(), level, label, description, majority, state: 'opened', secondof: item._id }
    ));
    if (!res.matched) {
      throw new RuleError('assembly_changed', 'The assembly changed in the meantime, please try again.');
    }
    await this.notifyParticipants(assembly, 'secondvote').catch((error) => this.logger.error(error));
    return this.getById(condoid, assemblyid, true);
  }

  /** Generate the minutes of a closed assembly as a document shared with all the co-owners. The names left empty are written by hand. */
  async generateMinutes(condoid, assemblyid, bureau) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    const names = Object.fromEntries(['president', 'secretary', 'scrutineers'].map((key) => [key, String(bureau?.[key] ?? '').trim().slice(0, 200)]));
    const res = await assemblies.startMinutes(assembly.condo, assembly._id, names);
    if (!res.matched) {
      throw new RuleError('minutes_refused', 'The assembly is not closed, or it already has its minutes.');
    }
    this.logger.info('Generating the minutes of assembly #' + assemblyid);
    let docid;
    try {
      const condo = await this.container.get('condominium').getById(condoid);
      const hoa = await this.container.get('hoa').getById(condo.hoa);
      const user = await this.container.get('user').getById(hoa.owner);
      const documents = this.container.get('document');
      const doc = await documents.generatePDF(assembly.condo, 'minutes', { condoid: assembly.condo, assemblyid: assembly._id }, user, '#minutes');
      await documents.create(assembly.condo, doc._id, {
        name: getTexts(user).minutes + ' - ' + assembly.label,
        filetype: doc.filetype,
        category: 'general_assemblies'
      });
      docid = doc._id;
    } finally {
      await assemblies.endMinutes(assembly.condo, assembly._id, docid);
    }
    return { minutes: docid };
  }

  /** The document of the minutes was removed: they can be generated again. */
  forgetMinutes(condoid, docid) {
    return assemblies.unsetMinutes(id(condoid.toString()), id(docid.toString()));
  }

  async notifyParticipants(assembly, key) {
    const users = [];
    for (const userid of assembly.participants.flatMap(({ owner, procuration }) => [owner, procuration]).filter(Boolean)) {
      // The guests have no account
      if (await this.container.get('user').getById(userid)) {
        users.push(userid);
      }
    }
    return this.container.get('notification').pushNotificationToUsers(users, {
      title: 'notif.' + key,
      description: 'notif.' + key + '_descr',
      condo: assembly.condo,
      icon: 'gavel',
      category: 'other',
      label: assembly.label,
      route: '/condominium/' + assembly.condo + '/meeting/' + assembly._id
    });
  }

  async updateAgendaItem(condoid, assemblyid, agendaitemid, { level, label, description, majority, state, mention }) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    const isDraft = assembly.state === 'draft';
    const values = isDraft ? { level, label, description, majority, state, mention } : { state, mention };
    Object.keys(values).forEach((key) => {
      if (values[key] === undefined || values[key] === null) {
        delete values[key];
      }
    });
    this.logger.info('Updating agenda item #' + agendaitemid + ' on assembly #' + assemblyid, values);
    const res = await assemblies.updateAgendaItem(assembly.condo, assembly._id, id(agendaitemid.toString()), values, isDraft);
    if (!res.matched) {
      throw new RuleError('assembly_state', 'This item cannot change anymore.');
    }
    return res;
  }

  getById(condoid, assemblyid, withRefs = false) {
    return assemblies.getById(id(condoid.toString()), id(assemblyid.toString())).then(async (assembly) => {
      if (assembly && withRefs) {
        await this.getAssemblyExtendedInfo(assembly);
      }
      return assembly;
    });
  }

  /** A co-owner attends the assembly themselves, gives a procuration to somebody else, or is absent. */
  async updateParticipantAttendance(assembly, participant, attendance) {
    this.logger.info('Updating the attendance of participant #' + participant.owner + ' for assembly #' + assembly._id);
    const values = { attend: attendance?.type === 'self' };
    if (attendance?.type === 'user') {
      const email = attendance.user?.email;
      const user = (typeof email === 'string') ? await this.container.get('user').getByUsernameOrEmail(email.trim().toLowerCase()) : null;
      if (!user) {
        throw new RuleError('user_unknown', 'No user has this email address.');
      }
      if (isSame(user._id, participant.owner)) {
        throw new RuleError('procuration_self', 'A co-owner cannot represent themselves.');
      }
      values.procuration = user._id;
    } else if (attendance?.type === 'guest') {
      values.procuration = await this.findRepresentative(assembly, attendance.guest) || (await this.container.get('guest').create(attendance.guest))._id;
    } else if (!['self', 'absent'].includes(attendance?.type)) {
      throw new InvalidRequestError('Unknown attendance.');
    }
    if (values.procuration) {
      await this.checkProcurations({
        ...assembly, participants: assembly.participants.map((other) => other === participant ? { ...participant, procuration: values.procuration } : other)
      });
    }
    // Nobody inherits the votes of another person
    const resetvotes = attendance.type === 'absent' || !isSame(participant.procuration || participant.owner, values.procuration || participant.owner);
    const res = await assemblies.updateParticipantAttendance(assembly.condo, assembly._id, participant.code, values, resetvotes);
    if (!res.matched) {
      throw new RuleError('attendance_closed', 'The attendance cannot change anymore.');
    }
    return res;
  }

  /** The same person can represent several co-owners: use the guest already known with this name for this assembly. */
  async findRepresentative(assembly, guest) {
    const getKey = (contact) => [contact?.firstname, contact?.lastname].map((name) => String(name ?? '').trim().toLowerCase()).join(' ');
    const key = getKey(guest?.contact);
    for (const { procuration } of assembly.participants) {
      const known = procuration && await this.container.get('guest').getById(procuration);
      if (known && getKey(known.contact) === key) {
        return known._id;
      }
    }
    return undefined;
  }

  /** The vote can change until all the votes of the participant are confirmed, or the assembly closed. */
  async updateParticipantAgendaItemVote(assembly, participant, agendaitemid, vote) {
    this.logger.info('Updating a vote of participant #' + participant.owner + ' for assembly #' + assembly._id + ', agenda item #' + agendaitemid);
    if (vote !== undefined && !Object.hasOwn(CHOICES, vote)) {
      throw new InvalidRequestError('Unknown vote.');
    }
    if (vote !== undefined && !participant.attend && !participant.procuration) {
      await this.updateParticipantAttendance(assembly, participant, { type: 'self' });
    }
    const res = await assemblies.updateParticipantAgendaItemVote(assembly.condo, assembly._id, participant.code, id(agendaitemid.toString()), vote);
    if (!res.matched) {
      throw new RuleError('vote_closed', 'This vote is closed or already confirmed.');
    }
    return res;
  }

  /** Votes of an item recorded by a manager during the assembly, by owner. The ones already confirmed by their participant never change. */
  async updateAgendaItemVotes(condoid, assemblyid, agendaitemid, votes) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    const changes = Object.entries(votes || {}).map(([ownerid, vote]) => {
      const participant = assembly.participants.find((participant) => isSame(participant.owner, ownerid));
      if (!participant || (vote !== null && !Object.hasOwn(CHOICES, vote))) {
        throw new InvalidRequestError('Unknown participant or vote.');
      }
      return { participant, vote: vote ?? undefined };
    });
    for (const { participant, vote } of changes) {
      if (participant.votes[agendaitemid] !== vote) {
        await this.updateParticipantAgendaItemVote(assembly, participant, agendaitemid, vote);
      }
    }
    return this.getById(condoid, assemblyid, true);
  }

  async confirmParticipantVotes(assembly, participant) {
    const items = assembly.agenda.filter((item) => isActive(item) && !isConfirmed(participant, item));
    if (items.some((item) => !participant.votes[item._id.toString()])) {
      throw new RuleError('vote_missing', 'Some votes are missing.');
    }
    this.logger.info('Confirming the votes of participant #' + participant.owner + ' for assembly #' + assembly._id);
    const res = await assemblies.confirmParticipantVotes(assembly.condo, assembly._id, participant.code, items.map((item) => item._id));
    if (!res.matched) {
      throw new RuleError('vote_closed', 'This vote is closed or already confirmed.');
    }
    return res;
  }

  /** What was decided by an assembly must stay available. */
  async remove(condoid, assemblyid) {
    this.logger.info('Removing assembly #' + assemblyid);
    const res = await assemblies.removeById(id(condoid.toString()), id(assemblyid.toString()), ['draft', 'canceled']);
    if (!res.deleted && await this.getById(condoid, assemblyid)) {
      throw new RuleError('assembly_state', 'Only a draft or canceled assembly can be removed.');
    }
    return res;
  }

  async removeAgendaItem(condoid, assemblyid, agendaitemid) {
    this.logger.info('Removing agenda item #' + agendaitemid + ' on assembly #' + assemblyid);
    const res = await assemblies.removeAgendaItem(id(condoid.toString()), id(assemblyid.toString()), id(agendaitemid.toString()));
    if (!res.matched) {
      throw new RuleError('assembly_state', 'The agenda can only change on a draft assembly.');
    }
    return res;
  }

  getByParticipant(condoid, assemblyid, code, withRefs) {
    return assemblies.getByParticipant(id(condoid.toString()), id(assemblyid.toString()), code).then(async (assembly) => {
      if (assembly && withRefs) {
        await this.getAssemblyExtendedInfo(assembly, code);
      }
      return assembly;
    });
  }

  async getAssemblyExtendedInfo (assembly, code = undefined) {
    // TODO: use MongoDb aggregate/lookup instead...
    assembly.refs = {};
    const find = async (personid) => await this.container.get('user').getById(personid) || this.container.get('guest').getById(personid);
    for (const [index, participant] of assembly.participants.entries()) {
      participant.refs = { owner: await find(participant.owner) };
      if (participant.procuration) {
        participant.refs.procuration = await find(participant.procuration);
      }
      if (code !== undefined && participant.code === code) {
        assembly.refs.participant = index;
      }
    }
  }
}
