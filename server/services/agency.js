import db, { id } from '../db/connection.js';
import { leases, operations } from '../db/sci.js';
import { change, runAlone } from './lock.js';
import { getMonthEnd, getToday } from './scirules.js';
import { providers, useListingProvider } from './agencyProviders.js';
import { sales } from './agencySales.js';
import { transferFile, transferRequest } from './agencyTransfers.js';
import { randomBytes, createHash } from 'node:crypto';
import { canAssign, specialist } from './portfolio.js';
import { ensure, validate, schemas, settings, posting, totals, transferable, feeSummary } from './agencyRules.js';
import { readRows } from './spreadsheet.js';
import { parseNumber } from './bankformats.js';
import { officePdf } from './officeReport.js';

const configs = db.get('agencysettings');
const records = db.get('agencyrecords');
const journal = db.get('agencyjournal');
records.createIndex({ hoa: 1, condo: 1, kind: 1 });
records.createIndex({ reader: 1 }, { sparse: true });
records.createIndex({ hoa: 1, number: 1 }, { unique: true, partialFilterExpression: { kind: 'mandate' } });
records.createIndex({ hoa: 1, condo: 1, email: 1 }, { unique: true, partialFilterExpression: { kind: 'contact' } });
journal.createIndex({ condo: 1 });
records.createIndex({ secret: 1 }, { sparse: true });
journal.createIndex({ hoa: 1, mandate: 1, sequence: 1 }, { unique: true });
journal.createIndex({ hoa: 1, reference: 1 }, { unique: true, partialFilterExpression: { reference: { $exists: true } } });
const today = () => getToday().toISOString().slice(0, 10);
const monthEnd = month => getMonthEnd(month).toISOString().slice(0, 10);
const key = s => s.trim().normalize('NFC').toLowerCase();
const stages = {
  task: ['open', 'done'], listing: ['open', 'closed'], candidate: ['new', 'visit', 'accepted', 'declined'],
  prospect: ['new', 'contacted', 'valuation', 'proposal', 'won', 'lost'],
  viewing: ['scheduled', 'confirmed', 'done', 'cancelled'],
  intervention: ['open', 'quote', 'approved', 'scheduled', 'done', 'cancelled'],
  sale: sales.stages
};
const activity = { mandate: 'management', tenant: 'management', prospect: 'management', intervention: 'management',
  listing: 'letting', candidate: 'letting', viewing: 'letting', sale: 'sales' };

export async function configuration(ctx) {
  const found = await configs.findOne({ _id: ctx.hoa._id });
  return found?.settings || { activities: ['syndic'], brand: ctx.hoa.name };
}

function scope(ctx) {
  ensure(!specialist(ctx.profile) && !ctx.visitsOnly);
  return { hoa: ctx.hoa._id, condo: { $in: ctx.entities.map(c => c._id) } };
}

async function entries(hoa, mandate) {
  return journal.find({ hoa, mandate }, { sort: { sequence: 1 } });
}

export function openTasks(ctx) {
  return records.find({ ...scope(ctx), kind: 'task', stage: 'open' }, { projection: { condo: 1, person: 1, date: 1 } });
}

async function ledger(query, mandates, summary) {
  const movements = await journal.find({ ...query, mandate: { $in: mandates.map(m => String(m._id)) } },
    { sort: { sequence: 1 }, ...(summary && { projection: { mandate: 1, lines: 1 } }) });
  const grouped = Map.groupBy(movements, e => e.mandate);
  const history = m => grouped.get(String(m._id)) || [];
  return { movements, history, balance: m => totals(history(m)) };
}

