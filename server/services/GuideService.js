import { findIncomplete } from './assemblytemplates.js';
import * as assemblies from '../db/assemblies.js';
import { getReferenceTags } from '../db/documents.js';
import { mailings } from '../db/mail.js';
import { contracts, suppliers } from '../db/management.js';
import { id } from '../db/connection.js';
import * as sci from '../db/sci.js';
import { InvalidRequestError } from './errors.js';
import { getDay } from './assemblyrules.js';
import { SCI_REGION, addDays, addMonths, getToday, toDay } from './scirules.js';
import { isCurrentOwner } from './owners.js';

/** Days between the notice and the assembly: article 9 of the decree of March 17th, 1967, and article 40 of the one of July 3rd, 1978. */
const NOTICE = { fr: 21, [SCI_REGION]: 15 };
/** What the manager checks alone, as it is on paper or depends on the agenda. */
const CHECKS = {
  fr: ['doc_accounts', 'doc_budget', 'doc_quotes', 'doc_contract', 'doc_form', 'room', 'bureau'],
  [SCI_REGION]: ['doc_accounts', 'doc_report', 'room']
};
const PREPARED = ['queued', 'prepared', 'sending', 'waiting', 'failed', 'canceled', 'undeliverable'];

/** Steps to follow, for the first days and for an assembly: found from the data, so they are done by themselves. */
export default class GuideService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** The optional ones are only ideas: the first steps are over without them. */
  async getFirstSteps(condo) {
    const steps = condo.type === 'sci' ? await this.getCompanySteps(condo) : await this.getCondominiumSteps(condo);
    const tags = condo.type !== 'sci' ? ['condominium_rules', 'division_statement']
      : condo.company?.regime === 'bic' ? [] : ['articles_of_association', 'kbis', 'shareholders_agreement'];
    const present = tags.length ? await getReferenceTags(condo._id, tags) : new Set();
    const accounts = await this.container.get('bank').getAccounts(condo);
    return [
      ...tags.map((key, index) => ({
        key, done: present.has(key), optional: index > 0,
        link: present.has(key) ? 'document' : 'dashboard?reference=' + key
      })),
      ...steps, { key: 'bank', done: accounts.some(({ iban }) => iban), link: 'bank' },
      { key: 'contracts', done: await contracts.count(condo._id) + await suppliers.count(condo._id) > 0, link: 'suppliers', optional: true }
    ];
  }

  async isReady(condo) {
    return (await this.getFirstSteps(condo)).every(({ done, optional }) => done || optional);
  }

  async getCondominiumSteps(condo) {
    const estates = await this.container.get('condominium').getAllEstates(condo._id);
    const owners = estates.map((estate) => (estate.owners || []).findLast((owner) => isCurrentOwner(owner)));
    const complete = (list) => list.length > 0 && list.every(Boolean);
    return [
      { key: 'estates', done: complete(estates), link: 'details' },
      { key: 'shares', done: complete(estates.map(({ fraction }) => fraction > 0)), link: 'details' },
      { key: 'owners', done: complete(owners), link: 'details' },
      { key: 'exercise', done: !!await this.container.get('accounting').getCurrentExercise(condo._id), link: 'accounting' },
      { key: 'budget', done: (await this.container.get('budget').getAll(condo._id)).length > 0, link: 'expenses' },
      { key: 'fundraising', done: (await this.container.get('fundraising').getAll(condo._id)).some(({ state }) => state === 'published'), link: 'fundraisings' }
    ];
  }

  async getCompanySteps(condo) {
    return [
      { key: 'associates', done: (await this.container.get('sci').getAssociates(condo._id)).length > 0, link: 'details?tab=associates' },
      { key: 'properties', done: await sci.properties.count(condo._id) > 0, link: 'details?tab=properties' },
      // A company can have only tourist rentals
      { key: 'leases', done: await sci.leases.count(condo._id) + await sci.seasons.count(condo._id) > 0, link: 'rentals' }
    ];
  }

  /** When the letters of a document were sent, and received. Those given by hand count too. */
  async getSending(condo, document) {
    const list = document ? (await mailings.getAll(condo._id, { document })).filter(m => !m.test) : [];
    const sent = list.filter(({ state }) => !PREPARED.includes(state));
    const getDate = ({ events, created }, states) => events.find(({ state }) => states.includes(state))?.date || created;
    const last = (states) => sent.map((mailing) => getDate(mailing, states)).sort((a, b) => a - b).at(-1);
    return { count: sent.length, pending: list.some(m => ['queued', 'sending', 'waiting'].includes(m.state)), sent: last(['deposited', 'notified', 'received']), received: last(['presented', 'received', 'refused', 'unclaimed']) };
  }

  /** With the date before which each step has to be done. The assemblies without French law only have the common steps. */
  async getAssemblySteps(condo, assemblyid) {
    const assembly = await this.container.get('assembly').getById(condo._id, assemblyid);
    if (!assembly) {
      return null;
    }
    const { region, state, date, agenda, convocation, accounts, minutes, checklist = [], place, consultation } = assembly;
    const day = date && toDay(getDay(date));
    const today = getToday();
    const isFrench = region === 'fr';
    const before = (days) => (day ? addDays(day, -days) : undefined);
    const notice = before(NOTICE[region] || 0);
    const convened = await this.getSending(condo, convocation);
    const notified = await this.getSending(condo, minutes);
    const isDraft = state === 'draft';
    const isOver = state === 'closed';
    const checks = (CHECKS[region] || ['room']).map((key) => ({ key, manual: true, done: checklist.includes(key), ...(key.startsWith('doc_') ? { date: notice } : { date: day }) }));
    // Already in the letters
    if (convocation && accounts) {
      Object.assign(checks.find(({ key }) => key === 'doc_accounts') || {}, { manual: false, done: true });
    }
    const challenge = isOver && isFrench && minutes && notified.count > 0 ? addMonths(notified.received || notified.sent, 2) : undefined;
    const steps = [
      { key: 'details', done: !!day && !!place && (!isFrench || !!consultation), date: notice },
      { key: 'agenda', done: agenda.length > 0 && !findIncomplete(agenda), date: notice },
      ...checks.filter(({ key }) => key.startsWith('doc_')),
      { key: 'publish', done: !isDraft, date: notice },
      { key: 'convocation', done: !!convocation, date: notice },
      { key: 'send', done: convened.count > 0, late: convened.count > 0 && !!notice && toDay(convened.sent) > notice, date: notice, ...(convocation && { document: convocation }) },
      ...checks.filter(({ key }) => !key.startsWith('doc_')),
      { key: 'votes', done: ['opened', 'closed'].includes(state), date: day },
      { key: 'close', done: isOver, date: day },
      { key: 'minutes', done: !!minutes, date: day && (isFrench ? addMonths(day, 1) : undefined) },
      ...(isFrench ? [
        { key: 'notify', done: notified.count > 0, date: day && addMonths(day, 1), ...(minutes && { document: minutes }) },
        // The works voted with the majorities of the articles 25 and 26 wait for this day
        { key: 'challenge', done: !!challenge && challenge < today, date: challenge, info: true }
      ] : [])
    ];
    return { steps: steps.map((step) => ({ ...step, late: !!step.late || (!step.done && !step.info && !!step.date && step.date < today) })), over: ['canceled', 'failed'].includes(state) };
  }

  async check(condo, assemblyid, { key, done }) {
    const assembly = await this.container.get('assembly').getById(condo._id, assemblyid);
    if (!assembly) {
      return null;
    }
    if (!(CHECKS[assembly.region] || ['room']).includes(key)) {
      throw new InvalidRequestError('Unknown step.');
    }
    await assemblies.setCheck(condo._id, id(String(assemblyid)), key, done === true);
    return this.getAssemblySteps(condo, assemblyid);
  }

  /** For the tasks: the letters which are late, or have to be sent soon. */
  async getSuggestions(condo) {
    const suggestions = [];
    for (const { _id, label, state, region, date } of (await assemblies.getAllByCondo(condo._id, undefined, 5)).filter((assembly) => ['published', 'closed'].includes(assembly.state) && assembly.date)) {
      // Once the challenge period is over, it is too late to do anything
      if (!NOTICE[region] || (state === 'closed' && addMonths(date, 3) < getToday())) {
        continue;
      }
      const { steps } = await this.getAssemblySteps(condo, _id);
      const step = steps.find(({ key }) => key === (state === 'published' ? 'send' : 'notify'));
      if (step && !step.done && step.date && step.date <= addDays(getToday(), 14)) {
        suggestions.push({ type: 'assembly_' + step.key, label, date: step.date, target: _id });
      }
    }
    return suggestions;
  }
}
