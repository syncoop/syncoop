import { officeReport } from './officeReport.js';
import { terms } from './syndic/contract.js';
import { configuration, openTasks, workspace } from './agency.js';
import { readRows } from './spreadsheet.js';
import { MIME, prepareFile } from './files.js';
import { resolutions } from './worksfund.js';
import Joi from 'joi';
import db, { id } from '../db/connection.js';
import { currentOwner, getPeople } from './owners.js';
import { allows, canAssign, permissions, specialist, portfolios, commercialProfile } from './portfolio.js';
import { InvalidRequestError } from './errors.js';
import { runAlone } from './lock.js';
import { getToday } from './scirules.js';

const records = db.get('officerecords');
records.createIndex({ condo: 1, kind: 1 });
const bills = db.get('officebills');
bills.createIndex({ hoa: 1, key: 1 }, { unique: true });
const day = date => date.toISOString().slice(0, 10);
const today = () => day(getToday());
const valid = (schema, input) => Joi.attempt(input, schema.required(), { convert: false });
const text = (size = 200) => Joi.string().trim().max(size);
const ref = Joi.string().hex().length(24).lowercase();
const date = Joi.string().pattern(/^\d{4}-\d\d-\d\d$/).custom((v, h) => {
  const d = new Date(v);
  return Number.isFinite(+d) && v >= '1900-01-01' && v <= '9998-12-31' && day(d) === v ? v : h.error('any.invalid');
});
const money = Joi.number().min(0).precision(2).max(1e9);
const base = { condo: ref.required(), title: text().required(), date: date.required(), person: ref, notes: text(5000), documents: Joi.array().items(ref).unique().max(40) };
const kinds = {
  mandate: { end: date.required(), termination: date, decision: ref, prior: text(), annual: money.required(), interval: Joi.number().valid(1, 3).required(),
    rate: money.max(100).required(), visits: Joi.number().integer().min(0).max(1000).required(), revision: date, revised: money, handover: text(3000) },
  extra: { decision: ref, works: Joi.boolean(), amount: money.positive().required(), rate: money.max(100).required(), mandate: ref.required() },
  visit: { done: Joi.boolean().required(), checks: Joi.array().items(Joi.object({ label: text().required(), ok: Joi.boolean().required(), comment: text(500) })).max(80), follow: date },
  dispute: { stage: text().valid('open', 'notice', 'court', 'agreement', 'closed').required(), amount: money.required(), costs: money.required(),
    contact: text(500), lot: ref, follow: date, payments: Joi.array().items(Joi.object({ date: date.required(), amount: money.positive().required(), paid: Joi.boolean().required() })).max(240) }
};
const check = ok => { if (!ok) throw new InvalidRequestError('Invalid portfolio, reference or period.'); };
const endOf = m => m.termination || m.end;
const overlaps = (a, b) => a.date <= endOf(b) && b.date <= endOf(a);
const validPeriod = m => m.end >= m.date && +new Date(m.end) - new Date(m.date) <= 3660 * 86400000 && endOf(m) >= m.date && endOf(m) <= m.end;
const importedMandate = Joi.object({ condo: base.condo, title: base.title, date: base.date, kind: Joi.valid('mandate').required(),
  ...Object.fromEntries(['end', 'annual', 'rate', 'interval', 'visits'].map(key => [key, kinds.mandate[key]])) });

export async function previewMandates(ctx, body, params, file) {
  check(ctx.write && ctx.types.includes('mandate') && file?.buffer?.length <= 2000000);
  const [header, ...rows] = await readRows(file.buffer);
  check(rows.length && rows.length <= 500);
  const fields = header.map(normalize);
  const columns = ['structure', 'mandat', 'debut', 'fin', 'forfait', 'tva', 'mois', 'visites'].map(key => fields.indexOf(key));
  check(columns.every(i => i >= 0) && new Set(fields).size === fields.length);
  const periods = await records.find({ ...ctx.scope, kind: 'mandate' }, { projection: { condo: 1, date: 1, end: 1, termination: 1 } });
  const number = v => /^\d+([.,]\d+)?$/.test(v) ? Number(v.replace(',', '.')) : NaN;
  return rows.map((row, i) => {
    const [structure, title, date, end, annual, rate, interval, visits] = columns.map(index => row[index]?.trim());
    const matches = ctx.condos.filter(c => String(c._id) === structure || (normalize(structure) && normalize(c.name) === normalize(structure)));
    const line = { line: i + 2, structure, title };
    if (matches.length !== 1) return { ...line, error: 'structure' };
    const condo = String(matches[0]._id);
    const data = { kind: 'mandate', condo, title, date, end, annual: number(annual), rate: number(rate), interval: number(interval), visits: number(visits) };
    if (importedMandate.validate(data, { convert: false }).error || !validPeriod(data)) return { ...line, error: 'values' };
    if (periods.some(m => String(m.condo) === condo && overlaps(m, data))) return { ...line, error: 'overlap' };
    periods.push(data);
    return { ...line, structure: matches[0].name, data };
  });
}

