import { publish } from './AssemblyLiveService.js';
import { enclosure } from './syndic/contract.js';
import crypto from 'node:crypto';
import config from '../config.js';
import { id } from '../db/connection.js';
import * as assemblies from '../db/assemblies.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getDay, getRules } from './assemblyrules.js';
import { findIncomplete, getAgenda, getTemplates } from './assemblytemplates.js';
import { SCI_REGION } from './scirules.js';
import { getTexts } from './texts.js';
import { isCurrentOwner } from './owners.js';
import { getMobile, maskMobile } from './phones.js';

function options({ guided = false, conference = '', remoteOnly = false }) {
  if (conference && (!URL.canParse(conference) || new URL(conference).protocol !== 'https:' ||
      new URL(conference).username || new URL(conference).password)) throw new InvalidRequestError('Invalid conference URL.');
  if (remoteOnly && !conference) throw new InvalidRequestError('Missing conference URL.');
  return { guided, conference, remoteOnly };
}

const TRANSITIONS = {
  draft: ['published', 'canceled'],
  published: ['opened', 'canceled'],
  opened: ['closed', 'failed']
};

const CHOICES = { voted: 'for', refused: 'against', skipped: 'abstention' };

const NOTIFICATIONS = { published: 'newassembly', opened: 'voteopened', closed: 'voteclosed' };

// The representatives who vote with a link are told about the votes they have to give
const REPRESENTATIVE_NOTIFICATIONS = ['voteopened', 'secondvote'];

const isSame = (a, b) => a !== undefined && a !== null && b !== undefined && b !== null && a.toString() === b.toString();

const isVotable = (item) => item.majority !== 'none' && item.state === 'opened';

/** The votes can still change, unlike the ones of an item which has a second vote. */
const isActive = (item) => isVotable(item) && !item.ended;

const isConfirmed = (participant, item) => (participant.confirmed || []).some((itemid) => isSame(itemid, item._id));

/** Nothing is waited from this participant anymore. */
export const hasVoted = (assembly, participant) => !!participant.left || assembly.agenda.filter(isActive).every((item) => isConfirmed(participant, item));

/** The votes for the allocation of the result of an SCI are the ones of the usufruct. */
const getWeight = (participant, item) => item?.profits ? participant.profitweight ?? participant.weight : participant.weight;

const add = (sum, participant, item) => ({ weight: Math.round((sum.weight + getWeight(participant, item)) * 1000) / 1000, count: sum.count + 1 });
const none = () => ({ weight: 0, count: 0 });

/**
 * - simple: more votes for than against, the abstentions and the missing votes are ignored
 * - absolute: more than half of the votes of all the co-owners
 * - double: at least two thirds of the votes of all the co-owners, and more than half of the co-owners themselves
 * - unanimity: all the votes, even the ones of the absent people
 * Only the shares count for an SCI, not the number of its associates.
 */
function isAdopted(majority, votes, total, byshares) {
  switch (majority) {
    case 'absolute':
      return votes.for.weight * 2 > total.weight;
    case 'double':
      return votes.for.weight * 3 >= total.weight * 2 && (byshares || votes.for.count * 2 > total.count);
    case 'unanimity':
      return total.weight > 0 && votes.for.weight >= total.weight;
    default:
      return votes.for.weight > votes.against.weight;
  }
}

/** The law ignores a vote for a resolution amended during the assembly, when it was given by correspondence. */
const isIgnored = (participant, item) => !!item.amended && !!participant.correspondence && participant.votes[item._id.toString()] === 'voted';

/** Without a date, or without law about the votes by correspondence, there is no deadline. */
const getDeadline = ({ date, region }) => date ? getRules(region).getCorrespondenceDeadline(date) : undefined;

const getAttendance = ({ procuration, correspondence, attend }) => {
  if (procuration) {
    return 'represented';
  }
  if (correspondence) {
    return 'correspondence';
  }
  return attend ? 'present' : 'absent';
};

