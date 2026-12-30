import Joi from 'joi';
import db, { id } from '../db/connection.js';
import { contracts, logentries } from '../db/management.js';
import { getContractDates } from './SupplierService.js';
import { getAgenda, getVariableKeys } from './assemblytemplates.js';
import { getTexts } from './texts.js';
import { getDay } from './assemblyrules.js';
import { addDays, addMonths, getToday, toDay } from './scirules.js';
import { InvalidRequestError } from './errors.js';

const records = db.get('obligations');
records.createIndex({ condo: 1, created: -1 });
const oid = Joi.string().hex().length(24);
const date = Joi.string().isoDate().strict().pattern(/^\d{4}-\d\d-\d\d$/)
  .custom((value, helpers) => iso(value) === value ? value : helpers.error('any.invalid'));
const choice = Joi.string().valid('yes', 'no');
const profile = Joi.object({
  action: Joi.valid('configure').required(), building: oid.required(), residential: choice, built: date,
  reception: date, filed: date, issued: date, lifts: Joi.number().integer().min(0).max(100),
  heating: choice, water: choice, boiler: choice, name: Joi.string().trim().max(80)
});
const event = Joi.object({
  key: Joi.string().max(100).required(), action: Joi.string().valid('done', 'exclude', 'reset', 'mute', 'resume').required(),
  date, note: Joi.string().trim().max(1000), document: oid, source: oid, grade: Joi.string().valid(...'ABCDEFG')
});
const fail = () => { throw new InvalidRequestError('Invalid obligation or evidence.'); };
const supported = condo => condo.type !== 'sci' && condo.region === 'fr';
const iso = value => new Date(value).toISOString().slice(0, 10);
const before = (value, threshold) => value ? value < threshold : undefined;
const housing = (p, rule) => p.residential === 'yes' ? rule : p.residential === 'no' ? false : undefined;
const targets = { dpe: 'dpe.ttc', plan: 'projetPlan.ttc', fund: 'fonds.cotisation' };
// Generated documents only. Older versions used the translated title and the snapshot date.
function snapshot(documents, kind) {
  const titles = ['fr', 'en'].map(language => getTexts({ language })[kind]);
  return documents.find(d => d.category === 'maintenance' && !d.uploaded && d.created &&
    titles.includes(d.name.slice(0, -11)) && / \d{4}-\d\d-\d\d$/.test(d.name));
}

const rules = {
  insurance: ['Responsabilité civile du syndicat', 'Loi 1965 art. 9-1', 'suppliers'],
  register: ['Registre national', 'CCH R. 711-10', 'details'],
  sheet: ['Fiche synthétique', 'Loi 1965 art. 8-2', 'document'],
  book: ['Carnet d’entretien', 'Loi 1965 art. 18', 'logbook'],
  dpe: ['DPE collectif', 'CCH L. 126-31', 'logbook'],
  plan: ['Projet de plan pluriannuel de travaux', 'Loi 1965 art. 14-2', 'worksplan'],
  fund: ['Fonds de travaux', 'Loi 1965 art. 14-2-1', 'worksplan'],
  asbestos: ['Dossier technique amiante', 'CSP R. 1334-29-5', 'logbook'],
  lead: ['Plomb des parties communes', 'CSP L. 1334-8', 'logbook'],
  boiler: ['Entretien de la chaudière', 'C. env. R. 224-41-4', 'logbook'],
  heat: ['Individualisation du chauffage', 'CCH L. 174-3', 'meters'],
  lift: ['Contrôle technique ascenseur', 'CCH R. 134-11', 'logbook'],
  maintenance: ['Entretien ascenseur', 'CCH R. 134-6', 'suppliers'],
  notify: ['Notification du PV', 'Loi 1965 art. 42', 'meeting']
};

export default class ObligationService {
  constructor(container) {
    this.container = container;
  }