export async function officeContext(container, hoa, actor) {
  const owner = String(hoa.owner) === String(actor);
  const profiles = await portfolios.find({ hoa: hoa._id });
  const profile = !owner && profiles.find(p => p.user === String(actor));
  const members = await container.get('hoa').getManagers(hoa._id);
  const write = owner || hoa.users?.some(u => String(u) === String(actor)) || false;
  const entities = (await container.get('hoa').getAllCondominiums(hoa._id)).filter(c => allows(profile, c._id));
  const types = permissions[profile?.job] || Object.keys(kinds);
  const agent = commercialProfile(profile);
  const condos = agent ? [] : entities.filter(c => c.type !== 'sci');
  return { container, hoa, actor, owner, write, members: agent ? members.filter(m => String(m._id) === String(actor)) : members,
    agent, profiles, profile, entities, condos, types,
    scope: { condo: { $in: condos.map(c => c._id) }, kind: { $in: types } } };
}

export async function validatePortfolio(ctx, input, invitation = false) {
  const list = Joi.array().items(ref).unique().max(5000).required();
  const data = valid(Joi.object({ user: invitation ? Joi.forbidden() : ref.required(), all: Joi.boolean().required(), entities: list, cover: list, from: date, until: date,
    authority: text(120), start: date, expiry: date,
    job: text().valid('standard', ...Object.keys(permissions)).required() }), input);
  check(ctx.owner && (invitation || ctx.members.some(m => !m.owner && String(m._id) === data.user)));
  if (invitation || commercialProfile(data)) {
    check(!data.all && (await configuration(ctx)).activities.some(a => a !== 'syndic'));
    if (!invitation) check(ctx.hoa.users.some(u => String(u) === data.user));
  }
  if (data.job === 'agent') {
    check(data.authority && data.start && data.expiry && data.start <= data.expiry);
  } else {
    delete data.authority;
    delete data.start;
    delete data.expiry;
  }
  check(!data.cover.length || (data.from && data.until && data.from <= data.until));
  check([...data.entities, ...data.cover].every(key => ctx.entities.some(c => String(c._id) === key)));
  return data;
}

export async function assign(ctx, input) {
  const data = await validatePortfolio(ctx, input);
  const key = { hoa: ctx.hoa._id, user: data.user };
  await portfolios.update(key, { $set: { authority: null, start: null, expiry: null, ...data, from: data.from || null, until: data.until || null, actor: ctx.actor, updated: new Date() } }, { upsert: true });
  return { saved: true };
}

// Calendar periods, billed in advance. Round cumulative cents to avoid losing cents across months.
export function schedule(m) {
  const rows = [];
  if (m.kind === 'extra') return [{ from: m.date, to: m.date, amount: m.amount }];
  let cursor = m.date, cents = 0, billed = 0;
  while (cursor <= endOf(m)) {
    const start = cursor;
    const d = new Date(cursor);
    const stop = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m.interval, 1));
    while (cursor < day(stop) && cursor <= endOf(m)) {
      const current = new Date(cursor);
      const next = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 1));
      const days = new Date(+next - 86400000).getUTCDate();
      const last = [day(next), day(new Date(+new Date(endOf(m)) + 86400000)), ...(m.revision > cursor ? [m.revision] : [])].sort()[0];
      const annual = m.revision && cursor >= m.revision ? m.revised : m.annual;
      cents += Math.round(annual * 100) * ((new Date(last) - current) / 86400000) / (12 * days);
      cursor = last;
    }
    const amount = (Math.round(cents) - billed) / 100;
    billed = Math.round(cents);
    if (amount > 0) rows.push({ from: start, to: day(new Date(+new Date(cursor) - 86400000)), amount });
  }
  return rows;
}

