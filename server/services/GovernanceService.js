import Joi from 'joi';
import db, { id } from '../db/connection.js';
import * as voted from '../db/votedbudgets.js';
import { getResults } from './AssemblyService.js';
import { getVariableKeys } from './assemblytemplates.js';
import { getDay } from './assemblyrules.js';
import { change } from './lock.js';
import { InvalidRequestError, RuleError } from './errors.js';

const records = db.get('governance');
records.createIndex({ condo: 1, assembly: 1, item: 1 }, { unique: true, partialFilterExpression: { assembly: { $exists: true } } });
const same = (a, b) => String(a) === String(b);
const doneForBudget = (actions, budget) => actions.some(a => a.type === 'calls' && same(a.done?.budget, budget));
const amount = text => Number(String(text).replace(/\s/g, '').replace(',', '.'));
const iso = date => new Date(date).toISOString().slice(0, 10);
const fail = () => { throw new RuleError('decision_invalid', 'Check the selected decisions and their targets.'); };
const day = Joi.string().isoDate().strict().pattern(/^\d{4}-\d\d-\d\d$/);
const manual = Joi.object({
  type: Joi.string().valid('manager', 'member', 'chair', 'consultation', 'competition', 'video').required(),
  start: day.required(), end: day, name: Joi.string().trim().max(500), amount: Joi.number().min(0).precision(2).strict(),
  enabled: Joi.boolean(), note: Joi.string().trim().max(1000).allow('')
});
const mandates = ['manager', 'member', 'chair'];

export async function governance(condo) {
  const history = await records.find({ condo }, { sort: { start: -1, created: -1 } });
  const today = getDay(new Date());
  const current = [];
  const seen = new Set();
  for (const record of history) {
    if (record.start > today || ![...mandates, 'consultation', 'competition', 'video'].includes(record.type)) continue;
    const key = record.type === 'member' ? 'member:' + record.name.toLowerCase() : record.type;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!record.end || record.end >= today) current.push(record);
  }
  return { history, current, today };
}

function effect(assembly, item, data) {
  const start = getDay(assembly.date);
  for (const prefix of ['syndic', 'autreSyndic', 'provisoire', 'benevole']) {
    if (data[prefix + '.debut']) return {
      type: 'manager', name: data[prefix + '.candidat'] || data[prefix + '.nom'],
      start: data[prefix + '.debut'], end: data[prefix + '.fin'],
      ...(data[prefix + '.ttc'] && { amount: amount(data[prefix + '.ttc']), ht: amount(data[prefix + '.ht']) })
    };
  }
  if (data['conseil.candidat']) return { type: 'member', start, end: data['conseil.fin'],
    name: data['conseil.candidat'] === 'le candidat déclaré en séance' ? '' : data['conseil.candidat'] };
  if (data['seuil.consultation']) return { type: 'consultation', start, amount: amount(data['seuil.consultation']) };
  if (data['seuil.concurrence']) return { type: 'competition', start, amount: amount(data['seuil.concurrence']) };
  if (data['visio.offre']) return { type: 'video', start, enabled: true, note: item.description };
  if (data['comptes.charges']) return { type: 'accounts', start, closing: data['comptes.fin'] };
  if (data['budget.montant']) return { type: 'budget', start, year: Number(data['budget.fin'].slice(0, 4)), amount: amount(data['budget.montant']) };
  if (data['fonds.cotisation']) return { type: 'fund', start, amount: amount(data['fonds.cotisation']) };
  if (data['travaux.montant']) return { type: 'works', start, name: data['travaux.description'], amount: amount(data['travaux.montant']) };
  if (data['financement.echeances']) return { type: 'calls', start, reserve: amount(data['financement.fonds']), note: item.description };
}

export default class GovernanceService {
  constructor(container) {
    this.container = container;
  }

  record(condo, user, body) {
    const { error, value } = manual.validate(body);
    if (error || iso(value.start) !== value.start || (value.end && (iso(value.end) !== value.end || value.end < value.start)) ||
        (mandates.includes(value.type) && (!value.name || !value.end)) ||
        (['competition', 'consultation'].includes(value.type) && value.amount == null) ||
        (value.type === 'video' && typeof value.enabled !== 'boolean')) throw new InvalidRequestError('Invalid record.');
    return records.insert({ ...value, condo: condo._id, created: new Date(), actor: user });
  }

