import { createHash } from 'node:crypto';
import db, { id } from '../db/connection.js';
import { readStatement, normalize } from './bankformats.js';
import { ensure, totals } from './agencyRules.js';
import { getToday } from './scirules.js';

const lines = db.get('agencybank');
const journal = db.get('agencyjournal');
const configs = db.get('agencysettings');
lines.createIndex({ hoa: 1, fingerprint: 1 }, { unique: true });
lines.createIndex({ hoa: 1, entry: 1 }, { unique: true, partialFilterExpression: { entry: { $exists: true } } });
const hash = text => createHash('sha256').update(text).digest('hex');
const validId = value => typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
const day = date => date.toISOString().slice(0, 10);

async function scope(ctx) {
  const hoa = ctx.hoa._id;
  ensure(ctx.owner && await configs.findOne({ _id: hoa, 'settings.activities': 'management' }));
  return hoa;
}

export async function bankImport(ctx, body, params, file) {
  const hoa = await scope(ctx);
  if (!file && typeof body?.csv === 'string') file = { buffer: Buffer.from(body.csv) };
  ensure(ctx.write && file?.buffer?.length && file.buffer.length <= 5000000);
  const statement = readStatement(file.buffer);
  ensure(statement.transactions.length && statement.transactions.length <= 2000, 'Relevé vide ou supérieur à 2 000 lignes.');
  const seen = new Map();
  const maximum = day(getToday());
  const items = statement.transactions.map(t => {
    const date = day(t.date);
    const amount = Math.round(t.amount * 100);
    ensure(date <= maximum && Number.isSafeInteger(amount) && amount !== 0);
    const label = String(t.label).slice(0, 500);
    const reference = String(t.reference || '').slice(0, 140);
    const key = JSON.stringify([date, amount, normalize(label), normalize(reference)]);
    const occurrence = (seen.get(key) || 0) + 1;
    seen.set(key, occurrence);
    return { date, amount, label, reference, fingerprint: hash(key + ':' + occurrence) };
  });
  items.sort((a, b) => a.date.localeCompare(b.date));
  const preview = { count: items.length, format: statement.format, first: { date: items[0].date }, last: { date: items.at(-1).date },
    balance: statement.balance == null ? null : Math.round(statement.balance * 100), end: statement.balancedate && day(statement.balancedate) };
  if (!body?.confirm) return { ...preview, digest: hash(file.buffer) };
  ensure(body.confirm === hash(file.buffer));
  return db.transaction(async () => {
    const account = statement.iban && hash(statement.iban);
    const current = await configs.findOne({ _id: hoa });
    ensure(current?.settings.activities.includes('management'));
    ensure(!account || !current.bankAccount || current.bankAccount === account, 'Ce relevé concerne un autre compte.');
    await configs.update({ _id: hoa }, { $inc: { version: 1 }, ...(account && { $set: { bankAccount: account } }) });
    let inserted = 0;
    for (const item of items) {
      const match = await lines.insertIfMissing({ hoa, fingerprint: item.fingerprint },
        { ...item, hoa, at: new Date(), actor: ctx.actor, source: body.confirm });
      inserted += match.inserted;
    }
    return { ...preview, inserted };
  });
}