function lines(items) {
  return items.filter(m => ['mandate', 'extra'].includes(m.kind)).flatMap(m => schedule(m).map(row => ({
    ...row, key: m._id + ':' + row.from, condo: m.condo, rate: m.rate, label: m.title, version: m.version
  })));
}

export async function officeSummary(ctx) {
  if (!ctx.agent && !ctx.types.includes('mandate')) return {};
  const summary = await workspace(ctx, true);
  if (summary.activities.includes('syndic')) {
    const list = await records.find({ ...ctx.scope, kind: 'mandate' }, { projection: { end: 1, termination: 1 } });
    if (list.length) summary.syndic = list.map(m => ({ _id: m._id, end: endOf(m) })).sort((a, b) => a.end.localeCompare(b.end));
  }
  return summary;
}

export async function officeNavigation(ctx) {
  const full = !specialist(ctx.profile);
  let agency = (full || ctx.agent) && !ctx.visitsOnly ? await configuration(ctx) : undefined;
  if (ctx.agent && agency) agency = { brand: agency.brand, activities: agency.activities.filter(a => a !== 'syndic') };
  return { full, ...(ctx.agent && { agent: true }), owner: ctx.owner, types: ctx.types, ...(agency && { agency }), ...(ctx.readOnly && { readOnly: true }) };
}

export async function office(ctx, includeCounts = true) {
  const { owner, members, profiles, write, scope, entities, hoa } = ctx;
  const items = await records.find(scope, { sort: { date: -1 }, projection: { history: 0 } });
  const query = { condo: scope.condo };
  const navigation = await officeNavigation(ctx);
  const { full } = navigation;
  const cabinet = full && !ctx.visitsOnly;
  const decisions = cabinet ? await resolutions(scope.condo, true) : [];
  const [lots, matters, assemblies, docs, invoices, buildings] = await Promise.all([
    db.get('estates').find(query, { projection: { condo: 1, num: 1 } }),
    cabinet ? db.get('matters').find({ ...query, state: { $nin: ['done', 'refused'] } }, { projection: { condo: 1, type: 1, title: 1 } }) : [],
    cabinet ? db.get('assemblies').find(query, { projection: { condo: 1, label: 1, date: 1, state: 1 } }) : [],
    full ? db.get('documents').find({ ...query, tags: { $ne: 'syndic_project' } }, { projection: { condo: 1, name: 1 } }) : [],
    cabinet ? bills.find({ ...query, hoa: hoa._id }) : [],
    cabinet ? db.get('estatesets').find({ ...query, address: { $exists: true } }, { sort: { _id: 1 }, projection: { condo: 1, address: 1 } }) : []
  ]);
  for (const m of items) {
    if (m.proposal && !m.decision && !m.prior && m.proposal.terms === terms(m)) {
      const resolution = decisions.find(d => String(d._id) === String(m.proposal.item));
      if (resolution && resolution.description === m.proposal.description && !resolution.mention) m.automatic = String(resolution._id);
    }
  }
  const arrears = [];
  const processing = [];
  if (cabinet && includeCounts) {
    for (const condo of ctx.condos) {
      for (const { target, num, late } of await ctx.container.get('late').getArrears(condo)) {
        if (late) arrears.push({ condo: condo._id, _id: target, num, late });
      }
    }
    const incoming = await db.get('einvoices').find({ ...query, direction: 'in', state: 'received' }, { projection: { condo: 1, number: 1 } });
    for (const row of incoming) processing.push({ condo: row.condo, _id: row._id, title: row.number });
  }
  const reserved = new Map(invoices.map(b => [b.key, b]));
  const plan = cabinet && owner && includeCounts ? await ctx.container.get('plan').portfolio(hoa, entities) : undefined;
  const tasks = cabinet && includeCounts && navigation.agency.activities.includes('syndic') ? await openTasks(ctx) : undefined;
  return { ...navigation, write, decisions, arrears, processing, items, lots, matters, assemblies, docs, invoices, plan, tasks,
    fees: lines(items).filter(line => !reserved.has(line.key)).map(line => {
      const row = items.find(m => String(m._id) === line.key.split(':')[0]);
      const mandate = row.kind === 'extra' ? items.find(m => String(m._id) === row.mandate) : row;
      const adopted = m => decisions.some(d => String(d._id) === (m?.decision || m?.automatic) && String(d.condo) === String(m.condo));
      const documented = mandate?.prior && docs.some(d => String(d.condo) === String(mandate.condo) && mandate.documents?.includes(String(d._id)));
      return { ...line, approved: !!(adopted(mandate) || documented) && (!row.works || adopted(row)) };
    }),
    members: members.map(m => ({ id: m._id, name: [m.contact.firstname, m.contact.lastname].join(' '), owner: m.owner, accountant: m.accountant })),
    profiles: owner && !ctx.visitsOnly ? profiles : [], entities: entities.map(({ _id, name, type, siren, region }) => ({ id: _id, name, type, siren, region, address: buildings.find(b => String(b.condo) === String(_id))?.address })) };
}