export async function workspace(ctx, summary = false) {
  const query = scope(ctx);
  const { activities } = await configuration(ctx);
  const projection = summary ? { kind: 1, stage: 1, end: 1, retention: 1 } : { secret: 0, clauses: 0 };
  const rows = (await records.find(query, { projection })).filter(r => !activity[r.kind] || activities.includes(activity[r.kind]));
  const properties = activities.some(a => a !== 'syndic') ? await db.get('sciproperties').find({
    condo: { $in: ctx.entities.filter(e => e.type === 'sci').map(e => e._id) }
  }, { projection: { label: 1, condo: 1 } }) : [];
  const mandates = rows.filter(r => r.kind === 'mandate');
  const { movements, balance } = await ledger(query, mandates, summary);
  for (const m of mandates) {
    m.balance = balance(m);
    m.transferable = transferable(m, m.balance.available, today());
  }
  if (summary) {
    const open = kind => rows.filter(r => r.kind === kind && r.stage === 'open').length;
    return { organisation: ctx.hoa.name, activities, properties: properties.length, tasks: open('task'), listings: open('listing'),
      mandates: mandates.map(m => ({ _id: m._id, end: m.end, transferable: m.transferable, ...m.balance })) };
  }
  const rentals = ctx.owner && activities.includes('management') ? await leases.collection.find({
    condo: { $in: ctx.entities.filter(e => e.type === 'sci').map(e => e._id) }
  }, { projection: { condo: 1, property: 1, startdate: 1, 'tenants.email': 1 } }) : [];
  const enabled = Object.fromEntries(Object.entries(stages).filter(([kind]) => !activity[kind] || activities.includes(activity[kind])));
  const channels = ctx.owner && activities.includes('letting') ? await providers(ctx) : [];
  return { rows, properties, movements, rentals, stages: enabled, channels };
}

export async function listingAction(ctx, body, { key }) {
  ensure(ctx.owner && body && (await configuration(ctx)).activities.includes('letting'));
  const query = scope(ctx);
  return runAlone('listing:' + key, async () => {
    const listing = await linked(query, key, 'listing');
    const result = await useListingProvider(ctx, listing, body);
    if (result.published !== undefined) {
      const event = { provider: body.provider, global: body.global, test: body.test, published: result.published, actor: ctx.actor, at: new Date() };
      await records.update({ _id: listing._id }, { $push: { publications: event } });
    }
    return result;
  });
}

async function linked(query, value, kind) {
  const row = await records.findOne({ ...query, _id: id(value), kind });
  ensure(row);
  return row;
}

export async function leaseDraft(ctx, body, { key }) {
  ensure(ctx.write && (await configuration(ctx)).activities.includes('letting'));
  const candidate = await linked(scope(ctx), key, 'candidate');
  ensure(candidate.stage === 'accepted');
  const local = { hoa: ctx.hoa._id, condo: candidate.condo };
  const listing = await linked(local, candidate.listing, 'listing');
  const contact = await linked(local, candidate.contact, 'contact');
  return { condo: candidate.condo, property: listing.property, rent: listing.rent / 100,
    tenants: [{ lastname: contact.label, email: contact.email, phone: contact.phone }] };
}

const rentSource = (mandate, sequence) => 'agency:' + mandate + ':' + sequence;
const eligibleRent = mandate => ({
  property: id(mandate.property), category: 'rent', state: 'confirmed', lease: { $exists: true },
  source: { $exists: false }, paidby: { $exists: false }, online: { $ne: true }, opening: { $exists: false },
  date: { $gte: new Date(mandate.date), $lte: new Date([mandate.end, today()].sort()[0]) }
});

function checkMonth(month) {
  ensure(/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= today().slice(0, 7));
}

export async function monthlyFees(ctx, body, { month }) {
  checkMonth(month);
  const query = scope(ctx);
  ensure((await configuration(ctx)).activities.includes('management'));
  const end = monthEnd(month);
  const mandates = await records.find({ ...query, kind: 'mandate', date: { $lte: end } },
    { projection: { condo: 1, vatRate: 1, closed: 1 } });
  const { history } = await ledger({ ...query, date: { $lte: end } }, mandates, false);
  return mandates.map(m => ({ mandate: m._id, entity: m.condo, month, closed: !!m.closed && m.closed >= month,
    vatRate: m.vatRate, ...feeSummary(history(m), month) }));
}

