import Joi from 'joi';
import * as models from './models.js';
import { Store, amount, oid } from './sci.js';

/** Loans and subsidies of a condominium, and uses of its works fund. Their entries are linked to them, with the field `funding`. */
export const fundings = new Store('fundings', {
  type: Joi.string().valid('loan', 'subsidy', 'worksfund').required(),
  label: Joi.string().trim().max(200).required(),
  amount: amount().required(),
  date: Joi.date().required(), // Of the contract, or of the notification of the subsidy
  budget: oid(), // The works. A loan without it was entirely used before
  division: models.division.required(), // Between the owners who benefit from it
  source: Joi.string().valid('state', 'local'), // Who pays the subsidy: not the same account
  receipts: Joi.array().items(Joi.object().keys({ date: Joi.date().required(), amount: amount().required() })).required(),
  // Of a loan
  rate: Joi.number().min(0).max(30), // By year, in percents
  count: Joi.number().integer().min(1).max(480), // Of payments
  every: Joi.number().integer().valid(1, 3, 6, 12), // In months
  firstdate: Joi.date(),
  insurance: amount(), // By payment
  done: Joi.number().integer().min(0) // Payments already in the books, or paid before the first year
});

/** What was due when an estate was sold, as it was calculated on that day. */
export const sales = new Store('estatesales', {
  estate: oid().required(),
  date: Joi.date().required(),
  sellers: Joi.array().items(Joi.object().keys({ user: oid(), guest: oid(), name: Joi.string().allow('') })).required(),
  // What the application cannot know
  deferred: amount(), // Works paid over several years, article 33 of the law
  guarantee: amount(), // Paid by the guarantor of a loan instead of the seller
  accelerated: amount(), // Provisions due in advance, article 19-2 of the law
  litigation: Joi.string().trim().allow('').max(5000),
  figures: Joi.object().required()
});