export async function saveRecord(ctx, body) {
  return runAlone('office:' + ctx.hoa._id, () => storeRecord(ctx, body));
}

async function storeRecord(ctx, body) {
  check(ctx.write && ctx.types.includes(body?.kind));
  const value = valid(Joi.object({ ...base, ...kinds[body.kind], kind: text().required(), _id: ref, version: Joi.number().integer().min(1) }), body);
  const { _id, version, ...data } = value;
  const condo = ctx.condos.find(c => String(c._id) === data.condo);
  check(condo && (!data.person || canAssign(ctx, data.person, condo._id, data.kind)));
  data.condo = condo._id;
  if (data.documents?.length) {
    check(!specialist(ctx.profile) && await db.get('documents').count({ condo: condo._id, tags: { $ne: 'syndic_project' }, _id: { $in: data.documents.map(v => id(v)) } }) === data.documents.length);
  }
  if (data.lot) check(await db.get('estates').findOne({ condo: condo._id, _id: id(data.lot) }));
  if (data.decision) {
    const decision = (await resolutions(condo._id, true)).find(d => String(d._id) === data.decision);
    check(decision && !data.prior);
    data.approval = decision;
  }
  if (data.prior) check(data.documents?.length);
  const old = _id && await records.findOne({ _id: id(_id), condo: condo._id, kind: data.kind, version });
  check(!_id || old);
  const event = { actor: ctx.actor, at: new Date(), data };
  if (data.kind === 'mandate') {
    check(validPeriod(data));
    check(data.revision ? data.revision >= data.date && data.revision <= data.end && data.revised != null : data.revised == null);
    const others = await records.find({ condo: condo._id, kind: 'mandate' });
    check(!others.some(m => String(m._id) !== _id && overlaps(m, data)));
    if (old) check(!(await records.find({ mandate: _id, condo: condo._id })).some(e => e.date < data.date || e.date > endOf(data)));
  }
  if (data.kind === 'extra') {
    const m = await records.findOne({ condo: condo._id, kind: 'mandate', _id: id(data.mandate) });
    check(m && m.date <= data.date && data.date <= endOf(m));
  }
  if (old && ['mandate', 'extra'].includes(data.kind)) {
    const issued = await bills.find({ hoa: ctx.hoa._id, record: _id });
    const next = lines([{ ...data, _id }]);
    if (issued.length && old.proposal) check(terms(data) === terms(old));
    if (issued.length) check(old.decision === data.decision && old.prior === data.prior && old.mandate === data.mandate);
    check(issued.every(b => next.some(r => r.key === b.key && r.to === b.to && r.amount === b.amount && r.rate === b.rate)));
  }
  if (!old) {
    const created = await records.insert({ ...data, version: 1, history: [event] });
    return { _id: created._id };
  }
  const unset = Object.fromEntries(['approval', ...Object.keys(base), ...Object.keys(kinds[data.kind])].filter(key => !(key in data)).map(key => [key, '']));
  await records.update({ _id: old._id }, { $set: data, ...(Object.keys(unset).length && { $unset: unset }), $inc: { version: 1 }, $push: { history: event } });
  return { _id };
}