export async function monthlyRentals(ctx, body, { entity, month }) {
  const query = scope(ctx);
  ensure(query.condo.$in.some(c => String(c) === entity) && (await configuration(ctx)).activities.includes('management'));
  checkMonth(month);
  const condo = id(entity);
  const mandates = await records.find({ hoa: query.hoa, condo, kind: 'mandate', date: { $lte: monthEnd(month) }, end: { $gte: month + '-01' } });
  const byProperty = Map.groupBy(mandates, m => m.property);
  const rental = ctx.container.get('rental');
  const batches = await rental.mapAccounts(condo, { property: { $in: [...byProperty.keys()].map(k => id(k)) } }, (lease, account) =>
    account.calls.filter(c => c.period === month && c.type === 'rent').flatMap(c => {
      const date = c.duedate.toISOString().slice(0, 10);
      const mandate = byProperty.get(String(lease.property)).find(m => m.date <= date && m.end >= date);
      return mandate ? [{ mandate: mandate._id, lease: lease._id, call: c._id, date, remaining: c.remaining, late: c.late,
        receipt: !!c.receipt, ready: !c.receipt && rental.canReceipt(c), notices: !!lease.emails?.notices, receipts: !!lease.emails?.receipts }] : [];
    }));
  return batches.flat();
}

export async function unmatchedRents(ctx, body, { key }) {
  ensure(ctx.owner && (await configuration(ctx)).activities.includes('management'));
  const mandate = await linked(scope(ctx), key, 'mandate');
  const rents = await operations.getAll(mandate.condo, eligibleRent(mandate), { date: 1, _id: 1 });
  return rents.map(({ _id, lease, date, amount }) => ({
    operation: _id, lease, date: date.toISOString().slice(0, 10), amount: Math.round(amount * 100)
  }));
}

async function syncRent(ctx, mandate, entry, receipt, sequence) {
  const { condo } = mandate;
  const source = rentSource(entry.mandate, sequence);
  entry.lease = receipt.lease;
  if (receipt.matched) {
    // The rent existed before this receipt. Reversing the match must not refund the tenant.
    const filter = { condo, _id: id(receipt.operation), source: rentSource(entry.mandate, receipt.sequence) };
    ensure((await operations.collection.update(filter, { $unset: { source: '' } })).matched);
    return;
  }
  const lease = await leases.getById(condo, id(receipt.lease));
  ensure(lease && String(lease.property) === mandate.property && lease.startdate.toISOString().slice(0, 10) <= receipt.date,
    'Bail incompatible avec le bien ou la date de paiement.');
  const amount = receipt.amount / 100;
  if (entry.operation) {
    const filter = { ...eligibleRent(mandate), lease: lease._id, amount };
    filter.date.$eq = new Date(entry.date);
    ensure((await operations.set(condo, id(entry.operation), { source }, filter)).matched, 'Paiement modifié ou déjà rapproché.');
    entry.matched = true;
    return;
  }
  const operation = await ctx.container.get('scioperation').create(condo, {
    category: entry.kind === 'reverse' ? 'rent_refund' : 'rent', payer: 'tenant', lease: receipt.lease,
    date: entry.date, label: entry.label, amount
  }, undefined, source);
  entry.operation = String(operation._id);
}

async function checkTerm({ hoa, condo }, { date, end, property, _id }) {
  ensure(end >= date);
  const overlap = await records.findOne({ hoa, condo, kind: 'mandate', property, ...(_id && { _id: { $ne: _id } }),
    date: { $lte: end }, end: { $gte: date } });
  ensure(!overlap, 'Mandats superposés.');
}