  async declare(condo, user, body) {
    if (!supported(condo)) return null;
    const configure = body.action === 'configure';
    const { error, value } = (configure ? profile : event).validate(body);
    if (error) fail();
    const data = await this.read(condo);
    if (configure) {
      if (!data.buildings.some(b => b.id === value.building)) fail();
    } else {
      const row = data.rows.find(r => r.key === value.key);
      if (!row || (value.document && !data.documents.some(d => d.id === value.document))) fail();
      if (value.action === 'exclude' && (!value.note || row.automatic)) fail();
      if (value.action === 'done') {
        if (row.automatic || (value.grade && row.kind !== 'dpe')) fail();
        if (row.sources && value.source) {
          if (!row.sources.some(s => s.id === value.source)) fail();
        } else if (value.source) fail();
        if (!value.source && (!value.date || ['insurance', 'maintenance'].includes(row.kind))) fail();
        if (value.date && (value.source || toDay(value.date) > getToday())) fail();
      } else if (value.source || value.date || value.grade) fail();
      for (const field of ['document', 'source']) if (value[field]) value[field] = id(value[field]);
    }
    await records.insert({ condo: condo._id, user, created: new Date(), ...value });
    return { saved: true };
  }

  async read(condo, detail = true) {
    if (!supported(condo)) return null;
    const scope = { condo: condo._id };
    const history = await records.find(scope, { sort: { created: -1, _id: -1 } });
    const configured = history.some(h => h.action === 'configure');
    if (!detail && !history.length) return null;
    const today = getToday();
    const service = this.container.get('worksplan');
    const [sets, logs, agreements, documents, exercises, meetings, apartments, context] = await Promise.all([
      this.container.get('condominium').getAllEstatesets(condo._id),
      logentries.getAll(condo._id, { type: { $in: ['diagnostic', 'maintenance'] } }, { date: -1 }),
      contracts.getAll(condo._id),
      db.get('documents').find(detail ? scope : { ...scope, category: { $in: ['immatriculation', 'maintenance'] }, uploaded: { $ne: true } },
        { sort: { created: -1 }, projection: { name: 1, created: 1, category: 1, uploaded: 1 } }),
      this.container.get('accounting').getAllExercises(condo._id, 'closed'),
      db.get('assemblies').find({ ...scope, state: 'closed' }, { sort: { date: -1 }, limit: 5, projection: { date: 1, label: 1, minutes: 1 } }),
      db.get('estates').find({ ...scope, type: 'appartment' }, { projection: { estateset: 1 } }),
      service.getContext(condo)
    ]);
    const adoption = service.getAdoption(context);
    const book = snapshot(documents, 'logbook');
    const plan = snapshot(documents, 'worksplan');
    const buildings = sets.filter(s => s.type !== 'parking').map(s => {
      const building = String(s._id);
      const saved = history.find(h => h.building === building);
      const { _id, user, condo, created, action, ...values } = saved || { building };
      if (!values.residential && apartments.some(a => String(a.estateset) === building)) values.residential = 'yes';
      return { id: building, label: values.name || s.address?.street || building, values };
    });
    const rows = [];
    const add = (kind, applicable, building, index, auto = {}) => {
      const [title, law, link] = rules[kind];
      const key = [kind, building?.id, index].filter(Boolean).join(':');
      const events = history.filter(h => h.key === key);
      const last = events.find(h => !['mute', 'resume'].includes(h.action));
      const muted = events.find(h => ['mute', 'resume'].includes(h.action))?.action === 'mute';
      const done = last?.action === 'done' && last;
      const label = [title, building?.label, index && 'n° ' + index].filter(Boolean).join(' · ');
      const row = { key, kind, label, law, link, muted, ...auto };
      if (building && kind !== 'notify') row.building = building.id;
      if (detail) row.history = events;
      const contract = ['insurance', 'maintenance'].includes(kind);
      const log = ['dpe', 'plan', 'asbestos', 'lead', 'lift', 'boiler'].includes(kind);
      const sources = contract ? agreements.filter(a => a.type === (kind === 'insurance' ? 'insurance' : 'maintenance'))
        : log ? logs.filter(e => e.date <= today) : null;
      const source = sources?.find(s => String(s._id) === String(done?.source));
      if (sources && detail) row.sources = sources.map(s => ({ id: String(s._id), label: (s.label || s.title) + ' · ' + iso(s.date || s.startdate) }));
      if (done && !done.source && (!row.date || done.date > row.date)) {
        row.date = done.date;
        delete row.origin;
      }
      if (source) {
        delete row.origin;
        row.source = source._id;
        row.document = source.document;
        row.date = iso(source.date || source.startdate);
        if (contract) {
          const { over, end } = getContractDates(source);
          row.valid = !over && source.startdate <= today;
          row.due = end;
          row.shared = 'contract';
        }
      }
      if (row.date && log) {
        const exempt = kind === 'dpe' && row.date > '2021-07-01' && ['A', 'B', 'C'].includes(done.grade);
        const months = { lift: 60, plan: 120, dpe: exempt ? 0 : 120 }[kind];
        if (months) row.due = addMonths(row.date, months);
        if (kind === 'boiler') row.due = toDay((toDay(row.date).getUTCFullYear() + 1) + '-12-31');
        if (source?.until && (!row.due || source.until <= row.due)) {
          row.due = source.until;
          row.shared = 'log_expired';
        }
      }
      if (done?.document && (!auto.date || done.date >= auto.date)) row.document = done.document;
      if (kind === 'sheet' && row.date) row.due = addMonths(row.date, 12);
      if (kind === 'register' && row.date && row.date >= auto.since) row.due = undefined;
      if (row.date && row.since && row.date < row.since && kind === 'sheet') row.due = undefined;
      const valid = row.valid ?? (!!row.date && (!row.since || row.date >= row.since));
      row.status = last?.action === 'exclude' || applicable === false ? 'excluded'
        : applicable === undefined && !valid && !row.due && !row.assessed ? 'unknown'
          : row.due && row.due < today ? 'late'
            : row.due && row.due <= addDays(today, 60) ? 'soon'
              : valid ? 'current' : 'check';
      rows.push(row);
    };
    add('insurance', true);
    const approved = exercises.filter(e => e.approval?.date && e.approval.state !== 'refused').sort((a, b) => new Date(b.approval.date) - new Date(a.approval.date))[0];
    const since = approved && iso(approved.approval.date);
    const residential = buildings.some(b => b.values.residential === 'yes') ? true
      : buildings.length && buildings.every(b => b.values.residential === 'no') ? false : undefined;
    for (const kind of ['register', 'sheet']) {
      const prefix = kind === 'register' ? 'Attestation de mise à jour du registre ' : 'Fiche synthétique ';
      const doc = documents.find(d => !d.uploaded && d.category === 'immatriculation' && d.created &&
        d.name.startsWith(prefix) && /^\d\d-\d\d-\d{4}$/.test(d.name.slice(prefix.length)) &&
        (!approved || (d.name === prefix + iso(approved.todate).split('-').reverse().join('-') && iso(d.created) >= since)));
      const filed = approved?.registry;
      const timestamp = kind === 'register' ? filed?.date : filed?.sheet && filed.date;
      const recorded = timestamp && iso(timestamp) >= since ? iso(timestamp) : undefined;
      add(kind, residential, null, null, { since, ...(kind === 'register' && since && { due: addMonths(since, 2) }),
        ...(doc && { document: doc._id }), ...((recorded || doc) && { date: recorded || iso(doc.created), origin: 'registry' }) });
    }
    for (const meeting of meetings.filter(m => m.date)) {
      const sent = await this.container.get('guide').getSending(condo, meeting.minutes);
      add('notify', true, { id: String(meeting._id), label: meeting.label }, null, {
        automatic: true, source: meeting._id, shared: 'assembly_notify', link: 'meeting/' + meeting._id,
        document: meeting.minutes, origin: sent.count ? 'sent' : sent.pending ? 'pendingMail' : meeting.minutes ? 'unsent' : 'noMinutes',
        ...(sent.count ? { date: getDay(sent.sent) } : { due: addMonths(getDay(meeting.date), 1) })
      });
    }
    let fund;
    for (const building of buildings) {
      const p = building.values;
      add('book', true, building, null, book ? { date: book.name.slice(-10), document: book._id, origin: 'generated' } : {});
      add('dpe', housing(p, before(p.filed, '2013-01-01')), building);
      // Adoption confirms that a project exists. Reprinting the plan must not restart its ten-year cycle.
      const adopted = adoption.state === 'adopted' && adoption.date && buildings.length === 1;
      add('plan', housing(p, p.reception ? addMonths(p.reception, 180) < today : undefined), building, null, {
        ...(plan && { document: plan._id, origin: 'planPdf' }),
        ...(adopted && { date: adoption.assembly ? getDay(adoption.date) : iso(adoption.date), origin: 'adopted' })
      });
      add('asbestos', before(p.issued, '1997-07-01'), building);
      add('lead', housing(p, before(p.built, '1949-01-01')), building);
      add('boiler', p.boiler ? p.boiler === 'yes' : undefined, building);
      add('heat', housing(p, p.heating ? p.heating === 'yes' : undefined), building);
      if (p.lifts == null) {
        add('lift', undefined, building, null, { automatic: true });
        add('maintenance', undefined, building, null, { automatic: true });
      }
      for (let i = 1; i <= (p.lifts || 0); i++) {
        add('lift', true, building, i);
        add('maintenance', true, building, i);
      }
    }
    const ages = buildings.map(({ values: p }) => housing(p, p.reception ? addMonths(p.reception, 120) <= today : undefined));
    const needed = ages.includes(true) ? true : ages.length && !ages.includes(undefined) ? false : undefined;
    if (needed !== false) fund = await service.getFund(condo, context.budgets, adoption);
    const assessed = !!(fund?.yearly || fund?.pausedUntil || needed);
    add('fund', needed, null, null, { automatic: true, assessed, valid: !!fund && !!(fund.pausedUntil || (fund.regular > 0 && !fund.missing)),
      ...(assessed && { origin: fund.pausedUntil ? 'paused' : 'budget' }) });
    return { configured, buildings, rows, fund, ...(detail && { documents: documents.map(d => ({ id: String(d._id), label: d.name })) }) };
  }

