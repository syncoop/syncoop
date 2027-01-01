import Joi from 'joi';

// Opt-in transaction activity. A sale file never posts to the management ledger.
export const sales = {
  stages: ['valuation', 'marketed', 'offer', 'agreement', 'deed', 'lost'],
  terms: ({ ref, date, cents }) => Joi.object({
    record: ref, revision: Joi.number().integer().min(0).required(), amount: cents.positive().required(),
    commission: cents.required().max(Joi.ref('amount')), date
  }),
  revise(sale, input, meta, ensure) {
    ensure(!['deed', 'lost'].includes(sale.stage) && input.revision === (sale.revision || 0));
    const { amount, commission, date } = input;
    const previous = { date: sale.date, amount: sale.amount, commission: sale.commission, stage: sale.stage };
    return { $set: { amount, commission, date, ...meta }, $inc: { revision: 1 }, $push: { prices: { ...previous, ...meta } } };
  },
  schema: ({ common, ref, date, cents, note }) => Joi.object({
    ...common, contact: ref, person: ref, date, amount: cents.positive().required(), note
  })
};