async function save(ctx, query, activities, kind, data, books) {
  const meta = { actor: ctx.actor, at: new Date() };
  const hoa = query.hoa;
  if (kind === 'stage') {
    const row = await records.findOne({ ...query, _id: id(data.record) });
    ensure(row && stages[row.kind]?.includes(data.stage) && row.stage === data.previous);
    ensure(!activity[row.kind] || activities.includes(activity[row.kind]));
    ensure(row.stage !== data.stage);
    if (row.kind === 'viewing' && ['scheduled', 'confirmed'].includes(data.stage)) {
      ensure((await linked(query, row.listing, 'listing')).stage === 'open');
      await checkViewing(query, row);
    }
    await records.update({ _id: row._id }, { $set: { stage: data.stage, ...meta },
      $push: { transitions: { from: row.stage, to: data.stage, ...meta } } });
    return;
  }
  if (data.mandate) {
    ensure(ctx.owner && activities.includes('management'));
    const mandate = await linked(query, data.mandate, 'mandate');
    const history = await entries(hoa, data.mandate);
    if (kind === 'term') {
      ensure(data.previous === mandate.end && data.end !== mandate.end, 'Échéance modifiée, actualisez le mandat.');
      ensure(!mandate.closed || [data.end, mandate.end].every(d => d.slice(0, 7) > mandate.closed), 'Période clôturée.');
      ensure(!history.some(e => ['receipt', 'opening', 'serviceFee'].includes(e.kind) && e.date > data.end), 'Des mouvements sont postérieurs à cette date.');
      await checkTerm(mandate, { ...mandate, end: data.end });
      await records.update({ _id: mandate._id }, { $set: { end: data.end }, $push: { amendments: { ...data, ...meta } } });
      return;
    }
    if (kind === 'close') {
      const { month, sequence, bank } = data;
      ensure(month >= mandate.date.slice(0, 7) && month < today().slice(0, 7) && (!mandate.closed || month > mandate.closed),
        'Choisissez un mois terminé et non clôturé.');
      const period = history.filter(e => e.date.slice(0, 7) <= month);
      const balance = totals(period);
      ensure(period.length === sequence && balance.bank === bank, 'Le journal a changé. Vérifiez le solde.');
      await records.update({ _id: mandate._id }, { $set: { closed: month }, $push: { closures: { month, sequence, balance, ...meta } } });
      return;
    }
    const entry = posting(kind, data, mandate, history, today());
    if (kind === 'serviceFee') {
      ensure(!history.some(e => e.serviceRef && key(e.serviceRef) === key(entry.serviceRef)), 'Référence de prestation déjà utilisée.');
    }
    ensure(!mandate.closed || entry.date.slice(0, 7) > mandate.closed, 'Cette période est clôturée.');
    if (['receipt', 'expense', 'settle', 'collect'].includes(kind)) {
      entry.reference = key(data.label);
      ensure(!await journal.findOne({ hoa, reference: entry.reference }), 'Référence bancaire déjà utilisée.');
    }
    const sequence = history.length + 1;
    const receipt = kind === 'reverse' ? history.find(e => String(e._id) === data.original) : entry;
    if (receipt.lease) {
      ensure(books?.equals(mandate.condo), 'Traitez les encaissements liés par dossier.');
      await syncRent(ctx, mandate, entry, receipt, sequence);
    }
    await journal.insert({ ...entry, ...meta, hoa, condo: mandate.condo, sequence });
    return;
  }
  ensure(!activity[kind] || activities.includes(activity[kind]));
  if (data.listing) {
    const listing = await linked(query, data.listing, 'listing');
    ensure(listing.stage === 'open');
    if (kind === 'candidate') ensure(!await records.findOne({ hoa, kind, listing: data.listing, contact: data.contact }));
    if (kind === 'viewing') {
      ensure(data.condo === String(listing.condo));
      await checkViewing(query, data);
    }
    data.condo = listing.condo;
  }
  data.condo = id(data.condo);
  ensure(query.condo.$in.some(c => c.equals(data.condo)));
  const local = { hoa, condo: data.condo };
  const contact = data.contact && await linked(local, data.contact, 'contact');
  if (kind === 'tenant') {
    ensure(ctx.owner);
    const lease = await leases.getById(id(data.condo), id(data.lease));
    ensure(lease?.tenants.some(t => t.email && key(t.email) === contact.email));
    ensure(!await records.findOne({ ...local, kind, contact: data.contact, lease: data.lease }));
  }
  if (data.person) ensure(canAssign(ctx, data.person, data.condo, kind));
  if (data.property) {
    ensure(await db.get('sciproperties').findOne({ _id: id(data.property), condo: id(data.condo) }));
    const filter = { ...local, kind, property: data.property };
    if (kind === 'mandate') {
      ensure(ctx.owner);
      await checkTerm(local, data);
      ensure(!await records.findOne({ hoa, kind, number: key(data.label) }), 'Numéro déjà utilisé.');
      data.number = key(data.label);
    } else if (kind === 'listing') ensure(!await records.findOne({ ...filter, stage: 'open' }));
  }
  if (kind === 'contact') {
    data.email = key(data.email);
    ensure(!await records.findOne({ ...local, kind, email: data.email }), 'Contact déjà enregistré dans ce dossier.');
  }
  if (stages[kind]) data.stage = stages[kind][0];
  await records.insert({ hoa, ...data, ...meta, kind });
}

