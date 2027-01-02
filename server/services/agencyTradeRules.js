import * as z from 'zod';

const ref = z.string().regex(/^[a-f0-9]{24}$/);
const date = z.iso.date();
const text = z.string().trim().min(1).max(160);
const note = z.string().trim().min(1).max(2000);
const amount = z.number().int().positive().max(1e11);
const rate = z.number().int().min(0).max(10000);
const terms = { amount, date, end: date };
const home = { city: text, rooms: z.number().int().positive().max(500), area: z.number().positive().max(100000) };
const kinds = {
  delegate: { person: ref },
  submit: { note }, respond: { result: z.enum(['approved', 'returned']), note },
  criteria: { intent: z.enum(['buy', 'rent', 'sell', 'let']), ...home, amount },
  describe: home,
  valuation: { date, amount, note }, follow: { date, note },
  propose: { target: ref, date, note },
  visit: { target: ref, date, note },
  contract: { number: text, property: ref, mandateType: z.enum(['simple', 'exclusive']), date, end: date },
  terminate: { date, note },
  offer: { contact: ref, ...terms },
  counter: { index: z.number().int().nonnegative(), ...terms },
  decide: { index: z.number().int().nonnegative(), result: z.enum(['accepted', 'rejected', 'withdrawn']), date },
  condition: { label: text, date },
  resolve: { index: z.number().int().nonnegative(), result: z.enum(['met', 'failed']), date },
  agreement: { form: z.enum(['promise', 'compromise']), date, notary: text, end: date },
  finance: { result: z.enum(['cash', 'pending', 'approved', 'denied']), date },
  deed: { date, number: text },
  tariff: { rate, threshold: amount, upperRate: rate },
  share: { beneficiary: ref, role: z.enum(['agent', 'referrer']), rate },
  unshare: { beneficiary: ref },
  invoice: { beneficiary: ref, number: text, date, amount },
  payment: { beneficiary: ref, number: text, date, amount },
  publish: { transaction: z.literal('sale'), title: text, description: note, postalCode: z.string().regex(/^\d{5}$/),
    amount, commission: amount.or(z.literal(0)), payer: z.enum(['buyer', 'seller']) },
  withdraw: {}, archive: {}
};
export const tradeCommand = z.discriminatedUnion('action', Object.entries(kinds).map(([action, fields]) =>
  z.strictObject({ action: z.literal(action), record: ref, version: z.number().int().nonnegative(), ...fields })));
