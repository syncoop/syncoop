import Joi from 'joi';
import { sales } from './agencySales.js';
import { InvalidRequestError } from './errors.js';

export function ensure(condition, message = 'Dossier ou référence invalide.') {
  if (!condition) throw new InvalidRequestError(message);
}

const ref = Joi.string().pattern(/^[a-f0-9]{24}$/).required();
const date = Joi.string().pattern(/^\d{4}-\d\d-\d\d$/).custom((v, h) =>
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v) ? v : h.error('any.invalid')).required();
const label = Joi.string().trim().min(1).max(160).required();
const cents = Joi.number().integer().min(0).max(1e11);
const email = Joi.string().trim().email().max(254);
export const settings = Joi.object({
  activities: Joi.array().items(Joi.string().valid('syndic', 'management', 'letting', 'sales')).unique().min(1).required(),
  automation: Joi.array().items(Joi.string().valid('receipts', 'reports', 'renewals', 'arrears')).unique(),
  notices: Joi.array().items(Joi.string().valid('messages', 'reports', 'visits', 'reminders', 'documents')).unique(),
  templates: Joi.object().pattern(/^(messages|reports|visits|reminders|documents)$/, Joi.string().trim().max(800)),
  greeting: Joi.string().trim().max(400),
  bankFrom: Joi.string().pattern(/^\d{4}-(0[1-9]|1[0-2])$/),
  visits: Joi.object({
    splitName: Joi.boolean(), phone: Joi.boolean(), verify: Joi.boolean(), message: Joi.boolean(), automatic: Joi.boolean(),
    duration: Joi.number().integer().min(5).max(240), leadHours: Joi.number().integer().min(0).max(720),
    questions: Joi.array().items(label.optional()).unique().max(5)
  }),
  brand: label, email, color: Joi.string().pattern(/^#[0-9a-f]{6}$/i)
});
const common = { condo: ref, label };
const property = { ...common, property: ref };
const movement = { mandate: ref, date, label };
const note = Joi.string().trim().max(3000);
const assignment = { ...common, date, person: ref, note };
const time = Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/);
export const codeRequest = Joi.object({ slot: ref, email: email.required(), language: Joi.string().valid('fr', 'en') });
export const booking = options => codeRequest.keys({
  name: label, ...(options.splitName && { firstname: label }),
  ...(options.phone && { phone: Joi.string().pattern(/^[+]?[0-9 ().-]{7,30}$/).pattern(/^(?:[^0-9]*[0-9]){7}/).required() }),
  ...(options.message && { message: note }),
  ...(options.questions?.length && { answers: Joi.array().items(Joi.string().trim().max(500)).length(options.questions.length).required() }),
  challenge: ref.optional(), code: Joi.string().pattern(/^[0-9]{6}$/)
}).and('challenge', 'code');
export const schemas = {
  openSlot: Joi.object({ listing: ref, person: ref, date, time: time.required() }),
  revokeSlots: Joi.object({ listing: ref }),
  saleTerms: sales.terms({ ref, date, cents }),
  sale: sales.schema({ common, ref, date, cents, note }),
  prospect: Joi.object({ ...assignment, contact: ref, origin: label }),
  intervention: Joi.object({ ...assignment, property: ref, contact: ref }),
  viewing: Joi.object({ ...assignment, listing: ref, contact: ref, time: time.required() }),
  contact: Joi.object({ ...common, email: email.required(), phone: Joi.string().trim().max(40) }),
  tenant: Joi.object({ condo: ref, contact: ref, lease: ref }),
  mandate: Joi.object({ ...property, contact: ref, date, end: date, basisPoints: Joi.number().integer().min(0).max(10000).required(),
    retention: cents, vatRate: Joi.number().integer().min(0).max(10000), clauses: Joi.string().trim().max(30000) }),
  task: Joi.object({ ...assignment, time }),
  listing: Joi.object({ ...property, transaction: Joi.string().valid('rent').default('rent'), rent: cents.positive().required(), note: Joi.string().trim().max(3000) }),
  candidate: Joi.object({ listing: ref, contact: ref, date }),
  message: Joi.object({ ...common, contact: ref, requestFile: Joi.boolean(), note: Joi.string().trim().max(3000).required() }),
  stage: Joi.object({ record: ref, stage: label, previous: label }),
  receipt: Joi.object({ ...movement, lease: ref.optional(), operation: ref.optional(), amount: cents.positive().required(), charges: cents.required() }).with('operation', 'lease'),
  opening: Joi.object({ ...movement, amount: cents.positive().required() }),
  serviceFee: Joi.object({ ...movement, serviceRef: label, amount: cents.positive().required() }),
  term: Joi.object({ mandate: ref, previous: date, end: date, label }),
  close: Joi.object({ mandate: ref, month: Joi.string().pattern(/^\d{4}-(0[1-9]|1[0-2])$/).required(),
    bank: Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER).required(), sequence: Joi.number().integer().min(0).required() }),
  expense: Joi.object({ ...movement, amount: cents.positive().required() }),
  cost: Joi.object({ ...movement, amount: cents.positive().required() }),
  matchFee: Joi.object({ mandate: ref, invoice: ref, collection: ref, action: Joi.string().valid('link', 'unlink').required() }),
  collect: Joi.object({ ...movement, amount: cents.positive().required() }),
  reserve: Joi.object({ mandate: ref, amount: cents.positive().required() }),
  settle: Joi.object({ ...movement, reservation: ref }),
  cancel: Joi.object({ mandate: ref, reservation: ref, label }),
  reverse: Joi.object({ ...movement, original: ref })
};