export async function bankReview(ctx, body, { until }) {
  const hoa = await scope(ctx);
  ensure(typeof until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(until) && Number.isFinite(Date.parse(until)) && day(new Date(until)) === until);
  const query = { hoa, date: { $lte: until } };
  const entries = await journal.find(query, { sort: { date: 1 } });
  const balance = totals(entries);
  const imported = await lines.find(query, { sort: { date: 1 } });
  const matched = new Set((await lines.find({ hoa, entry: { $exists: true } }, { projection: { entry: 1 } })).map(row => row.entry));
  const movements = entries.filter(e => e.lines.bank).map(e => ({ id: String(e._id), mandate: e.mandate, date: e.date,
    label: e.label, kind: e.kind, amount: e.lines.bank, matched: matched.has(String(e._id)) }));
  const byAmount = Map.groupBy(movements.filter(m => !m.matched && m.kind !== 'opening'), m => m.amount);
  const rows = imported.map(({ _id, label, date, amount, reference, entry, reason, history }) => {
    const eligible = entry || reason ? [] : byAmount.get(amount) || [];
    const exact = eligible.filter(m => normalize(m.label) && [reference, label].some(v => normalize(v) === normalize(m.label)));
    const nearby = eligible.filter(m => Math.abs(Date.parse(m.date) - Date.parse(date)) <= 3 * 86400000);
    const best = exact.length ? exact : nearby;
    return { id: String(_id), label, date, amount, reference, entry, reason, version: history?.length || 0,
      suggestion: best.length === 1 ? best[0].id : undefined };
  });
  // Two statement lines can each have the same single candidate. Leave that choice to the manager.
  for (const [entry, candidates] of Map.groupBy(rows, r => r.suggestion)) {
    if (entry && candidates.length > 1) for (const row of candidates) delete row.suggestion;
  }
  return { until, rows, movements, balance, funds: balance.available + balance.pending + balance.fees - balance.collected };
}

export async function bankMatch(ctx, body) {
  const hoa = await scope(ctx);
  ensure(ctx.write && validId(body?.line));
  return db.transaction(async () => {
    await configs.update({ _id: hoa }, { $inc: { version: 1 } });
    const row = await lines.findOne({ hoa, _id: id(body.line) });
    ensure(row);
    if (body.version !== undefined) ensure(body.version === (row.history?.length || 0), 'Ligne modifiée, actualisez le relevé.');
    const changes = {};
    if (body.action === 'unlink') {
      ensure((row.entry || row.reason) && (body.version !== undefined || body.previous === (row.entry || row.reason)));
      changes.$unset = { entry: '', reason: '' };
    } else {
      ensure(!row.entry && !row.reason);
      if (body.action === 'exclude') {
        ensure(typeof body.reason === 'string' && body.reason.trim() && body.reason.length <= 250);
        changes.$set = { reason: body.reason.trim() };
      } else {
        ensure(body.action === 'link' && validId(body.entry));
        const movement = await journal.findOne({ hoa, _id: id(body.entry), 'lines.bank': row.amount, kind: { $ne: 'opening' } });
        ensure(movement && !await lines.findOne({ hoa, entry: body.entry }), 'Mouvement indisponible ou montant différent.');
        changes.$set = { entry: body.entry };
      }
    }
    const entry = row.entry || changes.$set?.entry;
    if (entry) {
      const movement = await journal.findOne({ hoa, _id: id(entry) });
      const mandate = movement && await db.get('agencyrecords').findOne({ hoa, _id: id(movement.mandate), kind: 'mandate' });
      ensure(mandate && (!mandate.closed || mandate.closed < movement.date.slice(0, 7)), 'Période clôturée.');
    }
    await lines.update({ _id: row._id }, { ...changes, $push: { history: { actor: ctx.actor, at: new Date(), action: body.action, ...changes.$set } } });
    return { saved: true };
  });
}

export async function checkBankClose(hoa, period, month) {
  const config = await configs.findOne({ _id: hoa });
  if (!config.settings?.bankFrom || config.settings.bankFrom > month) return;
  const from = config.settings.bankFrom + '-01';
  const required = period.filter(e => e.date >= from && e.lines.bank && e.kind !== 'opening').map(e => String(e._id));
  ensure(await lines.count({ hoa, entry: { $in: required }, date: { $lte: month + '-31' } }) === required.length, 'Des mouvements du mandat restent à rapprocher.');
  ensure(!await lines.findOne({ hoa, entry: { $exists: false }, reason: { $exists: false }, date: { $gte: from, $lte: month + '-31' } }),
    'Des lignes du compte mandants restent à identifier.');
}
