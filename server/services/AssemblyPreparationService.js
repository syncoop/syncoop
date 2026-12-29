import { id as newId } from '../db/connection.js';
import { createHash } from 'node:crypto';
import * as assemblies from '../db/assemblies.js';
import { suppliers } from '../db/management.js';
import { governance } from './GovernanceService.js';
import { getVariableKeys, variableNames } from './assemblytemplates.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { defaults, decisionLabels, termDates, budgetPeriod } from './assemblydefaults.js';
import { getResults } from './AssemblyService.js';

const marker = /\[À compléter : ([^\]]+)\]/g;
const number = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = date => new Date(date).toISOString().slice(0, 10);
const stamp = assembly => createHash('sha256').update(JSON.stringify([assembly.agenda, assembly.preparation])).digest('hex');

function cents(value) {
  const amount = String(value).replace(/\s/g, '').replace(',', '.');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount)) throw new InvalidRequestError('Invalid amount.');
  return Math.round(Number(amount) * 100);
}

function gross(net, rate) {
  const basis = cents(rate);
  if (basis > 10000) throw new InvalidRequestError('Invalid VAT rate.');
  // Round the tax to the nearest cent, even for half-cent amounts.
  const amount = BigInt(cents(net));
  return Number(amount + (amount * BigInt(basis) + 5000n) / 10000n) / 100;
}

function inferredRate(net, total) {
  if (net == null || total == null || net === '' || total === '' || !cents(net)) return undefined;
  const rate = Math.round((cents(total) / cents(net) - 1) * 10000) / 100;
  return rate >= 0 && rate <= 100 && cents(gross(net, rate)) === cents(total) ? rate : undefined;
}

function kind(key) {
  if (/\.(debut|fin|date|appel)$/.test(key)) return 'date';
  if (/\.(montant|ht|ttc|charges|cotisation|fonds|cout|provision|prix|budget)$|^seuil\./.test(key)) return 'money';
  if (key === 'financement.cle') return 'share';
  if (['conseil.candidat', 'benevole.nom', 'controleur.nom', 'privatif.demandeur'].includes(key)) return 'owner';
  if (/\.(prestataire|entreprise|notaire|operateur)$|^(maitrise|avocat)\.nom$/.test(key)) return 'supplier';
  return 'text';
}

// Only reuse a recipe while the text still matches the last rendering.
// Custom and partially edited resolutions keep their text and get local fields.
export function fieldsFor(assembly) {
  const rows = [];
  for (const item of assembly.agenda.filter(i => i.state === 'opened')) {
    const id = String(item._id);
    const saved = assembly.preparation?.rows.find(r => r.id === id && r.rendered === item.description);
    const pattern = saved?.pattern ?? item.description;
    const keys = getVariableKeys(pattern);
    const fields = [...pattern.matchAll(marker)].map(([, hint], index) => {
      const key = keys?.[index] || (variableNames.has(hint) ? hint : 'local' + index);
      const name = key === 'comptes.fin' ? key : id + ':' + key;
      return { key, name, hint, type: kind(key), value: saved?.values[index] ?? '' };
    });
    if (fields.length) {
      const repeat = { 'conseil.candidat': 'candidate', 'devis.entreprise': 'quote' }[fields[0].key];
      const net = keys && fields.find(f => f.key.endsWith('.ht'));
      if (net) {
        const total = fields.find(f => f.key.endsWith('.ttc'));
        total.net = net.name;
        total.rate = saved?.rate ?? inferredRate(net.value, total.value);
      }
      rows.push({ id, label: item.label, pattern, fields, repeat });
    }
  }
  return rows;
}

function format(type, value) {
  if (type === 'date') {
    if (!/^\d{4}-\d\d-\d\d$/.test(value) || !Number.isFinite(Date.parse(value)) || day(value) !== value) {
      throw new InvalidRequestError('Invalid date.');
    }
    return value.split('-').reverse().join('/');
  }
  if (type === 'money') {
    return number.format(cents(value) / 100);
  }
  return value;
}

export default class AssemblyPreparationService {
  constructor(container) {
    this.container = container;
  }

  async load(condoid, assemblyid) {
    const assembly = await this.container.get('assembly').getById(condoid, assemblyid);
    if (assembly?.state !== 'draft') throw new RuleError('assembly_state', 'Only a draft can be prepared.');
    return assembly;
  }

