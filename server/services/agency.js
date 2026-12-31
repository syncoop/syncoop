import db, { id } from '../db/connection.js';
import { leases } from '../db/sci.js';
import { randomBytes, createHash } from 'node:crypto';
import { canAssign, specialist } from './portfolio.js';
import { ensure, validate, schemas, settings, posting, totals } from './agencyRules.js';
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
const today = () => new Date().toISOString().slice(0, 10);
const key = s => s.trim().normalize('NFC').toLowerCase();
const stages = { task: ['open', 'done'], listing: ['open', 'closed'], candidate: ['new', 'visit', 'accepted', 'declined'] };
const activity = { mandate: 'management', tenant: 'management', listing: 'letting', candidate: 'letting' };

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

export async function workspace(ctx, summary = false) {
  const query = scope(ctx);
  const { activities } = await configuration(ctx);
  const projection = summary ? { kind: 1, stage: 1, end: 1 } : { secret: 0 };
  const rows = (await records.find(query, { projection })).filter(r => !activity[r.kind] || activities.includes(activity[r.kind]));
  const properties = activities.some(a => a !== 'syndic') ? await db.get('sciproperties').find({
    condo: { $in: ctx.entities.filter(e => e.type === 'sci').map(e => e._id) }
  }, { projection: { label: 1, condo: 1 } }) : [];
  const mandates = rows.filter(r => r.kind === 'mandate');
  const movements = await journal.find({ hoa: query.hoa, mandate: { $in: mandates.map(m => String(m._id)) } },
    { sort: { sequence: 1 }, ...(summary && { projection: { mandate: 1, lines: 1 } }) });
  const grouped = Map.groupBy(movements, e => e.mandate);
  for (const m of mandates) m.balance = totals(grouped.get(String(m._id)) || []);
  if (summary) {
    const open = kind => rows.filter(r => r.kind === kind && r.stage === 'open').length;
    return { organisation: ctx.hoa.name, activities, properties: properties.length, tasks: open('task'), listings: open('listing'),
      mandates: mandates.map(m => ({ _id: m._id, end: m.end, ...m.balance })) };
  }
  const rentals = ctx.owner && activities.includes('management') ? await leases.collection.find({
    condo: { $in: ctx.entities.filter(e => e.type === 'sci').map(e => e._id) }
  }, { projection: { condo: 1, property: 1, startdate: 1, 'tenants.email': 1 } }) : [];
  return { rows, properties, movements, rentals, stages };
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

async function save(ctx, query, activities, kind, input) {
  ensure(Object.hasOwn(schemas, kind));
  const data = validate(schemas[kind], input);
  const meta = { actor: ctx.actor, at: new Date() };
  const hoa = query.hoa;
  if (kind === 'stage') {
    const row = await records.findOne({ ...query, _id: id(data.record) });
    ensure(row && stages[row.kind]?.includes(data.stage) && row.stage === data.previous);
    ensure(!activity[row.kind] || activities.includes(activity[row.kind]));
    await records.update({ _id: row._id }, { $set: { stage: data.stage, ...meta } });
    return;
  }
  if (data.mandate) {
    ensure(ctx.owner && activities.includes('management'));
    const mandate = await linked(query, data.mandate, 'mandate');
    const history = await entries(hoa, data.mandate);
    const entry = posting(kind, data, mandate, history, today());
    if (['receipt', 'expense', 'settle', 'collect'].includes(kind)) {
      entry.reference = key(data.label);
      ensure(!await journal.findOne({ hoa, reference: entry.reference }), 'Référence bancaire déjà utilisée.');
    }
    await journal.insert({ ...entry, ...meta, hoa, condo: mandate.condo, sequence: history.length + 1 });
    return;
  }
  ensure(!activity[kind] || activities.includes(activity[kind]));
  if (data.listing) {
    const listing = await linked(query, data.listing, 'listing');
    ensure(listing.stage === 'open' && !await records.findOne({ hoa, listing: data.listing, contact: data.contact }));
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
      ensure(ctx.owner && data.end >= data.date);
      ensure(!await records.findOne({ ...filter, date: { $lte: data.end }, end: { $gte: data.date } }), 'Mandats superposés.');
      ensure(!await records.findOne({ hoa, kind, number: key(data.label) }), 'Numéro déjà utilisé.');
      data.number = key(data.label);
    } else ensure(!await records.findOne({ ...filter, stage: 'open' }));
  }
  if (kind === 'contact') {
    data.email = key(data.email);
    ensure(!await records.findOne({ ...local, kind, email: data.email }), 'Contact déjà enregistré dans ce dossier.');
  }
  if (stages[kind]) data.stage = stages[kind][0];
  await records.insert({ hoa, ...data, ...meta, kind });
}