/** Each participant has the votes of their estates. The results are provisional until the assembly is closed. */
export function getResults(assembly) {
  const total = { weight: assembly.totalweight, count: assembly.participants.length };
  const attendance = { present: none(), represented: none(), correspondence: none(), absent: none() };
  assembly.participants.forEach((participant) => {
    const key = getAttendance(participant);
    attendance[key] = add(attendance[key], participant);
  });
  const items = assembly.agenda.filter(isVotable).map((item) => {
    if (item.ballot?.closedAt) {
      const result = { ...item.ballot.result };
      if (item.ended || !isSame(assembly.live?.item, item._id) || assembly.live?.phase !== 'results') delete result.secondvote;
      return result;
    }
    const votes = { for: none(), against: none(), abstention: none() };
    assembly.participants.forEach((participant) => {
      if (assembly.guided && !isConfirmed(participant, item)) return;
      const choice = CHOICES[participant.votes[item._id.toString()]];
      if (choice && !isIgnored(participant, item)) {
        votes[choice] = add(votes[choice], participant, item);
      }
    });
    const adopted = isAdopted(item.majority, votes, total, getRules(assembly.region).byshares);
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

  /** The bare owner votes, except for the allocation of the result: this one is for the usufructuary (article 1844 of the civil code). */
  async buildAssociates(condoid, known) {
    const associates = (await this.container.get('sci').getAssociates(id(condoid.toString()))).filter(({ usufruct, bare }) => usufruct + bare > 0);
    const participants = associates.map(({ user, guest, usufruct, bare }) => {
      const owner = user || guest;
      const previous = known.find((participant) => isSame(participant.owner, owner));
      return { code: crypto.randomBytes(16).toString('hex'), votes: {}, ...previous, owner, estates: [], fraction: bare, weight: bare, profitweight: usufruct };
    });
    return { estates: [], participants, totalweight: associates[0]?.total || 0 };
  }

  /** The current owners with their votes. What the known participants already did is kept. */
  async buildParticipants(condoid, region, known = []) {
    if (region === SCI_REGION) {
      return this.buildAssociates(condoid, known);
    }
    const now = new Date();
    const estates = await this.container.get('condominium').getAllEstates(condoid);
    estates.sort((a, b) => a.num - b.num);
    const participants = new Map();
    let total = 0;
    estates.forEach((estate) => {
      const weight = Number(estate.fraction) || 0;
      total += weight;
      const current = (estate.owners || []).findLast((owner) => isCurrentOwner(owner, now));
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

  /** Agendas ready to complete, by the law of the condominium. */
  async getTemplates(condoid) {
    const { region } = await this.container.get('condominium').getById(condoid);
    return getTemplates(region);
  }

  async create(condoid, { label, type, date, place, consultation, ...settings }, createfrom = undefined) {
    const { region = 'en' } = await this.container.get('condominium').getById(condoid);
    if (settings.remoteOnly && region === 'fr') throw new RuleError('live_physical', 'Keep a physical meeting option.');
    const assembly = {
      region,
      ...options(settings),
      label,
      type,
      date: date ? new Date(date) : undefined,
      place: place ?? '',
      consultation: consultation ?? '',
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
        ...(item.profits && { profits: true }),
        state: 'opened'
      }));
    } else if (createfrom && createfrom !== 'blank') {
      const agenda = getAgenda(region, type, createfrom);
      if (!agenda) {
        throw new InvalidRequestError('This template does not exist.');
      }
      assembly.agenda = agenda.map((item) => ({ _id: id(), ...item }));
    }
    this.logger.info('Creating new assembly for condominium #' + condoid);
    const { participants, totalweight } = await this.buildParticipants(condoid, region);
    return assemblies.create({ ...assembly, participants, totalweight });
  }

  /**
   * The representatives who are not members vote with their own link, see getByLink. The votes received by correspondence are recorded by the
   * managers: their owner cannot change them.
   */
  canVoteFor(participant, userid) {
    return !participant.correspondence && isSame(participant.procuration || participant.owner, userid);
  }

  /**
   * Prepare an assembly for a user. The code allows to vote: only give to a co-owner the ones of the participants they are concerned by.
   * The votes of the other participants are only known by the managers, and the results by everybody once the assembly is closed.
   */
  prepareForUser(assembly, userid, isManager) {
    if (assembly.state === 'closed' || (isManager && assembly.state === 'opened')) {
      assembly.results = getResults(assembly);
    }
    if (assembly.preparation) {
      if (isManager) {
        assembly.preparedAccounts = assembly.preparation.accounts;
        assembly.prepared = assembly.preparation.rows.some(row => assembly.agenda.some(item => isSame(row.id, item._id) && item.description === row.rendered && item.state === 'opened'));
      }
      delete assembly.preparation;
    }
    if (!isManager) {
      delete assembly.history;
      if (!['published', 'opened'].includes(assembly.state) ||
        !assembly.participants.some(p => isSame(p.owner, userid) || isSame(p.procuration, userid))) delete assembly.paperLinks;
      assembly.participants.forEach(p => { if (!isSame(p.owner, userid)) delete p.remoteRequested; });
      if (!assembly.participants.some(p => isSame(p.owner, userid) || isSame(p.procuration, userid))) delete assembly.conference;
    }
    if (assembly.guided && assembly.state === 'opened' && isManager) {
      assembly.results.items = assembly.results.items.filter(result => assembly.agenda.some(i => i.ballot?.closedAt && isSame(i._id, result.agendaitem)));
    }
    assembly.correspondencedeadline = getDeadline(assembly);
    if (assembly.conference && assembly.region === 'fr') assembly.remoteDeadline = getDeadline(assembly);
    assembly.participants.forEach((participant) => {
      const concerned = isSame(participant.owner, userid) || isSame(participant.procuration, userid);
      participant.voted = (!!participant.correspondence || !['draft', 'published'].includes(assembly.state)) && hasVoted(assembly, participant);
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

  async update(condoid, assemblyid, { label, type, date, place, consultation, ...settings }) {
    if (settings.remoteOnly && (await this.getById(condoid, assemblyid))?.region === 'fr') {
      throw new RuleError('live_physical', 'Keep a physical meeting option.');
    }
    this.logger.info('Updating assembly #' + assemblyid);
    const res = await assemblies.update(
      id(condoid.toString()), id(assemblyid.toString()), { ...options(settings), label, type, date: new Date(date), place: place ?? '', consultation: consultation ?? '' }, ['draft', 'published']
    );
    if (!res.matched) {
      const assembly = await this.getById(condoid, assemblyid);
      if (assembly?.convocation || assembly?.generating) {
        throw new RuleError('convocation_exists', 'The convening letters are already generated.');
      }
      throw new RuleError('assembly_state', 'The assembly cannot change anymore.');
    }
    publish(assemblyid, 'agenda.updated');
    return res;
  }

  async updateState(condoid, assemblyid, state) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    if (state === 'published' && assembly.remoteOnly && assembly.region === 'fr') {
      throw new RuleError('live_physical', 'Keep a physical meeting option.');
    }
    if (state === 'closed' && assembly.guided && (['voting', 'suspended'].includes(assembly.live?.phase) ||
      assembly.agenda.some(item => isActive(item) && !item.ballot?.closedAt))) {
      throw new RuleError('live_incomplete', 'Close or withdraw every ballot first.');
    }
    if (!TRANSITIONS[assembly.state]?.includes(state)) {
      throw new RuleError('assembly_state', 'The assembly cannot be changed from `' + assembly.state + '` to `' + state + '`.');
    }

    let res;
    if (state === 'published' || state === 'opened') {
      if (assembly.agenda.length === 0) {
        throw new RuleError('assembly_agenda', 'The agenda is empty.');
      }
      const incomplete = state === 'published' && findIncomplete(assembly.agenda);
      if (incomplete) {
        throw Object.assign(new RuleError('assembly_incomplete', 'An item of the agenda is not complete.'), { details: { label: incomplete.label } });
      }
      const { region = 'en' } = await this.container.get('condominium').getById(condoid);
      // The estates can be sold and their fractions completed until the votes start
      const { estates, participants, totalweight } = await this.buildParticipants(condoid, region, assembly.participants);
      if (participants.length === 0) {
        throw new RuleError('assembly_participants', 'The estates have no owner.');
      }
      if (state === 'opened') {
        if (region !== SCI_REGION) {
          this.container.get('accounting').checkEstateShares({ type: 'fraction' }, estates);
        }
        // The votes are only known now
        await this.checkProcurations({ ...assembly, region, participants, totalweight });
      }
      res = await assemblies.updateState(assembly, state, { participants, totalweight, region, ...(state === 'opened' && { opendate: new Date(), ...(assembly.guided && { live: { phase: 'waiting', revision: 0 } }) }) });
    } else {
      res = await assemblies.updateState(assembly, state, (state === 'closed') ? { closedate: new Date() } : {});
    }
    if (!res.matched) {
      throw new RuleError('assembly_changed', 'The assembly changed in the meantime, please try again.');
    }
    this.logger.info('Assembly #' + assemblyid + ' state updated to `' + state + '`');
    publish(assemblyid, state === 'opened' ? 'assembly.started' : 'assembly.closed');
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
    if (assembly.state !== 'opened' || !majority || (assembly.guided && !item.ballot?.closedAt)) {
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
    publish(assemblyid, 'agenda.updated');
    await this.notifyParticipants(assembly, 'secondvote').catch((error) => this.logger.error(error));
    return this.getById(condoid, assemblyid, true);
  }

  /**
   * Generate the minutes of a closed assembly as a document shared with all the co-owners. The names left empty are written by hand. With `electronic`,
   * there is no place to sign: a page with the signatures is added.
   */
  async generateMinutes(condoid, assemblyid, bureau) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    const names = Object.fromEntries(['president', 'secretary', 'scrutineers'].map((key) => [key, String(bureau?.[key] ?? '').trim().slice(0, 200)]));
    return this.generateDocument(assembly, 'minutes', ['closed'], await this.getSyndic(assembly.condo), { bureau: names, electronic: bureau?.electronic === true });
  }

  /**
   * Generate the convening letters of a published assembly, with one letter by co-owner. The document is to be printed or sent by the
   * managers: they are the only ones to see it, as it contains the addresses. `accounts` is the year whose accounts are joined to each letter:
   * a closed one, as they cannot change between two letters.
   */
  async generateConvocation(condoid, assemblyid, { accounts, contract } = {}) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    const exercise = accounts ? await this.container.get('accounting').getExercise(assembly.condo, accounts) : undefined;
    if (accounts && exercise?.state !== 'closed') {
      throw new RuleError('convocation_accounts', 'Only the accounts of a closed year can be joined.');
    }
    const user = await this.getSyndic(assembly.condo);
    const syndicContract = contract ? await enclosure(assembly, contract) : null;
    return this.generateDocument(assembly, 'convocation', ['published'], user, { organizer: user.contact.email, accounts: exercise?._id ?? null, syndicContract }, { forusers: [] });
  }

  /**
   * Generate the sheet signed by the participants, only for the managers as it contains the addresses. The attendance and the votes change
   * until the assembly is closed: a new sheet replaces the previous one. The one signed on a screen has to be sealed, see AttendanceSheetService.js.
   */
  async generateAttendanceSheet(condoid, assemblyid, seal = undefined) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    if (assembly.sheet?.electronic && !seal) {
      throw new RuleError('sheet_electronic', 'This sheet is signed on a screen.');
    }
    const previous = assembly.attendancesheet;
    const result = await this.generateDocument(
      assembly, 'attendancesheet', ['published', 'opened', 'closed'], await this.getSyndic(assembly.condo), {}, { forusers: [] }, previous, seal
    );
    if (previous) {
      await this.container.get('document').remove(assembly.condo, previous);
    }
    return result;
  }

  /** The user who owns the association, on whose behalf the documents are generated. */
  async getSyndic(condoid) {
    const condo = await this.container.get('condominium').getById(condoid);
    return this.container.get('fundraising').getManagerUser(condo);
  }

  /** The key is the one of the page, of the name of the document, and of the assembly field with the identifier of the document. */
  async generateDocument(assembly, key, states, user, values, options = {}, previous = undefined, seal = undefined) {
    const res = await assemblies.startDocument(assembly.condo, assembly._id, key, states, values, previous);
    if (!res.matched) {
      throw new RuleError(key + '_refused', 'The assembly is not in the state `' + states.join('` or `') + '`, or it already has this document.');
    }
    this.logger.info('Generating the document `' + key + '` of assembly #' + assembly._id);
    let docid;
    try {
      const documents = this.container.get('document');
      const doc = await documents.generatePDF(assembly.condo, key, { condoid: assembly.condo, assemblyid: assembly._id }, user, '#' + key);
      await seal?.(doc._id, user);
      await documents.create(assembly.condo, doc._id, {
        name: getTexts(user)[key] + ' - ' + assembly.label,
        filetype: doc.filetype,
        category: 'general_assemblies',
        ...(seal && { signed: new Date() }),
        ...options
      });
      docid = doc._id;
    } finally {
      await assemblies.endDocument(assembly.condo, assembly._id, key, docid);
    }
    return { [key]: docid };
  }

  /** The document was removed: it can be generated again. */
  async forgetDocument(condoid, docid) {
    for (const key of ['convocation', 'attendancesheet', 'minutes']) {
      await assemblies.unsetDocument(id(condoid.toString()), key, id(docid.toString()));
    }
    await assemblies.forgetPaper(id(condoid.toString()), id(docid.toString()));
  }

  /**
   * Token of the link given to a representative who cannot open the condominium, with or without account. It is not stored, and only works
   * as long as this person represents somebody for this assembly.
   */
  getLinkToken(assemblyid, personid) {
    const signature = crypto.createHmac('sha256', config.tokenSecret).update('representative:' + assemblyid + ':' + personid).digest('hex');
    return [assemblyid, personid, signature].join('-');
  }

  /** The assembly and the participants represented with the given token. */
  async getByLink(token) {
    const [assemblyid, personid] = String(token ?? '').match(/^([0-9a-f]{24})-([0-9a-f]{24})-[0-9a-f]{64}$/)?.slice(1) || [];
    const valid = assemblyid && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(this.getLinkToken(assemblyid, personid)));
    const assembly = valid ? await assemblies.getByLink(id(assemblyid)) : null;
    const participants = assembly ? assembly.participants.filter(({ procuration }) => isSame(procuration, personid)) : [];
    if (participants.length === 0) {
      throw new RuleError('link_invalid', 'This link is not valid anymore.');
    }
    return { assembly, participants, person: await this.findPerson(assembly.condo, id(personid)) };
  }

  /** The token of a user, from their session: their notifications open the page to vote with it. */
  async getOwnLinkToken(assemblyid, userid) {
    const assembly = await assemblies.getByLink(id(assemblyid.toString()));
    return assembly?.participants.some(({ procuration }) => isSame(procuration, userid)) ? { token: this.getLinkToken(assembly._id, userid) } : null;
  }

  /** A guest, or a user who cannot open the condominium. The members vote with their session. */
  async needsLink(condoid, personid) {
    if (!await this.container.get('user').getById(personid)) {
      return true;
    }
    const condominiums = this.container.get('condominium');
    return !(await condominiums.getCondoPermissionsForUser(await condominiums.getById(condoid), personid)).includes('participate');
  }

  /** The co-owners and their representatives propose names for the bureau of the assembly, as well as the managers. */
  async getBureauNames(condoid, assemblyid) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    const names = new Map();
    const add = (contact, group) => {
      const name = [contact?.firstname, contact?.lastname].filter(Boolean).join(' ');
      if (name && !names.has(name)) {
        names.set(name, { name, group });
      }
    };
    // Those who were there first
    const isThere = ({ attend, procuration }) => attend || procuration;
    for (const participant of [...assembly.participants].sort((a, b) => !!isThere(b) - !!isThere(a))) {
      const person = await this.findPerson(assembly.condo, participant.procuration || participant.owner);
      add(person?.contact, isThere(participant) ? 'present' : 'absent');
    }
    const managers = [];
    for (const userid of await this.container.get('condominium').getManagers(await this.container.get('condominium').getById(assembly.condo))) {
      const contact = (await this.container.get('user').getById(id(userid)))?.contact;
      add(contact, 'manager');
      managers.push([contact?.firstname, contact?.lastname].filter(Boolean).join(' '));
    }
    return { names: [...names.values()], managers: managers.filter(Boolean) };
  }

  /** What a representative needs to vote, without anything about the other participants. */
  async prepareForLink({ assembly, participants, person }) {
    const condo = await this.container.get('condominium').getById(assembly.condo);
    const { label, type, date, place, state, totalweight, agenda, sheet, attendancesheet } = assembly;
    const represented = [];
    for (const participant of participants) {
      const { code, weight, votes, confirmed } = participant;
      const { firstname, lastname } = (await this.findPerson(assembly.condo, participant.owner))?.contact || {};
      represented.push({ code, weight, votes, confirmed, voted: state !== 'published' && hasVoted(assembly, participant), refs: { owner: { contact: { firstname, lastname } } } });
    }
    return {
      condo: condo.name,
      representative: { contact: { firstname: person?.contact.firstname, lastname: person?.contact.lastname } },
      assembly: { label, type, date, place, state, totalweight, agenda, paperLinks: ['opened', 'published'].includes(state) ? assembly.paperLinks : undefined, live: assembly.live, guided: assembly.guided, conference: assembly.conference },
      participants: represented,
      // Whether they still have to sign the attendance sheet
      sheet: state === 'opened' && !!sheet?.electronic && !attendancesheet && !sheet.signed.some((signer) => isSame(signer, participants[0].procuration))
    };
  }

  /** Send their link to a representative who needs it. Returns undefined when it is not possible. */
  async sendLink(assembly, personid, key) {
    const person = await this.findPerson(assembly.condo, personid);
    const externalcontact = this.container.get('externalcontact');
    if (!person?.contact.email || !externalcontact.canSend() || !await this.needsLink(assembly.condo, personid)) {
      return undefined;
    }
    const condo = await this.container.get('condominium').getById(assembly.condo);
    const owners = [];
    for (const { owner, procuration } of assembly.participants) {
      if (isSame(procuration, personid)) {
        const contact = (await this.findPerson(assembly.condo, owner))?.contact;
        owners.push([contact?.firstname, contact?.lastname].filter(Boolean).join(' '));
      }
    }
    return externalcontact.sendRepresentative(person, {
      key, owners, label: assembly.label, date: assembly.date, place: assembly.place, condoname: condo.name, token: this.getLinkToken(assembly._id, personid)
    }, await this.container.get('hoa').getLanguage(condo));
  }

  /** Send again the link of the representative of a participant. */
  async resendLink(assembly, participant) {
    if (!['published', 'opened'].includes(assembly.state) || !participant.procuration || !await this.sendLink(assembly, participant.procuration, 'representative')) {
      throw new RuleError('link_unsent', 'The link cannot be sent.');
    }
    return { sent: true };
  }

  /** The participants who did not say yet whether they come, and whose mobile phone is known. */
  async getSmsPeople(assembly) {
    const people = [];
    for (const { owner, attend, procuration, correspondence } of assembly.state === 'published' ? assembly.participants : []) {
      const contact = typeof attend !== 'boolean' && !procuration && !correspondence && (await this.findPerson(assembly.condo, owner))?.contact;
      const mobile = contact && getMobile(contact.mobile, contact.address);
      if (mobile) {
        people.push({ name: [contact.firstname, contact.lastname].filter(Boolean).join(' '), mobile });
      }
    }
    return people;
  }

  /** Without `provider`, the organisation did not connect one. */
  async getSmsReminder(condo, assemblyid) {
    const assembly = await this.getById(condo._id, assemblyid);
    const account = await this.container.get('sms').getAccount(condo);
    return assembly && { provider: account?.name, last: assembly.smsdate, people: (await this.getSmsPeople(assembly)).map(({ name, mobile }) => ({ name, mobile: maskMobile(mobile) })) };
  }

  /** It never replaces the convening letter. */
  async remindBySms(condo, assemblyid) {
    const assembly = await this.getById(condo._id, assemblyid);
    if (!assembly) {
      return null;
    }
    const people = await this.getSmsPeople(assembly);
    const now = new Date();
    const sms = this.container.get('sms');
    if (people.length === 0) {
      throw new RuleError('sms_mobile', 'Nobody to remind has a mobile phone number.');
    }
    if (!await sms.getAccount(condo)) {
      throw new RuleError('sms_channel', 'No provider of text messages is connected.');
    }
    if (!(await assemblies.setSmsDate(condo._id, assembly._id, now, new Date(now - 86400000))).matched) {
      throw new RuleError('reminder_recent', 'The same reminder was already made in the last days.');
    }
    const language = await this.container.get('hoa').getLanguage(condo);
    const time = assembly.date.toLocaleTimeString(language === 'fr' ? 'fr-FR' : 'en-GB', { timeZone: config.timeZone, hour: '2-digit', minute: '2-digit' });
    const text = sms.getText(condo, 'sms_assembly', language, { date: getDay(assembly.date), time });
    try {
      return await sms.send(condo, people.map(({ mobile }) => mobile), text);
    } catch (error) {
      // Nothing left: it can be tried again
      await assemblies.setSmsDate(condo._id, assembly._id, assembly.smsdate || new Date(0), new Date(now.getTime() + 1));
      throw error;
    }
  }

  async findPerson(condoid, personid) {
    return await this.container.get('user').getPerson(personid, condoid) || this.container.get('guest').getById(personid);
  }

  async notifyParticipants(assembly, key) {
    if (REPRESENTATIVE_NOTIFICATIONS.includes(key)) {
      for (const personid of new Set(assembly.participants.filter(({ procuration }) => procuration).map(({ procuration }) => procuration.toString()))) {
        this.sendLink(assembly, id(personid), key).catch((error) => this.logger.error(error));
      }
    }
    const [members, others] = [[], []];
    for (const userid of new Set(assembly.participants.flatMap(({ owner, procuration }) => [owner, procuration]).filter(Boolean).map(String))) {
      // The guests have no account
      if (await this.container.get('user').getById(id(userid))) {
        (await this.needsLink(assembly.condo, id(userid)) ? others : members).push(userid);
      }
    }
    await this.pushNotification(assembly, key, members, '/condominium/' + assembly.condo + '/meeting/' + assembly._id);
    // The email with their link is enough
    await this.pushNotification(assembly, key, others, '/vote/' + assembly._id, !REPRESENTATIVE_NOTIFICATIONS.includes(key));
  }

  pushNotification(assembly, key, users, route, withEmail = true) {
    return this.container.get('notification').pushNotificationToUsers(users, {
      title: 'notif.' + key,
      description: 'notif.' + key + '_descr',
      condo: assembly.condo,
      icon: 'gavel',
      category: 'other',
      label: assembly.label,
      route
    }, withEmail);
  }

  async updateAgendaItem(condoid, assemblyid, agendaitemid, { level, label, description, majority, profits, state, mention, amended }) {
    const assembly = await this.getById(condoid, assemblyid);
    if (!assembly) {
      return null;
    }
    const isDraft = assembly.state === 'draft';
    const values = isDraft ? { level, label, description, majority, profits: profits === true, state, mention } : { state, mention, amended };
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
    publish(assemblyid, 'agenda.updated');
    return res;
  }

  async control(condoid, assemblyid, actor, { action, item, revision, note, code, remote }) {
    const assembly = await this.getById(condoid, assemblyid);
    const conflict = () => { throw new RuleError('assembly_changed', 'Refresh the current session.'); };
    if (!assembly || assembly.state !== 'opened') conflict();
    if (action === 'presence') {
      const participant = assembly.participants.find(p => p.code === code);
      if (!assembly.conference || !participant || typeof remote !== 'boolean' || !(participant.attend || participant.procuration || participant.remoteRequested)) conflict();
      if (!(await assemblies.remotePresence(assembly, participant, remote)).matched) conflict();
      publish(assemblyid, 'attendance.updated');
      return;
    }
    const { live, agenda } = assembly;
    if (!assembly.guided || !live || revision !== live.revision) conflict();
    const updated = agenda.slice();
    const current = agenda.find(i => isSame(i._id, live.item));
    const selected = agenda.find(i => String(i._id) === item);
    const next = { ...live, revision: revision + 1 };
    const date = new Date();
    const changes = {};
    const event = { action, actor, date, item: live.item };
    if (action === 'incident' && typeof note === 'string' && note.trim() && note.length <= 1000) {
      event.note = note.trim();
    } else if (action === 'suspend' && live.phase !== 'suspended') {
      next.previous = live.phase;
      next.phase = 'suspended';
    } else if (action === 'resume' && live.phase === 'suspended') {
      next.phase = live.previous;
      delete next.previous;
    } else if (action === 'present' && !['voting', 'suspended'].includes(live.phase) && selected?.state === 'opened' && !selected.ended && !selected.ballot) {
      next.item = event.item = selected._id;
      next.phase = 'discussion';
    } else if (action === 'open' && selected && selected === current && isActive(current) && live.phase === 'discussion' && !current.ballot) {
      next.phase = 'voting';
      updated[agenda.indexOf(current)] = { ...current, ballot: { openedAt: date } };
    } else if (action === 'close' && selected && selected === current && live.phase === 'voting') {
      const result = getResults(assembly).items.find(r => isSame(r.agendaitem, current._id));
      const participants = assembly.participants.map(p => {
        if (isConfirmed(p, current)) return p;
        const votes = { ...p.votes };
        delete votes[current._id];
        return { ...p, votes };
      });
      changes.participants = participants;
      next.phase = 'results';
      updated[agenda.indexOf(current)] = { ...current, ballot: { ...current.ballot, closedAt: date, result } };
    } else conflict();
    // Compare the original agenda, including any amendments made by another manager.
    if (!(await assemblies.changeLive(assembly, next, { ...changes, agenda: updated }, event)).matched) conflict();
    publish(assemblyid, ({ open: 'vote.opened', close: 'vote.closed', suspend: 'assembly.suspended',
      resume: 'assembly.resumed', present: 'agenda.presented', incident: 'agenda.updated' })[action]);
  }

  getById(condoid, assemblyid, withRefs = false) {
    return assemblies.getById(id(condoid.toString()), id(assemblyid.toString())).then(async (assembly) => {
      if (assembly && withRefs) {
        await this.getAssemblyExtendedInfo(assembly);
      }
      return assembly;
    });
  }

  /** The day a form was received, checked with the deadline of the law. */
  checkCorrespondence(assembly, participant, date) {
    const deadline = getDeadline(assembly);
    if (!deadline) {
      throw new RuleError('correspondence_refused', 'The votes by correspondence are not possible for this assembly.');
    }
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > getDay(new Date())) {
      throw new RuleError('correspondence_date', 'The reception date is missing or in the future.');
    }
    if (date > deadline) {
      throw new RuleError('correspondence_late', 'The form was received after ' + deadline + '.');
    }
    if (!participant.correspondence && Object.keys(participant.votes).length > 0) {
      throw new RuleError('correspondence_voted', 'This co-owner already votes during the assembly.');
    }
    return date;
  }

  /**
   * A co-owner attends the assembly themselves, gives a procuration to somebody else, or is absent. Only the managers record the forms
   * received by correspondence. They are not taken into account anymore if the co-owner or their representative finally attends.
   */
  async updateParticipantAttendance(assembly, participant, attendance, isManager = false) {
    if (!isManager && assembly.state === 'opened' && participant.remoteRequested && !participant.attend) {
      throw new RuleError('attendance_closed', 'The manager must verify your attendance.');
    }
    if (!isManager && (participant.correspondence || attendance?.type === 'correspondence')) {
      throw new RuleError('correspondence_manager', 'Only a manager can change a vote by correspondence.');
    }
    this.logger.info('Updating the attendance of participant #' + participant.owner + ' for assembly #' + assembly._id);
    const values = { attend: attendance?.type === 'self' };
    if (attendance?.type === 'self' && attendance.remote && assembly.conference && assembly.state === 'published') {
      values.remoteRequested = new Date();
      values.attend = false;
    }
    if (attendance?.type === 'user') {
      const email = attendance.user?.email;
      const user = (typeof email === 'string') ? await this.container.get('user').getByEmail(email) : null;
      if (!user) {
        throw new RuleError('user_unknown', 'No user has this email address.');
      }
      if (isSame(user._id, participant.owner)) {
        throw new RuleError('procuration_self', 'A co-owner cannot represent themselves.');
      }
      values.procuration = user._id;
    } else if (attendance?.type === 'guest') {
      values.procuration = await this.findRepresentative(assembly, attendance.guest) || (await this.container.get('guest').create(attendance.guest))._id;
    } else if (attendance?.type === 'correspondence') {
      values.correspondence = this.checkCorrespondence(assembly, participant, attendance.date);
    } else if (!['self', 'absent'].includes(attendance?.type)) {
      throw new InvalidRequestError('Unknown attendance.');
    }
    if (values.procuration) {
      await this.checkProcurations({
        ...assembly, participants: assembly.participants.map((other) => other === participant ? { ...participant, procuration: values.procuration } : other)
      });
    }
    // Nobody inherits the votes of another person
    const resetvotes = attendance.type === 'absent' || !!participant.correspondence !== !!values.correspondence ||
      !isSame(participant.procuration || participant.owner, values.procuration || participant.owner);
    const res = await assemblies.updateParticipantAttendance(assembly, participant, values, resetvotes);
    if (!res.matched) {
      throw new RuleError('attendance_closed', 'The attendance cannot change anymore.');
    }
    if (values.procuration && !isSame(participant.procuration, values.procuration)) {
      await this.container.get('attendancesheet').forget(assembly, values.procuration);
      // In the background: the attendance is saved, whatever happens to the email
      this.tellRepresentative(assembly, values.procuration, attendance.type === 'user').catch((error) => this.logger.error(error));
    }
    publish(assembly._id, 'attendance.updated');
    return res;
  }

  async tellRepresentative(assembly, personid, isUser) {
    const updated = await this.getById(assembly.condo, assembly._id);
    await this.sendLink(updated, personid, 'representative');
    if (isUser && await this.needsLink(assembly.condo, personid)) {
      await this.pushNotification(updated, 'representative', [personid], '/vote/' + assembly._id, false);
    }
  }

  /**
   * The same person can represent several co-owners: use the guest already known for this assembly. Their name is not enough, as the link
   * to vote for all the represented co-owners is sent to a single email address.
   */
  async findRepresentative(assembly, guest) {
    const getKey = (contact) => [contact?.firstname, contact?.lastname, contact?.email].map((name) => String(name ?? '').trim().toLowerCase()).join('\n');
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
    if (assembly.guided && assembly.state === 'opened') {
      if (!vote || (participant.remoteRequested && !participant.attend) || !isSame(assembly.live?.item, agendaitemid) || assembly.live.phase !== 'voting' ||
          !(await assemblies.castLive(assembly, participant, assembly.live.item, vote)).matched) {
        throw new RuleError('vote_closed', 'This vote is closed or already confirmed.');
      }
      publish(assembly._id, 'vote.progress', true);
      return { matched: 1 };
    }
    if (vote !== undefined && participant.left) {
      throw new RuleError('participant_left', 'This person left the assembly.');
    }
    if (vote !== undefined && getAttendance(participant) === 'absent') {
      await this.updateParticipantAttendance(assembly, participant, { type: 'self' });
    }
    const res = await assemblies.updateParticipantAgendaItemVote(assembly.condo, assembly._id, participant.code, id(agendaitemid.toString()), vote);
    if (!res.matched) {
      throw new RuleError('vote_closed', 'This vote is closed or already confirmed.');
    }
    return res;
  }

  /**
   * Somebody arrives late, or leaves: the minutes have to say it (article 17 of the decree of March 17th, 1967). The votes already given stay,
   * and nothing more can be recorded for who left.
   */
  async addMovement(assembly, participant, { type, agendaitem }) {
    if (!['arrival', 'departure'].includes(type) || (agendaitem && !assembly.agenda.some(({ _id }) => isSame(_id, agendaitem)))) {
      throw new InvalidRequestError('Unknown movement.');
    }
    const absent = getAttendance(participant) === 'absent';
    const res = await assemblies.addMovement(assembly.condo, assembly._id, participant.code, { owner: participant.owner, type, agendaitem: agendaitem && id(agendaitem.toString()) });
    if (!res.matched) {
      throw new RuleError('movement', 'This movement is not possible.');
    }
    if (type === 'arrival' && absent) {
      await this.updateParticipantAttendance(assembly, participant, { type: 'self' }, true);
    }
    publish(assembly._id, 'attendance.updated');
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
    if (assembly.guided && assembly.state === 'opened') throw new RuleError('vote_closed', 'Confirm one item at a time.');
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
    for (const [index, participant] of assembly.participants.entries()) {
      participant.refs = { owner: await this.findPerson(assembly.condo, participant.owner) };
      if (participant.procuration) {
        const person = await this.findPerson(assembly.condo, participant.procuration);
        participant.refs.procuration = person && { ...person, link: await this.needsLink(assembly.condo, participant.procuration) };
      }
      if (code !== undefined && participant.code === code) {
        assembly.refs.participant = index;
      }
    }
  }
}