async function checkViewing(query, row) {
  ensure(!await records.findOne({ hoa: query.hoa, kind: 'viewing', person: row.person, date: row.date, time: row.time,
    stage: { $in: ['scheduled', 'confirmed'] }, ...(row._id && { _id: { $ne: row._id } }) }), 'Créneau déjà réservé.');
}

export async function changeAgency(ctx, body) {
  const query = scope(ctx);
  ensure(ctx.write && Array.isArray(body) && body.length && body.length <= 500);
  // Acquire the books lock before opening the shared transaction, as for direct rent payments.
  const actions = body.map(action => {
    const kind = action?.kind;
    ensure(typeof kind === 'string' && (kind === 'settings' || Object.hasOwn(schemas, kind)));
    return { kind, data: validate(kind === 'settings' ? settings : schemas[kind], action.data) };
  });
  const payment = actions.find(({ kind, data }) => kind === 'reverse' || (kind === 'receipt' && data.lease));
  if (payment) ensure(ctx.owner);
  const books = payment && (await linked(query, payment.data.mandate, 'mandate')).condo;
  const commit = async () => {
    // All mutations for the organisation share a write conflict, including concurrent imports.
    await configs.update({ _id: query.hoa }, { $inc: { version: 1 } }, { upsert: true });
    const { activities } = await configuration(ctx);
    for (const { kind, data } of actions) {
      if (kind === 'settings') {
        ensure(ctx.owner && body.length === 1);
        if (!data.activities.includes('management')) {
          ensure(!await records.findOne({ hoa: query.hoa, kind: 'mandate' }), 'Des mandats existent encore.');
        }
        await configs.update({ _id: query.hoa }, { $set: { settings: data } });
      } else await save(ctx, query, activities, kind, { ...data }, books);
    }
    return { count: body.length };
  };
  return books ? change(books, commit) : db.transaction(commit);
}

export async function exportTransfers(ctx, body) {
  ensure(ctx.owner && (await configuration(ctx)).activities.includes('management'));
  const query = scope(ctx);
  const data = transferRequest(body);
  const ids = data.lines.map(l => l.reservation);
  return db.transaction(async () => {
    const pending = await journal.find({ ...query, kind: 'reserve', _id: { $in: ids.map(k => id(k)) } });
    ensure(pending.length === ids.length && !await journal.findOne({ ...query, reservation: { $in: ids } }), 'Réservation indisponible.');
    const mandates = await records.find({ ...query, kind: 'mandate', _id: { $in: pending.map(e => id(e.mandate)) } });
    const contacts = await records.find({ ...query, kind: 'contact', _id: { $in: mandates.map(m => id(m.contact)) } });
    const index = list => new Map(list.map(r => [String(r._id), r]));
    const amounts = index(pending), contracts = index(mandates), owners = index(contacts);
    const lines = data.lines.map(line => {
      const entry = amounts.get(line.reservation);
      const mandate = contracts.get(entry.mandate);
      const owner = owners.get(mandate?.contact);
      ensure(owner && owner.condo.equals(entry.condo) && mandate.condo.equals(entry.condo));
      return { ...line, name: owner.label, label: mandate.label, amount: entry.amount };
    });
    return { type: 'application/xml', content: transferFile(ctx.hoa.name, data, lines) };
  });
}