  async options(assembly) {
    const { condo, preparation } = assembly;
    const rows = fieldsFor(assembly);
    const fields = rows.flatMap(row => row.fields);
    const has = type => fields.some(field => field.type === type);
    const financial = fields.some(field => /^(comptes|fonds|budget)\./.test(field.key));
    const terms = fields.some(f => /^(syndic|provisoire|conseil|benevole)\./.test(f.key));
    const organisation = fields.some(f => ['syndic.candidat', 'provisoire.nom', 'revocation.syndic'].includes(f.key));
    const history = fields.some(f => /^(seuil\.|syndic\.ht|provisoire\.ht)/.test(f.key));
    const [exercises, budgets, companies, keys, estates, previous, hoa] = await Promise.all([
      financial || terms ? this.container.get('accounting').getAllExercises(condo) : [],
      financial ? this.container.get('budget').getAll(condo) : [],
      has('supplier') ? suppliers.getAll(condo) : [],
      has('share') ? this.container.get('sharekey').getAll(condo) : [],
      fields.some(f => f.key === 'privatif.demandeur') ? this.container.get('condominium').getAllEstates(condo) : [],
      history ? assemblies.previousDecisions(condo, assembly.date, decisionLabels) : [],
      organisation ? this.container.get('condominium').getById(condo).then(c => this.container.get('hoa').getById(c.hoa)) : undefined
    ]);
    const proposals = defaults(assembly, hoa, previous, getResults);
    const suggestions = Object.fromEntries(fields.filter(f => proposals[f.key]).map(f => [f.key, proposals[f.key]]));
    const { current } = await governance(condo);
    for (const record of current) {
      const assign = (key, value) => {
        if (value != null && fields.some(f => f.key === key) && (!suggestions[key]?.date || day(suggestions[key].date) < record.start)) suggestions[key] = { value, source: 'governance' };
      };
      if (record.type === 'consultation') assign('seuil.consultation', record.amount);
      if (record.type === 'competition') assign('seuil.concurrence', record.amount);
      if (record.type === 'manager' && !fields.some(f => f.key === 'revocation.syndic')) {
        assign('syndic.candidat', record.name);
        assign('syndic.ht', record.ht);
        assign('syndic.ttc', record.amount);
      }
    }
    for (const type of ['regular', 'worksfund']) {
      const lines = budgets.filter(b => b.type === type);
      if (lines.length) suggestions[type === 'regular' ? 'budget.montant' : 'fonds.cotisation'] =
        lines.reduce((total, b) => total + Math.round(b.amount * 100), 0) / 100;
    }
    for (const field of fields.filter(f => f.net)) {
      const netKey = field.key.replace(/\.ttc$/, '.ht');
      field.rate ??= inferredRate(suggestions[netKey]?.value, suggestions[field.key]?.value) ?? 20;
      delete suggestions[field.key];
    }
    return {
      suggestedBudget: fields.some(f => f.key === 'budget.debut') ? budgetPeriod(assembly, exercises) : null,
      rows, version: stamp(assembly), suggestions, terms: terms && termDates(assembly, exercises),
      accounts: preparation?.accounts, budget: preparation?.budget,
      exercises: exercises.filter(e => e.state !== 'canceled').map(e => ({
        id: String(e._id), label: e.label, state: e.state, approved: !!e.approval, start: day(e.fromdate), end: day(e.todate)
      })).sort((a, b) => b.start.localeCompare(a.start)),
      lots: Object.fromEntries(estates.map(e => [String(e._id), e.num])),
      suppliers: companies.map(c => c.name), keys: keys.map(k => k.label)
    };
  }

  async apply(assembly, { version, values, accounts, budget, preview, copies = {}, rates = {} }) {
    const conflict = () => { throw new RuleError('assembly_changed', 'The agenda changed.'); };
    if (version !== stamp(assembly)) conflict();
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw new InvalidRequestError('Missing values.');
    const exercises = accounts || budget ? await this.container.get('accounting').getAllExercises(assembly.condo) : [];
    const closed = exercises.find(e => String(e._id) === accounts && e.state === 'closed');
    const proposed = exercises.find(e => String(e._id) === budget && ['opened', 'draft'].includes(e.state));
    if ((accounts && !closed) || (budget && !proposed)) {
      throw new InvalidRequestError('Invalid exercise.');
    }
    const definitions = fieldsFor(assembly);
    const rows = [];
    const render = ({ id, pattern, fields }, copy) => {
      const raw = fields.map(({ name, key, value: initial }) => {
        const input = copy ? name + ':' + copy : name;
        const value = Object.hasOwn(values, input) ? values[input] ?? '' : copy ? '' : initial;
        if (closed && key === 'comptes.fin') return day(closed.todate);
        if (proposed && key === 'budget.debut') return day(proposed.fromdate);
        if (proposed && key === 'budget.fin') return day(proposed.todate);
        if (typeof value !== 'string' || value.length > 3000 || value.includes('[À compléter')) throw new InvalidRequestError('Invalid field.');
        return value.trim();
      });
      const total = fields.findIndex(f => f.net);
      let rate;
      if (total !== -1) {
        const field = fields[total];
        const net = raw[fields.findIndex(f => f.name === field.net)];
        rate = rates?.[id] ?? field.rate ?? 20;
        if (!['string', 'number'].includes(typeof rate)) throw new InvalidRequestError('Invalid VAT rate.');
        const calculated = gross(net || '0', rate);
        rate = cents(rate) / 100;
        raw[total] = net ? String(calculated) : '';
      }
      let index = 0;
      const rendered = pattern.replace(marker, original => {
        const value = raw[index];
        const field = fields[index++];
        return value ? format(field.type, value) : original;
      });
      const key = fields[0].key;
      return { id, pattern, rendered, values: raw, ...(rate !== undefined && { rate }), ...(key.startsWith('seuil.') && { threshold: key }) };
    };
    if (!copies || typeof copies !== 'object') throw new InvalidRequestError('Invalid copies.');
    const agenda = assembly.agenda.flatMap(item => {
      const definition = definitions.find(r => r.id === String(item._id));
      if (!definition) return [item];
      const count = copies[definition.id] ?? 0;
      if (!Number.isInteger(count) || count < 0 || count > 50 || (count && !definition.repeat)) {
        throw new InvalidRequestError('Invalid copies.');
      }
      return Array.from({ length: count + 1 }, (_, index) => {
        const row = render(definition, index);
        const _id = index ? newId() : item._id;
        rows.push({ ...row, id: String(_id) });
        return { ...item, _id, description: row.rendered };
      });
    });
    if (preview === true) return { rows };
    const uses = key => definitions.some(d => d.fields.some(f => f.key === key));
    const saved = {
      rows,
      accounts: uses('comptes.fin') ? accounts || null : null,
      budget: uses('budget.debut') ? budget || null : null
    };
    if (!(await assemblies.savePreparation(assembly, agenda, saved)).matched) conflict();
    return { ok: true };
  }
}