  async merge(condo, items, calendar = false) {
    const data = await this.read(condo, false);
    if (!data) return items;
    const { rows, configured } = data;
    const visible = items.filter(item => {
      const related = rows.filter(r => r.shared === item.type && String(r.source) === String(item.target));
      return !related.length || related.some(r => !r.muted);
    });
    for (const row of rows) {
      if (row.muted || ['excluded', 'unknown', 'current'].includes(row.status) || (!configured && !row.source)) continue;
      if (row.shared === 'assembly_notify' && !calendar) continue;
      if (row.shared === 'contract' && row.valid && !calendar) continue;
      if (row.shared && visible.some(i => i.type === row.shared && String(i.target) === String(row.source))) continue;
      if (calendar && !row.due) continue;
      visible.push({ type: 'obligation', label: row.label, target: row.key, ...(row.due && { date: row.due }) });
    }
    if (calendar) {
      for (const row of rows.filter(r => r.status === 'current' && r.due && !r.muted && !r.shared)) {
        visible.push({ type: 'obligation', label: row.label, target: row.key, date: row.due });
      }
    }
    return visible;
  }

  async proposals(condo, assemblyid) {
    const assembly = await this.container.get('assembly').getById(condo._id, assemblyid);
    if (!assembly || assembly.state !== 'draft' || assembly.type !== 'ordinary' || !supported(condo)) return [];
    const data = await this.read(condo, false);
    if (!data?.configured) return [];
    const result = [];
    for (const [kind, field] of Object.entries(targets)) {
      const rows = data.rows.filter(r => r.kind === kind && !r.muted && ['late', 'check', 'soon'].includes(r.status));
      if (!rows.length) continue;
      const template = getAgenda('fr', 'ordinary', 'fr-old').find(i => getVariableKeys(i.description)?.includes(field));
      if (template && !assembly.agenda.some(i => i.label === template.label || i.description === template.description)) {
        result.push({ item: { ...template, level: 0 }, reasons: rows.map(r => r.label) });
      }
    }
    return result;
  }
}