export async function preview(ctx, body, params, file) {
  const query = scope(ctx);
  ensure(ctx.write && query.condo.$in.some(c => String(c) === body.condo) && file?.buffer?.length <= 2000000);
  const [header, ...rows] = await readRows(file.buffer);
  ensure(header && rows.length && rows.length <= 500);
  const fields = header.map(key);
  if (body.kind === 'receipt') {
    ensure(ctx.owner && (await configuration(ctx)).activities.includes('management'));
    const columns = ['mandat', 'date', 'référence', 'montant', 'charges'].map(name => fields.indexOf(name));
    ensure(columns.every(i => i >= 0) && new Set(fields).size === fields.length, 'Colonnes requises : Mandat, Date, Référence, Montant, Charges.');
    const mandates = await records.find({ hoa: query.hoa, condo: id(body.condo), kind: 'mandate' });
    const byNumber = new Map(mandates.map(m => [m.number, m]));
    const leaseColumn = fields.indexOf('bail');
    const operationColumn = fields.indexOf('opération');
    const references = rows.map(row => key(row[columns[2]] || ''));
    const used = await journal.find({ hoa: query.hoa, reference: { $in: references } }, { projection: { reference: 1 } });
    const seen = new Set(used.map(e => e.reference));
    const cents = v => /^\d+([.,]\d{1,2})?$/.test(v) ? Math.round(parseNumber(v) * 100) : null;
    return rows.map((row, i) => {
      const [number, date, label, amount, charges] = columns.map(index => row[index]?.trim() || '');
      const mandate = byNumber.get(key(number));
      const data = { mandate: mandate && String(mandate._id), date, label, amount: cents(amount), charges: cents(charges) };
      if (row[leaseColumn]?.trim()) data.lease = row[leaseColumn].trim();
      if (row[operationColumn]?.trim()) data.operation = row[operationColumn].trim();
      const error = !mandate ? 'Mandat inconnu' : schemas.receipt.validate(data, { convert: false }).error?.message ||
        (seen.has(references[i]) ? 'Doublon' : date < mandate.date || date > mandate.end || date > today() || data.charges > data.amount ? 'Date ou charges invalides' : '');
      if (!error) seen.add(references[i]);
      return { line: i + 2, data, number, error };
    });
  }
  const names = ['nom', 'email', 'téléphone'].map(name => fields.indexOf(name));
  ensure(names[0] >= 0 && names[1] >= 0, 'Colonnes requises : Nom, Email, Téléphone (facultatif).');
  const seen = new Set((await records.find({ hoa: query.hoa, condo: id(body.condo), kind: 'contact' })).map(c => c.email));
  return rows.map((row, i) => {
    const [label, email, phone] = names.map(index => row[index]?.trim() || '');
    const data = { condo: body.condo, label, email: key(email), ...(phone && { phone }) };
    const error = schemas.contact.validate(data).error?.message || (seen.has(data.email) ? 'Doublon' : '');
    if (!error) seen.add(data.email);
    return { line: i + 2, data, error };
  });
}

