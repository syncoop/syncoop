import * as accountingentries from '../db/accountingentries.js';
import * as assemblies from '../db/assemblies.js';
import { id } from '../db/connection.js';
import { publish } from './AssemblyLiveService.js';
import * as expenses from '../db/expenses.js';
import { contracts } from '../db/management.js';
import { operations } from '../db/sci.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
/** The co-owners can read them until the end of the assembly. */
const OPEN = ['published', 'opened'];
const EDITABLE = ['draft', ...OPEN];

/**
 * Supporting documents of the accounts: the co-owners can consult them before the assembly (article 18-1 of the law of July 10th, 1965).
 * The files of the invoices are only for the managers: they choose the ones that the participants of an assembly can read.
 */
export default class AssemblyPaperService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async getExercises(condo) {
    return (await this.container.get('accounting').getAllExercises(condo._id)).filter(({ state }) => state !== 'canceled').sort((a, b) => b.fromdate - a.fromdate);
  }

  /** What was paid with an invoice: { document, label, amount, date, exercise }. */
  async getPaid(condo, exercises) {
    if (condo.type === 'sci') {
      return (await operations.getAll(condo._id, { state: 'confirmed', document: { $exists: true } })).map(({ document, label, amount, date }) => ({
        document, label, amount, date, exercise: exercises.find(({ fromdate, todate }) => toDay(date) >= toDay(fromdate) && toDay(date) <= toDay(todate))?._id
      }));
    }
    const known = new Map((await expenses.getAll(condo._id)).filter(({ document }) => document).map((expense) => [String(expense._id), expense]));
    return (await accountingentries.getAllConfirmed(condo._id)).filter(({ expense, reversal, reversedby }) => known.has(String(expense)) && !reversal && !reversedby).map(({ expense, date, exercise }) => {
      const { document, label, amount } = known.get(String(expense));
      return { document, label, amount, date, exercise };
    });
  }

  /** The invoices and the contracts which have a file, each file once. */
  async getCandidates(condo, exercises) {
    const files = new Map();
    for (const { document, label, amount, date, exercise } of await this.getPaid(condo, exercises)) {
      const file = files.get(String(document)) || { _id: document, type: 'invoice', label, amount, exercises: [] };
      if (exercise && !file.exercises.some((item) => isSame(item, exercise))) {
        file.exercises.push(exercise);
      }
      files.set(String(document), { ...file, date: file.date > date ? file.date : date });
    }
    for (const { document, label, startdate } of await contracts.getAll(condo._id, { document: { $exists: true } })) {
      if (!files.has(String(document))) {
        files.set(String(document), { _id: document, type: 'contract', label, date: startdate, exercises: [] });
      }
    }
    // Uploaded documents (quotes, plans, photos) are only shared by explicit selection.
    for (const doc of await this.container.get('document').getAll(condo._id, { manager: true })) {
      if (doc.uploaded && !doc.forusers && !files.has(String(doc._id))) {
        files.set(String(doc._id), { _id: doc._id, type: 'file', label: doc.name, filetype: doc.filetype, date: doc.created, exercises: [] });
      }
    }
    return [...files.values()].sort((a, b) => a.date - b.date);
  }

  /** The assembly, only for those who can read its documents now. */
  async getReadable(condo, assemblyid, { user, manager }) {
    const assembly = await this.container.get('assembly').getById(condo._id, assemblyid);
    const isParticipant = assembly?.participants.some(({ owner, procuration }) => isSame(owner, user) || isSame(procuration, user));
    return assembly && (manager || (isParticipant && OPEN.includes(assembly.state))) ? assembly : null;
  }

  async getAll(condo, assemblyid, reader) {
    const assembly = await this.getReadable(condo, assemblyid, reader);
    if (!assembly) {
      return null;
    }
    const exercises = await this.getExercises(condo);
    const { papers = [], state, accounts } = assembly;
    const list = (await this.getCandidates(condo, exercises)).map((file) => ({ ...file, chosen: papers.some((paper) => isSame(paper, file._id)) }));
    if (!reader.manager) {
      return { documents: list.filter(({ chosen }) => chosen).map(({ _id, type, label, amount, date, filetype }) => ({ _id, type, label, amount, date, filetype })) };
    }
    return { documents: list, exercises: exercises.map(({ _id, label, state: exercisestate }) => ({ _id, label, closed: exercisestate === 'closed' })), accounts, editable: EDITABLE.includes(state) };
  }

  async save(condo, assemblyid, { documents, links }) {
    const assembly = await this.container.get('assembly').getById(condo._id, assemblyid);
    if (!assembly) {
      return null;
    }
    const known = await this.getCandidates(condo, await this.getExercises(condo));
    if (!Array.isArray(documents) || documents.some((document) => !known.some(({ _id }) => isSame(_id, document)))) {
      throw new InvalidRequestError('Unknown document.');
    }
    this.logger.info('Choosing the supporting documents of assembly #' + assemblyid);
    const selected = new Set(documents.map(String));
    links ??= (assembly.paperLinks || []).filter(l => selected.has(String(l.document)));
    if (!Array.isArray(links) || links.length > 2000) throw new InvalidRequestError('Invalid attachments.');
    const associations = new Map();
    for (const link of links) {
      const file = known.find(f => isSame(f._id, link?.document));
      const item = assembly.agenda.find(i => isSame(i._id, link?.item));
      if (!file || !item) throw new InvalidRequestError('Unknown attachment or resolution.');
      selected.add(String(file._id));
      associations.set(item._id + ':' + file._id, { item: item._id, document: file._id, label: file.label, filetype: file.filetype || 'pdf' });
    }
    const { matched } = await assemblies.setPapers(assembly, [...selected].map(key => id(key)), [...associations.values()], EDITABLE);
    if (!matched) {
      throw new RuleError('assembly_state', 'The assembly is over.');
    }
    publish(assemblyid, 'agenda.updated');
    return { papers: selected.size };
  }

  async download(condo, assemblyid, docid, reader) {
    const list = await this.getAll(condo, assemblyid, reader);
    return list?.documents.some(({ _id }) => isSame(_id, docid)) ? this.container.get('document').downloadById(condo._id, docid, { manager: true }) : null;
  }
}