export async function changeAgency(ctx, body) {
  const query = scope(ctx);
  ensure(ctx.write && Array.isArray(body) && body.length && body.length <= 500);
  return db.transaction(async () => {
    // All mutations for the organisation share a write conflict, including concurrent imports.
    await configs.update({ _id: query.hoa }, { $inc: { version: 1 } }, { upsert: true });
    const { activities } = await configuration(ctx);
    for (const action of body) {
      ensure(action && typeof action.kind === 'string');
      if (action.kind === 'settings') {
        ensure(ctx.owner && body.length === 1);
        const value = validate(settings, action.data);
        if (!value.activities.includes('management')) {
          ensure(!await records.findOne({ hoa: query.hoa, kind: 'mandate' }), 'Des mandats existent encore.');
        }
        await configs.update({ _id: query.hoa }, { $set: { settings: value } });
      } else await save(ctx, query, activities, action.kind, action.data);
    }
    return { count: body.length };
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
    const references = rows.map(row => key(row[columns[2]] || ''));
    const used = await journal.find({ hoa: query.hoa, reference: { $in: references } }, { projection: { reference: 1 } });
    const seen = new Set(used.map(e => e.reference));
    const cents = v => /^\d+([.,]\d{1,2})?$/.test(v) ? Math.round(parseNumber(v) * 100) : null;
    return rows.map((row, i) => {
      const [number, date, label, amount, charges] = columns.map(index => row[index]?.trim() || '');
      const mandate = byNumber.get(key(number));
      const data = { mandate: mandate && String(mandate._id), date, label, amount: cents(amount), charges: cents(charges) };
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

export async function statement(ctx, body, { key, month }) {
  const query = scope(ctx);
  const ids = key.split(',');
  ensure(ids.length <= (ctx.reader ? 1 : 100) && ids.every(v => /^[a-f0-9]{24}$/.test(v)));
  ensure(!month || (/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= today().slice(0, 7)));
  const mandates = await records.find({ ...query, kind: 'mandate', _id: { $in: ids.map(k => id(k)) } });
  ensure(mandates.length === ids.length && (!ctx.reader || mandates[0].contact === ctx.reader));
  const contacts = await records.find({ ...query, kind: 'contact', _id: { $in: mandates.map(m => id(m.contact)) } });
  const history = await journal.find({ hoa: query.hoa, mandate: { $in: ids }, ...(month && { date: { $lte: month + '-31' } }) }, { sort: { sequence: 1 } });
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
    write(e.date + '   ' + labels[e.kind] + '   ' + money(e.lines.bank ?? e.lines.principal));
    if (e.charges) write('Dont charges : ' + money(e.charges));
    if (e.lines.fees) write('Honoraires TTC : ' + money(-e.lines.fees));
  }
  write('Honoraires TTC de la période : ' + money(result.fees - opening.fees));
  write('En attente de reversement : ' + money(result.pending));
  write('Disponible : ' + money(result.available), 14, true);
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
export async function portal(container, user, body, report) {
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
    if (report && rows.some(r => r.kind === 'mandate' && String(r._id) === report)) return statement(ctx, null, { key: report });
    const { brand, color, email, activities } = await configuration(ctx);
    if (activities.includes('management')) {
      for (const grant of await records.find({ ...link, kind: 'tenant' })) {
        const lease = await leases.getById(entity._id, id(grant.lease));
        if (!lease?.tenants.some(t => t.email && key(t.email) === contact.email)) continue;
        const { calls, remaining, depositpaid } = await container.get('rental').getAccount(lease);
        const paid = calls.filter(c => c.receipt && c.type === 'rent' && !c.awaiting && c.remaining === 0 && c.paid > 0);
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