// One inspection per building. The list of lots is a snapshot for the inspector,
// not a collection of separate visits counted against the mandate.
async function scheduleVisits(ctx, body) {
  const { title, date, person, buildings, lots } = valid(Joi.object({
    title: base.title, date: base.date, person: ref,
    buildings: Joi.array().items(ref).unique().min(1).max(500),
    lots: Joi.array().items(ref).unique().min(1).max(5000)
  }).xor('buildings', 'lots'), body);
  check(ctx.types.includes('visit'));
  const groups = new Map();
  if (lots) {
    const selected = await db.get('estates').find({ condo: ctx.scope.condo, _id: { $in: lots.map(key => id(key)) } }, { projection: { condo: 1, num: 1 } });
    check(selected.length === lots.length);
    for (const lot of selected) {
      const key = String(lot.condo);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(lot.num);
    }
  } else {
    for (const key of buildings) groups.set(key, []);
  }
  check(groups.size <= 500);
  for (const [condo, nums] of groups) {
    const notes = nums.length ? 'Lots : ' + nums.sort((a, b) => a - b).join(', ') : undefined;
    await storeRecord(ctx, { kind: 'visit', condo, title, date, done: false, ...(person && { person }), ...(notes && { notes }) });
  }
  return { saved: groups.size };
}

// A batch never changes ownership, access rights or accounting entries.
export async function batch(ctx, body) {
  check(ctx.write && !ctx.visitsOnly);
  if (body?.lots || body?.buildings) return runAlone('office:' + ctx.hoa._id, () => db.transaction(() => scheduleVisits(ctx, body)));
  const assignment = Joi.object({ _id: ref.required(), version: Joi.number().integer().positive().required() });
  const { rows, person } = valid(Joi.object({
    person: ref, rows: Joi.array().items(body?.person ? assignment : importedMandate).min(1).max(500).required()
  }), body);
  return runAlone('office:' + ctx.hoa._id, () => db.transaction(async () => {
    for (const row of rows) {
      if (!person) {
        await storeRecord(ctx, row);
        continue;
      }
      const query = { ...ctx.scope, _id: id(row._id), version: row.version };
      const old = await records.findOne(query);
      check(old && canAssign(ctx, person, old.condo, old.kind));
      // An agenda proposal appends a partial event, not a new record snapshot.
      const snapshot = old.history.findLast(event => event.data.kind === old.kind);
      const event = { actor: ctx.actor, at: new Date(), data: { ...snapshot.data, person } };
      await records.update(query, { $set: { person }, $inc: { version: 1 }, $push: { history: event } });
    }
    return { saved: rows.length };
  }));
}

export async function history(ctx, key) {
  const row = await records.findOne({ ...ctx.scope, _id: id(valid(ref, key)) });
  check(row);
  return row.history;
}

export async function incident(ctx, key) {
  check(ctx.write && ctx.types.includes('visit'));
  return runAlone('office:' + ctx.hoa._id, async () => {
    const visit = await records.findOne({ condo: ctx.scope.condo, kind: 'visit', _id: id(valid(ref, key)) });
    check(visit && !visit.matter);
    const condo = ctx.condos.find(c => String(c._id) === String(visit.condo));
    const description = [visit.notes, ...(visit.checks || []).filter(r => !r.ok).map(r => [r.label, r.comment].filter(Boolean).join(' — '))].filter(Boolean).join('\n').slice(0, 5000);
    const issue = await ctx.container.get('matter').create(condo, { title: visit.title, ...(description && { description }) }, { user: ctx.actor, manager: true });
    await records.update({ _id: visit._id }, { $set: { matter: issue._id } });
    return { _id: issue._id };
  });
}