export async function mandateDraft(ctx, body, { key }) {
  const mandate = await linked(scope(ctx), key, 'mandate');
  const local = { hoa: mandate.hoa, condo: mandate.condo };
  const owner = await linked(local, mandate.contact, 'contact');
  const property = await db.get('sciproperties').findOne({ _id: id(mandate.property), condo: mandate.condo });
  ensure(property);
  const content = await officePdf(write => {
    write('Projet de mandat de gestion locative · ' + mandate.label, 17, true);
    write('Document de travail à compléter et vérifier avant signature.');
    write('Mandataire', 13, true);
    write([ctx.hoa.name, ctx.hoa.siren].filter(Boolean).join(' · '));
    write('Mandant', 13, true);
    write(owner.label + ' · ' + owner.email);
    write('Bien et durée', 13, true);
    write(property.label + ' · du ' + mandate.date + ' au ' + mandate.end);
    write('Conditions financières', 13, true);
    write('Honoraires TTC sur les loyers encaissés hors charges : ' + mandate.basisPoints / 100 + ' %');
    if (mandate.vatRate !== undefined) write('Taux de TVA inclus : ' + mandate.vatRate / 100 + ' %');
    write('Réserve de trésorerie : ' + ((mandate.retention || 0) / 100).toFixed(2) + ' EUR');
    write('Clauses de l’agence', 13, true);
    for (const paragraph of (mandate.clauses || 'À compléter').split(/\r?\n/).filter(Boolean)) write(paragraph);
  });
  return { type: 'application/pdf', content };
}

export async function statement(ctx, body, { key, month }) {
  const query = scope(ctx);
  const ids = key.split(',');
  ensure(ids.length <= (ctx.reader ? 1 : 100) && ids.every(v => /^[a-f0-9]{24}$/.test(v)));
  if (month) checkMonth(month);
  const mandates = await records.find({ ...query, kind: 'mandate', _id: { $in: ids.map(k => id(k)) } });
  ensure(mandates.length === ids.length && (!ctx.reader || mandates[0].contact === ctx.reader));
  const contacts = await records.find({ ...query, kind: 'contact', _id: { $in: mandates.map(m => id(m.contact)) } });
  const history = await journal.find({ hoa: query.hoa, mandate: { $in: ids }, ...(month && { date: { $lte: monthEnd(month) } }) }, { sort: { sequence: 1 } });
  const movements = Map.groupBy(history, e => e.mandate);
  const { brand } = await configuration(ctx);
  const content = await officePdf((write, pdf, nextPage) => {
    for (const m of mandates) {
      const contact = contacts.find(c => String(c._id) === m.contact && c.condo.equals(m.condo));
      ensure(contact);
      nextPage();
      write(brand, 16, true);
      writeStatement(write, m, contact, movements.get(String(m._id)) || [], month);
    }
  });
  return { type: 'application/pdf', content };
}

function writeStatement(write, m, contact, history, month) {
  const money = n => (n / 100).toFixed(2) + ' EUR';
  const labels = { opening: 'Solde de reprise', receipt: 'Encaissement', expense: 'Dépense', settle: 'Reversement confirmé', reverse: 'Extourne', reserve: 'Réservé', cancel: 'Réservation annulée' };
  const result = totals(history);
  write('Compte rendu de gestion ' + (month || 'au ' + today()), 14, true);
  write(contact.label + ' / Mandat ' + m.label + ' / ' + m.date + ' - ' + m.end);
  const opening = totals(history.filter(e => month && e.date < month));
  if (month) write('Ouverture : disponible ' + money(opening.available) + ' / réservé ' + money(opening.pending));
  for (const e of history) {
    if ((month && !e.date.startsWith(month)) || e.lines.costs !== undefined || e.lines.collected !== undefined) continue;
    if (e.kind === 'serviceFee') write(e.date + '   Prestation · ' + e.label);
    else write(e.date + '   ' + labels[e.kind] + '   ' + money(e.lines.bank ?? e.lines.principal));
    if (e.charges) write('Dont charges : ' + money(e.charges));
    if (e.lines.fees) write('Honoraires TTC : ' + money(-e.lines.fees));
    if (e.feeNet !== undefined) write('Honoraires HT : ' + money(e.feeNet) + ' / TVA : ' + money(e.feeVat));
  }
  write('Honoraires TTC de la période : ' + money(result.fees - opening.fees));
  write('En attente de reversement : ' + money(result.pending));
  write('Disponible : ' + money(result.available), 14, true);
  if (m.retention) write('Après réserve de trésorerie : ' + money(transferable(m, result.available, month && month < today().slice(0, 7) ? monthEnd(month) : today())));
}

