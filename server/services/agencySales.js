import Joi from 'joi';

// Opt-in transaction activity. A sale file never posts to the management ledger.
export const sales = {
  stages: ['valuation', 'marketed', 'offer', 'agreement', 'deed', 'lost'],
  schema: ({ common, ref, date, cents, note }) => Joi.object({
    ...common, contact: ref, person: ref, date, amount: cents.positive().required(), note
  })
};