export async function issue(ctx, input) {
  check(ctx.owner);
  const { selected, prefix, first, due } = valid(Joi.object({
    selected: Joi.array().items(Joi.object({ key: text().required(), version: Joi.number().integer().required() })).unique('key').min(1).max(50).required(),
    prefix: text(40).pattern(/^[A-Za-z0-9_-]+$/).required(), first: Joi.number().integer().positive().max(1e9).required(), due: date.required()
  }), input);
  check(due >= today());
  return runAlone('office:' + ctx.hoa._id, async () => {
    const { fees: pending, entities } = await office(ctx, false);
    const batch = [];
    for (const [i, choice] of selected.entries()) {
      const line = pending.find(l => l.key === choice.key && l.version === choice.version);
      check(line?.approved && line.from <= today());
      const condo = ctx.condos.find(c => String(c._id) === String(line.condo));
      const building = entities.find(c => String(c.id) === String(line.condo));
      check(building?.address && condo.siren);
      const number = prefix + (first + i);
      batch.push({ line, invoice: { number, name: condo.name, siren: condo.siren, address: building.address, amount: line.amount, rate: line.rate, label: line.label, from: line.from, to: line.to, duedate: due } });
    }
    for (const { line, invoice } of batch) {
      const result = await ctx.container.get('einvoice').sendFee(ctx.hoa, invoice, row => bills.insert({ ...line, hoa: ctx.hoa._id, record: line.key.split(':')[0], actor: ctx.actor, number: invoice.number, invoice: row._id, created: new Date() }));
      if (result.state === 'failed') return { failed: invoice.number };
    }
    return { count: batch.length };
  });
}

const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export async function search(ctx, input) {
  check(!specialist(ctx.profile));
  const { query, page } = valid(Joi.object({ query: text(100).required(), page: Joi.number().integer().min(0).max(1000).default(0) }), input);
  const term = normalize(query);
  check(term.length >= 2);
  const result = [];
  const names = new Map(ctx.condos.map(c => [String(c._id), c.name]));
  const add = (condo, path, title, ...values) => {
    if ([title, ...values].some(value => normalize(value).includes(term))) {
      result.push({ name: names.get(String(condo)), title, to: '/condominium/' + condo + '/' + path });
    }
  };
  for (const c of ctx.condos) add(c._id, 'dashboard', c.name, c.registration, c.siren);
  const filter = { condo: ctx.scope.condo };
  const sets = [
    ['estatesets', 'dashboard', ['address']],
    ['suppliers', 'suppliers', ['name', 'email', 'phone']],
    ['expenses', 'expense/', ['label', 'invoice']],
    ['matters', 'matter/', ['title', 'num']],
    ['documents', 'document/', ['name']]
  ];
  for (const [collection, path, fields] of sets) {
    const projection = Object.fromEntries(['condo', ...fields].map(k => [k, 1]));
    for (const row of await db.get(collection).find(filter, { projection, sort: { _id: 1 } })) {
      const title = row.name || row.title || row.label || Object.values(row.address || {}).join(' ');
      if (title) add(row.condo, path + (path.endsWith('/') ? row._id : ''), title, row.email, row.phone, row.invoice?.number, row.invoice?.supplier, row.num);
    }
  }
  const lots = await db.get('estates').find(filter, { projection: { condo: 1, num: 1, owners: 1 }, sort: { _id: 1 } });
  const people = lots.flatMap(l => getPeople(currentOwner(l)));
  const contacts = new Map();
  for (const key of ['user', 'guest']) {
    const ids = people.map(p => p[key]).filter(Boolean);
    const rows = await db.get(key + 's').find({ _id: { $in: ids } }, { projection: { contact: 1, sharing: 1 } });
    for (const row of rows) contacts.set(String(row._id), row);
  }
  for (const lot of lots) {
    const path = 'estate/' + lot._id;
    add(lot.condo, path, 'Lot ' + lot.num);
    for (const person of getPeople(currentOwner(lot))) {
      const account = contacts.get(String(person.user || person.guest));
      const c = account && (person.user ? ctx.container.get('user').preparePerson(account, lot.condo) : account).contact;
      if (c) add(lot.condo, path, [c.firstname, c.lastname, '· Lot', lot.num].join(' '), c.email, [c.lastname, c.firstname].join(' '), c.mobile, c.mobile?.replace(/^\+33/, '0'));
    }
  }
  return { count: result.length, rows: result.slice(page * 25, page * 25 + 25) };
}