const digest = value => createHash('sha256').update(value).digest('hex');
export async function invite(ctx, body) {
  ensure(ctx.owner && typeof body?.contact === 'string' && /^[a-f0-9]{24}$/.test(body.contact));
  const row = await linked(scope(ctx), body.contact, 'contact');
  const token = randomBytes(24).toString('hex');
  const access = body.revoke === true ? {} : { secret: digest(token), expires: new Date(Date.now() + 86400000) };
  await records.update({ _id: row._id }, { $set: { ...access, actor: ctx.actor, at: new Date() },
    $unset: access.secret ? { reader: '' } : { reader: '', secret: '', expires: '' } });
  return access.secret ? { token } : { revoked: true };
}

// A portal user never inherits a manager's scope, even when also employed by the agency.
export async function portal(container, user, body, report, month) {
  const reader = String(user._id);
  if (body?.token) {
    ensure(typeof body.token === 'string' && /^[a-f0-9]{48}$/.test(body.token));
    const result = await records.update({ kind: 'contact', secret: digest(body.token), expires: { $gt: new Date() } },
      { $set: { reader }, $unset: { secret: '', expires: '' } });
    ensure(result.matched);
    return { linked: true };
  }
  const cards = [];
  for (const contact of await records.find({ reader, kind: 'contact' })) {
    const hoa = await db.get('hoas').findOne({ _id: contact.hoa, profile: 'professional' });
    const entity = hoa && await db.get('condominiums').findOne({ _id: contact.condo, hoa: contact.hoa, archived: { $exists: false } });
    if (!entity) continue;
    const ctx = { hoa, entities: [entity], reader: String(contact._id) };
    const link = { hoa: contact.hoa, condo: contact.condo, contact: ctx.reader };
    if (body?.contact === ctx.reader) {
      const data = validate(schemas.message, { ...body, condo: String(contact.condo) });
      await records.insert({ ...data, ...link, kind: 'message', incoming: true, at: new Date(), actor: user._id });
      return { sent: true };
    }
    const rows = await records.find({ ...link, kind: { $in: ['mandate', 'message', 'candidate'] } },
      { projection: { kind: 1, label: 1, note: 1, at: 1, incoming: 1, stage: 1, date: 1, end: 1 }, sort: { at: -1 } });
    if (report && rows.some(r => r.kind === 'mandate' && String(r._id) === report)) return statement(ctx, null, { key: report, month });
    const { brand, color, email, activities } = await configuration(ctx);
    if (activities.includes('management')) {
      const mandates = rows.filter(r => r.kind === 'mandate');
      if (!report && mandates.length) {
        const { balance } = await ledger(scope(ctx), mandates, true);
        for (const m of mandates) {
          const { available, pending } = balance(m);
          Object.assign(m, { available, pending });
        }
      }
      for (const grant of await records.find({ ...link, kind: 'tenant' })) {
        const lease = await leases.getById(entity._id, id(grant.lease));
        if (!lease?.tenants.some(t => t.email && key(t.email) === contact.email)) continue;
        const { calls, remaining, depositpaid } = await container.get('rental').getAccount(lease);
        const paid = calls.filter(c => c.receipt && container.get('rental').canReceipt(c));
        const receipt = paid.find(c => String(c.receipt) === report);
        if (receipt) {
          const documents = container.get('document');
          const doc = await documents.getById(entity._id, receipt.receipt, { manager: true });
          ensure(doc?.filetype === 'pdf' && doc.category === 'rentals');
          return { type: 'application/pdf', content: await documents.readFile(entity._id, doc._id, doc.filetype) };
        }
        rows.push({ _id: grant._id, kind: 'tenant', date: lease.startdate, end: lease.enddate, remaining, depositpaid,
          receipts: paid.map(c => ({ _id: c.receipt, label: c.period })) });
      }
    }
    cards.push({ brand, color, email, contact: ctx.reader, rows });
  }
  ensure(!report && !body);
  return cards;
}