  async decisions(condo, assemblyid) {
    const assembly = await this.container.get('assembly').getById(condo._id, assemblyid);
    if (assembly?.state !== 'closed' || assembly.region !== 'fr') return null;
    const done = await records.find({ condo: condo._id, assembly: assembly._id });
    const results = getResults(assembly).items;
    const actions = [];
    for (const item of assembly.agenda) {
      if (item.state !== 'opened' || item.ended || !results.some(r => same(r.agendaitem, item._id) && r.adopted)) continue;
      const row = assembly.preparation?.rows.find(r => same(r.id, item.secondof || item._id) && r.rendered === item.description);
      const keys = row && getVariableKeys(row.pattern);
      const values = keys && Object.fromEntries(keys.map((key, index) => [key, row.values[index]]));
      const decision = values && !item.description.includes('[À compléter') && !item.amended && effect(assembly, item, values);
      actions.push({ item: item._id, label: item.label, description: item.description, mention: item.mention,
        done: done.find(d => same(d.item, item._id)), ...(decision || { type: 'manual' }) });
    }
    const has = type => actions.some(a => a.type === type && !a.done);
    const exercises = has('accounts') ? await this.container.get('accounting').getAllExercises(condo._id, 'closed') : [];
    const budgets = has('fund') ? await this.container.get('budget').getAll(condo._id, 'worksfund') : [];
    const numbers = has('budget') ? await this.container.get('accounting').getAllAccountingNumbers(condo.region, 'expense', undefined, null) : [];
    const known = has('budget') ? await voted.getAll(condo._id) : [];
    const keys = has('budget') || has('works') ? await this.container.get('sharekey').getAll(condo._id) : [];
    for (const a of actions) {
      if (a.type === 'fund' && budgets.length > 1) a.blocked = true;
      if (a.type === 'accounts') {
        const exercise = exercises.find(e => iso(e.todate) === a.closing && (!assembly.preparation.accounts || same(e._id, assembly.preparation.accounts)));
        a.exercise = exercise?._id;
        a.blocked = !exercise || !!exercise.approval;
      }
      if (a.type === 'budget') {
        a.lines = known.find(v => v.year === a.year)?.lines || [];
        a.blocked = a.lines.length > 0 && Math.round(a.amount * 100) !== Math.round(a.lines.reduce((n, l) => n + l.amount, 0) * 100);
      }
    }
    return { actions, budgets: budgets.map(({ _id, label, amount }) => ({ _id, label, amount })),
      numbers: numbers.filter(n => !/^(661|67|68)/.test(n.code)).map(({ _id, label, code }) => ({ _id, label: code + ' ' + label })),
      keys: keys.map(({ _id, label }) => ({ _id, label })) };
  }

  async apply(condo, assemblyid, user, choices) {
    if (!Array.isArray(choices) || !choices.length || new Set(choices.map(c => c?.item)).size !== choices.length) fail();
    return change(condo._id, async () => {
      const plan = await this.decisions(condo, assemblyid);
      if (!plan) fail();
      const selected = choices.map(choice => {
        const action = plan.actions.find(a => String(a.item) === choice?.item);
        if (!action || action.done || action.blocked || action.type === 'manual') fail();
        return { action, choice };
      });
      const seen = new Set();
      for (const { action, choice } of selected.sort((a, b) => Number(a.action.type === 'calls') - Number(b.action.type === 'calls'))) {
        const { item, label, type, start, end, amount: total } = action;
        const entry = { condo: condo._id, assembly: id(assemblyid), item, label, type, start, actor: user, created: new Date() };
        if (total != null) {
          if (!Number.isFinite(total) || total < 0) fail();
          entry.amount = total;
        }
        if (seen.has(type) && !['member', 'works'].includes(type)) fail();
        seen.add(type);
        if (mandates.includes(type)) {
          const name = action.name || (typeof choice.name === 'string' && choice.name.trim());
          if (!name || name.length > 500 || !end || end < start) fail();
          Object.assign(entry, { name, end, ...(action.ht != null && { ht: action.ht }) });
        } else if (type === 'video') {
          Object.assign(entry, { enabled: true, note: action.note });
        } else if (type === 'accounts') {
          const result = await this.container.get('closing').approve(condo, action.exercise, { state: 'approved', date: start, assembly: assemblyid });
          if (!result?.matched) fail();
          entry.target = action.exercise;
        } else if (type === 'budget') {
          entry.year = action.year;
          if (!action.lines.length) {
            const lines = choice.lines;
            if (!Array.isArray(lines) || !lines.length || lines.some(l => !plan.numbers.some(n => String(n._id) === l.number) ||
                (l.key && !plan.keys.some(k => String(k._id) === l.key)) || !Number.isFinite(l.amount) || l.amount < 0 ||
                Math.round(l.amount * 100) / 100 !== l.amount) ||
                lines.reduce((n, l) => n + Math.round(l.amount * 100), 0) !== Math.round(total * 100)) fail();
            await this.container.get('closing').saveVoted(condo, action.year, lines.map(({ number, amount, key }) => ({ number, amount, ...(key && { key }) })));
          }
        } else if (type === 'fund' || type === 'works') {
          const service = this.container.get('budget');
          if (type === 'fund' && plan.budgets.length) {
            const target = plan.budgets.find(b => String(b._id) === choice.target);
            if (!target || target.amount !== choice.previous) fail();
            const old = await service.getBudget(condo._id, target._id);
            await service.updateBudget(condo._id, target._id, { label: old.label, amount: total, type: old.type, division: old.division });
            entry.target = target._id;
          } else {
            if (choice.key && !plan.keys.some(k => String(k._id) === choice.key)) fail();
            const division = choice.key ? { type: 'key', key: choice.key } : { type: 'fraction' };
            const created = await service.createBudget(condo._id, { type: type === 'works' ? 'exceptional' : 'worksfund', label: action.name || label, amount: total, division });
            entry.target = created._id;
          }
        } else if (type === 'calls') {
          const works = plan.actions.find(a => a.type === 'works' && String(a.item) === choice.works);
          const budget = works?.done && await this.container.get('budget').getBudget(condo._id, works.done.target);
          if (!budget || doneForBudget(plan.actions, budget._id) || budget.amount !== works.amount || !Number.isInteger(choice.splits) || choice.splits < 1 || choice.splits > 36 ||
              !Number.isFinite(action.reserve) || action.reserve < 0 || action.reserve >= works.amount) fail();
          const draft = await this.container.get('fundraising').createFundraising(condo._id, {
            budgets: [budget._id], label, splits: choice.splits
          }, action.reserve);
          entry.target = draft._id;
          entry.budget = budget._id;
          entry.amount = Math.round((budget.amount - action.reserve) * 100) / 100;
        }
        action.done = await records.insert(entry);
      }
      return { applied: selected.length };
    });
  }
}