export function validate(schema, input) {
  const { value, error } = schema.required().validate(input, { convert: false });
  ensure(!error, error?.message);
  return value;
}

// Signed cents, debit positive. Pending transfers only reclassify the liability.
export function totals(entries) {
  const balances = { bank: 0, principal: 0, reserved: 0, fees: 0, collected: 0, costs: 0, overhead: 0 };
  for (const { lines } of entries) {
    let sum = 0;
    for (const [account, amount] of Object.entries(lines)) {
      ensure(Object.hasOwn(balances, account) && Number.isSafeInteger(amount));
      balances[account] += amount;
      ensure(Number.isSafeInteger(balances[account]));
      sum += amount;
    }
    ensure(sum === 0);
  }
  const { bank, principal, reserved, fees, collected, costs } = balances;
  return { bank, available: -principal || 0, pending: -reserved || 0, fees: -fees || 0, collected, margin: -fees - costs || 0 };
}

export const transferable = (mandate, available, day) => Math.max(0, available - (day > mandate.end ? 0 : mandate.retention || 0));

// Keep the original per-entry rounding, including corrections posted in a later month.
export function feeSummary(entries, month) {
  const period = entries.filter(e => e.date.startsWith(month));
  const { fees, collected, margin } = totals(period);
  const closing = totals(entries);
  const billed = period.filter(e => e.lines.fees);
  const split = billed.every(e => Number.isSafeInteger(e.feeNet) && Number.isSafeInteger(e.feeVat));
  const net = split ? billed.reduce((sum, e) => sum + e.feeNet, 0) : null;
  return { fees, collected, margin, net, vat: split ? fees - net : null, outstanding: closing.fees - closing.collected,
    count: billed.length, costs: fees - margin };
}

export function posting(kind, input, mandate, entries, today) {
  const { amount, charges, date = today } = input;
  ensure(date <= today && date >= mandate.date && (!entries.length || date >= entries.at(-1).date), 'Date hors période ou antérieure au journal.');
  const { available } = totals(entries);
  let lines;
  if (kind === 'opening') {
    ensure(!entries.length && date <= mandate.end, 'La reprise doit être la première écriture.');
    lines = { bank: amount, principal: -amount };
  } else if (kind === 'receipt') {
    ensure(date <= mandate.end && charges <= amount);
    const fee = Math.floor(((amount - charges) * mandate.basisPoints + 5000) / 10000);
    lines = { bank: amount, principal: fee - amount, fees: -fee };
  } else if (kind === 'serviceFee') {
    ensure(date <= mandate.end);
    // The cash stays in the client account until the agency actually withdraws its fees.
    lines = { principal: amount, fees: -amount };
  } else if (kind === 'collect') {
    lines = { bank: -amount, collected: amount };
  } else if (kind === 'expense') {
    lines = { bank: -amount, principal: amount };
  } else if (kind === 'reserve') {
    ensure(amount === transferable(mandate, available, today), 'Solde modifié, actualisez la préparation.');
    lines = { principal: amount, reserved: -amount };
  } else if (kind === 'cancel' || kind === 'settle') {
    const reservation = entries.find(e => String(e._id) === input.reservation && e.kind === 'reserve');
    ensure(reservation && !entries.some(e => e.reservation === input.reservation));
    lines = { reserved: reservation.amount, [kind === 'cancel' ? 'principal' : 'bank']: -reservation.amount };
  } else if (kind === 'reverse') {
    const original = entries.find(e => String(e._id) === input.original && ['receipt', 'serviceFee', 'expense', 'cost', 'collect', 'opening', 'settle'].includes(e.kind));
    ensure(original && !entries.some(e => e.original === input.original));
    // A returned payment restores available funds. Its reservation stays consumed.
    lines = Object.fromEntries(Object.entries(original.lines).map(([key, value]) => [key === 'reserved' ? 'principal' : key, -value]));
  } else {
    ensure(kind === 'cost');
    // Analytical cost only. Never debit a client's funds for the agency's overhead.
    lines = { costs: amount, overhead: -amount };
  }
  const result = totals([...entries, { lines }]);
  ensure(result.available >= 0 && result.pending >= 0 && result.bank >= 0 && result.collected >= 0 && result.fees >= result.collected, 'Fonds disponibles insuffisants.');
  ensure(result.bank === result.available + result.pending + (result.fees - result.collected), 'Journal déséquilibré.');
  const entry = { ...input, date, kind, lines };
  if (lines.fees && mandate.vatRate !== undefined) {
    const gross = Math.abs(lines.fees);
    const net = Math.round(gross * 10000 / (10000 + mandate.vatRate));
    entry.feeNet = -Math.sign(lines.fees) * net;
    entry.feeVat = -lines.fees - entry.feeNet;
  }
  return entry;
}
