import { suspended } from './worksfund.js';
import { fileURLToPath } from 'node:url';
import pug from 'pug';
import db, { id } from '../db/connection.js';
import { logentries, worksplans } from '../db/management.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { getResults } from './AssemblyService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { runAlone } from './lock.js';
import { formatDay, getToday, toDay } from './scirules.js';
import { getTexts } from './texts.js';

const render = pug.compileFile(fileURLToPath(new URL('../emails/worksplan.pug', import.meta.url)));
const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));

const YEARS = 10;
/** Yearly payment to the works fund, at least: part of the budget, and part of the works of the adopted plan. Law of July 10th, 1965, article 14-2-1. */
const FUND = { budget: 0.05, plan: 0.025 };
const isOpen = ({ state }) => ['planned', 'proposed', 'voted'].includes(state);

/** What the assembly decided about an item: `proposed` before its end, or undefined when nothing was decided. A second vote replaces the first one. */
export function getDecision(assembly, itemid) {
  let item = assembly && !['canceled', 'failed'].includes(assembly.state) && assembly.agenda.find(({ _id }) => isSame(_id, itemid));
  for (let next = item; next; next = assembly.agenda.find(({ secondof }) => secondof && isSame(secondof, item._id))) {
    item = next;
  }
  if (!item || item.state === 'notapplicable') {
    return undefined;
  }
  if (assembly.state !== 'closed') {
    return 'proposed';
  }
  return getResults(assembly).items.find(({ agendaitem }) => isSame(agendaitem, item._id))?.adopted ? 'voted' : 'refused';
}

/**
 * Works of the next ten years, from the planned lines of the maintenance log, with the decisions of the assemblies and their funding. An SCI
 * uses the same plan for its properties, without works fund nor budgets.
 */