export async function propose(ctx, key, body) {
  check(ctx.write && ctx.types.includes('mandate'));
  const { assembly, version } = valid(Joi.object({ assembly: ref.required(), version: Joi.number().integer().required() }), body);
  return runAlone('office:' + ctx.hoa._id, () => db.transaction(async () => {
    const m = await records.findOne({ ...ctx.scope, kind: 'mandate', _id: id(valid(ref, key)), version });
    check(m && !m.decision && !m.prior && !m.termination && String(m.proposal?.meeting) !== assembly);
    const meeting = await db.get('assemblies').findOne({ _id: id(assembly), condo: m.condo, state: 'draft' });
    check(meeting);
    if (m.proposal) {
      const previous = await db.get('assemblies').findOne({ _id: m.proposal.meeting, condo: m.condo });
      check(!previous || ['canceled', 'failed', 'closed'].includes(previous.state));
      check(!(await resolutions(m.condo)).some(d => String(d._id) === String(m.proposal.item)));
    }
    const money = n => n.toFixed(2).replace('.', ',') + ' €';
    const label = 'Désignation du syndic · ' + ctx.hoa.name;
    const address = ctx.hoa.address;
    const description = [
      'L’assemblée générale désigne ' + ctx.hoa.name + (address ? ', ' + [address.street, address.postalcode, address.city].join(' ') : '') + ' comme syndic du ' + m.date + ' au ' + m.end + ' et approuve le contrat joint à la convocation.',
      'Forfait annuel de gestion courante de ' + money(m.annual) + ' HT, soit ' + money(m.annual * (1 + m.rate / 100)) + ' TTC.',
      'Facturation ' + (m.interval === 1 ? 'mensuelle' : 'trimestrielle') + '. Visites incluses sur la durée du mandat : ' + m.visits + '.',
      ...(m.revision ? ['Forfait annuel révisé au ' + m.revision + ' selon le contrat, soit ' + money(m.revised) + ' HT.'] : [])
    ].join('\n');
    const { _id: item } = await ctx.container.get('assembly').createAgendaItem(m.condo, meeting._id, { level: 0, state: 'opened', majority: 'absolute', label, description });
    const proposal = { item, meeting: meeting._id, description, terms: terms(m), previousVersion: m.version };
    await records.update({ _id: m._id }, { $set: { proposal }, $inc: { version: 1 }, $push: { history: { actor: ctx.actor, at: new Date(), data: { proposal } } } });
    return proposal;
  }));
}

export async function attachment(ctx, key, file, fileid) {
  const row = await records.findOne({ ...ctx.scope, _id: id(valid(ref, key)) });
  check(row && ['visit', 'dispute'].includes(row.kind));
  const store = ctx.container.get('document');
  if (fileid) {
    const item = row.files?.find(f => String(f._id) === fileid);
    check(item);
    return { type: MIME[item.filetype], content: await store.readFile(row.condo, item._id, item.filetype) };
  }
  check(ctx.write && file?.buffer);
  const { content, filetype } = await prepareFile(file.buffer, ['jpg', 'pdf']);
  const _id = await store.writeFile(row.condo, content, filetype);
  const info = { _id, filetype, name: file.originalname.slice(0, 180), at: new Date(), actor: ctx.actor };
  try {
    const result = await records.update({ _id: row._id, 'files.39': { $exists: false } }, { $push: { files: info } });
    check(result.matched);
    return info;
  } catch (error) {
    await store.removeFile(row.condo, _id, filetype);
    throw error;
  }
}

export async function report(ctx, key, share) {
  const row = await records.findOne({ ...ctx.scope, _id: id(valid(ref, key)) });
  check(row && ['visit', 'dispute'].includes(row.kind));
  const condo = ctx.condos.find(c => String(c._id) === String(row.condo));
  if (share !== undefined) {
    check(ctx.write && !specialist(ctx.profile) && row.kind === 'visit' && row.done && row.version === share?.version);
    const readers = valid(Joi.array().items(ref).unique().min(1).max(100), share.readers);
    return runAlone('office:' + ctx.hoa._id, async () => {
      const current = await records.findOne({ _id: row._id, version: row.version });
      check(current && current.sharedVersion !== row.version);
      const content = await officeReport(ctx, condo, row);
      const doc = await ctx.container.get('document').upload(condo, content, { name: row.title + ' · ' + row.date, category: 'maintenance', readers });
      await records.update({ _id: row._id }, { $set: { sharedVersion: row.version, report: doc._id } });
      return { _id: doc._id };
    });
  }
  return { type: MIME.pdf, content: await officeReport(ctx, condo, row) };
}