export default class WorksPlanService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** The co-owners do not see yet what is on the agenda of a draft assembly. */
  async getContext(condo, manager = true) {
    const plan = await worksplans.collection.findOne({ condo: condo._id });
    const { entries } = await this.container.get('logbook').getAll(condo);
    const list = entries.filter(({ type, planned }) => type === 'planned' || planned);
    const ids = [plan, ...list].map((item) => item?.assembly).filter(Boolean);
    const assemblies = await db.get('assemblies').find({ condo: condo._id, _id: { $in: ids }, ...(!manager && { state: { $ne: 'draft' } }) });
    const find = (value) => assemblies.find(({ _id }) => isSame(_id, value));
    const budgets = condo.type === 'sci' ? [] : await this.container.get('budget').getAll(condo._id);
    return { plan, list, find, budgets };
  }

  /** The planned works with their state: planned, proposed, voted, refused or done. */
  getWorks({ list, find, budgets }) {
    return list.map(({ _id, type, title, date, planned, cost, company, target, note, document, assembly: assemblyid, agendaitem, budget: budgetid }) => {
      const assembly = find(assemblyid);
      const budget = budgets.find((item) => budgetid && isSame(item._id, budgetid));
      const decision = getDecision(assembly, agendaitem);
      const day = planned || date;
      return {
        _id, title, date: day, year: day.getUTCFullYear(), cost, company, target, note, document,
        // Without Syncoop, the works with a budget were voted
        state: type === 'planned' ? decision || (budget ? 'voted' : 'planned') : 'done', ...(type !== 'planned' && { done: date }),
        ...(decision && { assembly: { _id: assembly._id, label: assembly.label, date: assembly.date } }), ...(budget && { budget: { _id: budget._id, label: budget.label, amount: budget.amount } })
      };
    }).sort((a, b) => a.date - b.date);
  }

  /** What pays for the works which have a budget. */
  async addFunding(condo, works) {
    if (!works.some(({ budget }) => budget)) {
      return;
    }
    const closing = this.container.get('closing');
    const data = await closing.load(condo);
    const calls = closing.getAllCalls(data);
    for (const { budget } of works.filter((item) => item.budget)) {
      const getFunding = (type) => sum(data.fundings.filter((item) => item.type === type && isSame(item.budget, budget._id)).map(({ amount }) => amount));
      Object.assign(budget, {
        called: sum(calls.filter((call) => isSame(call.budget, budget._id)).map(({ amount }) => amount)), loan: getFunding('loan'), subsidy: getFunding('subsidy'), worksfund: getFunding('worksfund'),
        spent: data.exercises.length > 0 ? closing.getWorksCost(data, budget, data.exercises.at(-1)) : 0
      });
    }
  }

  /** Decision about the plan itself, in the application or before it. */
  getAdoption({ plan, find }) {
    if (!plan) {
      return { state: 'none' };
    }
    const assembly = find(plan.assembly);
    const decision = getDecision(assembly, plan.agendaitem);
    if (decision) {
      return { state: { voted: 'adopted' }[decision] || decision, amount: plan.amount, date: assembly.date, assembly: { _id: assembly._id, label: assembly.label } };
    }
    return plan.adopted ? { state: 'adopted', amount: plan.amount, date: plan.adopted } : { state: 'none' };
  }

  /** Money of the works fund, and the smallest payment of the law. */
  async getFund(condo, budgets, adoption) {
    const total = (type) => sum(budgets.filter((budget) => budget.type === type).map(({ amount }) => amount));
    const regular = total('regular');
    const minimum = Math.max(roundAmount(regular * FUND.budget), adoption.state === 'adopted' ? roundAmount(adoption.amount * FUND.plan) : 0);
    const yearly = total('worksfund');
    const pause = await suspended(condo._id);
    return { ...(pause && { pausedUntil: pause.until }), balance: await this.container.get('funding').getWorksFund(condo._id), regular, yearly, minimum, missing: pause ? 0 : Math.max(0, roundAmount(minimum - yearly)) };
  }

  async getPlan(condo, manager = true) {
    const context = await this.getContext(condo, manager);
    const works = this.getWorks(context);
    await this.addFunding(condo, works);
    const adoption = this.getAdoption(context);
    const current = getToday().getUTCFullYear();
    const open = works.filter(isOpen);
    const from = Math.min(current, ...open.map(({ year }) => year));
    const to = Math.max(current + YEARS - 1, ...open.map(({ year }) => year));
    const fund = condo.type === 'sci' ? undefined : await this.getFund(condo, context.budgets, adoption);
    const years = [];
    let left = fund?.balance ?? 0;
    for (let year = from; year <= to; ++year) {
      const own = works.filter((item) => item.year === year);
      const cost = sum(own.filter(isOpen).map((item) => item.cost || 0));
      const item = { year, works: own, cost };
      if (fund) {
        // The fund is only an order of magnitude: the works with a budget are paid by their own calls, and the payments of this year are partly in it
        const free = sum(own.filter((work) => isOpen(work) && !work.budget).map((work) => work.cost || 0));
        const available = roundAmount(left + (year > current ? fund.yearly : 0) - free);
        left = Math.max(0, available);
        Object.assign(item, { fund: left, tocall: Math.max(0, -available) });
      }
      years.push(item);
    }
    return { adoption, years, total: sum(open.map(({ cost = 0 }) => cost)), ...(fund && { fund }) };
  }

  async getDraft(condo, assemblyid) {
    const assembly = assemblyid && await this.container.get('assembly').getById(condo._id, sci.toId(assemblyid));
    if (!assembly) {
      throw new InvalidRequestError('Unknown assembly.');
    }
    return assembly;
  }

  /** Add the works, or the whole plan, to the agenda of an assembly which is still prepared. The result comes from its votes. */
  async propose(condo, { assembly: assemblyid, majority }, entryid = undefined) {
    return runAlone('worksplan' + condo._id, async () => {
      const assembly = await this.getDraft(condo, assemblyid);
      const context = await this.getContext(condo);
      const works = this.getWorks(context);
      const work = entryid && works.find(({ _id }) => isSame(_id, entryid));
      if (entryid && !work) {
        return null;
      }
      const amount = sum(works.filter(isOpen).map(({ cost = 0 }) => cost));
      if (work ? !['planned', 'refused'].includes(work.state) : this.getAdoption(context).state === 'proposed') {
        throw new RuleError('plan_proposed', 'It is already on an agenda, or decided.');
      }
      if (!work && !works.some(isOpen)) {
        throw new RuleError('plan_empty', 'There are no planned works.');
      }
      const { language, texts, money } = await this.getTools(condo);
      const describe = ({ title, year, cost }) => [year, title, cost !== undefined && money(cost)].filter(Boolean).join(' - ');
      const { _id: agendaitem } = await this.container.get('assembly').createAgendaItem(condo._id, assembly._id, {
        level: 0, state: 'opened', majority: majority || 'absolute',
        label: work ? texts.worksplan_works + ' ' + work.title : texts.worksplan_adoption,
        description: work
          ? [describe(work), work.company, work.note].filter(Boolean).join('\n')
          : [...works.filter(isOpen).map(describe), texts.worksplan_total + ' ' + money(amount)].join('\n')
      });
      this.logger.info('Adding planned works to assembly #' + assembly._id + ' in ' + language);
      const link = { assembly: assembly._id, agendaitem };
      if (work) {
        await logentries.set(condo._id, work._id, link);
      } else {
        await worksplans.collection.update({ condo: condo._id }, { $set: { ...link, amount }, $unset: { adopted: '' }, $setOnInsert: { created: new Date() } }, { upsert: true });
      }
      return { _id: agendaitem, assembly: assembly._id };
    });
  }

  /** The plan was adopted outside the application, or was not. */
  async setAdoption(condo, { date, amount }) {
    if (!date) {
      return { deleted: (await worksplans.remove(condo._id, {})).deleted || 1 };
    }
    const { adopted, amount: total } = worksplans.validate({ condo: condo._id, adopted: date, amount: amount ?? 0 });
    if (toDay(adopted) > getToday()) {
      throw new RuleError('date_future', 'The date cannot be in the future.');
    }
    await worksplans.collection.update({ condo: condo._id }, { $set: { adopted: toDay(adopted), amount: roundAmount(total) }, $unset: { assembly: '', agendaitem: '' }, $setOnInsert: { created: new Date() } }, { upsert: true });
    return { saved: 1 };
  }

  /** The voted works get their budget, or one which exists already. Then come the calls for funds, the loans and the subsidies, as for any other works. */
  async setBudget(condo, entryid, { budget: budgetid, amount } = {}) {
    if (condo.type === 'sci') {
      throw new InvalidRequestError('An SCI has no budgets.');
    }
    return runAlone('worksplan' + condo._id, async () => {
      const context = await this.getContext(condo);
      const work = this.getWorks(context).find(({ _id }) => isSame(_id, entryid));
      if (!work) {
        return null;
      }
      if (['proposed', 'refused'].includes(work.state)) {
        throw new RuleError('plan_unvoted', 'The assembly did not accept these works.');
      }
      let budget = budgetid && context.budgets.find(({ _id, type }) => type === 'exceptional' && isSame(_id, budgetid));
      if (budgetid && !budget) {
        throw new InvalidRequestError('Unknown budget.');
      }
      if (!budget) {
        const value = Number(amount ?? work.cost);
        if (work.budget || !(value > 0)) {
          throw new InvalidRequestError('The works have a budget, or no cost.');
        }
        budget = await this.container.get('budget').createBudget(condo._id, { label: work.title, type: 'exceptional', amount: value, division: { type: 'fraction' } });
      }
      await logentries.set(condo._id, work._id, { budget: id(budget._id.toString()) });
      return { _id: budget._id };
    });
  }

  async getTools(condo) {
    const language = await this.container.get('hoa').getLanguage(condo);
    return { language, texts: getTexts({ language }), money: (amount) => amount.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { style: 'currency', currency: 'EUR' }) };
  }

  /** The plan as a document, for the assembly: everybody can read it. */
  async createDocument(condo) {
    const { html, name } = await this.getDocument(condo);
    return this.container.get('logbook').writeDocument(condo, html, name);
  }

  async getDocument(condo) {
    const { language, texts, money } = await this.getTools(condo);
    const today = getToday();
    const plan = await this.getPlan(condo, false);
    const html = render({
      language, condo, plan: { ...plan, years: plan.years.filter(({ works }) => works.length > 0) }, places: await this.container.get('logbook').getPlaceNames(condo, texts), t: (key) => texts[key],
      date: formatDay(today, language), day: (date) => formatDay(date, language), money: (amount) => (amount === undefined ? '' : money(amount))
    });
    return { html, name: texts.worksplan + ' ' + today.toISOString().slice(0, 10) };
  }
}
