import Joi from 'joi';
import { Store, amount, oid } from './sci.js';

const text = (max = 500) => Joi.string().trim().allow('').max(max);

/** Accounts of a condominium or an SCI with external providers. For the letters, the signatures, the register and the drives, it is the one of the organisation: `condo` is its identifier, or the one of the user for their own drive. */
export const connectors = new Store('connectors', {
  kind: Joi.string().valid('letters', 'payment', 'einvoice', 'register', 'signature', 'pdfsign', 'drive', 'sms', 'bankaccount', 'calendar', 'aiprovider', 'listingfeed', 'crmprovider').required(),
  provider: text(50).required(),
  credentials: Joi.string().required(), // Encrypted
  test: Joi.boolean().required(),
  updated: Joi.date().required()
});
connectors.collection.createIndex({ condo: 1, kind: 1, provider: 1 }, { unique: true });

/** What somebody pays on the page of a provider. It is only `paid` once the provider says so. */
export const PAYMENT_STATES = ['created', 'pending', 'paid', 'failed', 'canceled', 'expired'];
export const payments = new Store('onlinepayments', {
  kind: Joi.string().valid('charge', 'plan').required(), // Paid to the condominium or the SCI, or to the operator of this service
  target: oid().required(), // Estate of a condominium, lease of an SCI, or order of the plan
  label: text(200).required(),
  allocations: Joi.array().items(Joi.object({ target: oid().required(), payer: text(100).required(), amount: amount().positive().required() })),
  recurring: Joi.boolean(),
  sourcePayment: oid(),
  payer: text(100).required(), // Key of the person
  provider: text(50).required(),
  test: Joi.boolean().required(),
  amount: amount().greater(0).required(),
  state: Joi.string().valid(...PAYMENT_STATES).required(),
  reference: text(200), // Of the provider
  url: text(3000), // Page of the provider
  method: text(50),
  date: Joi.date(), // When it was paid
  fee: amount(),
  refunded: amount(),
  // What is already in the books: the fees and the refunds are sometimes known later
  booked: Joi.object().keys({ amount: Joi.number().required(), fee: Joi.number().required(), refunded: Joi.number().required() }),
  links: Joi.array().items(oid()), // Entries of a condominium, or operations of an SCI
  checked: Joi.date(),
  error: text(100),
  reason: text(300)
});
payments.collection.createIndex({ condo: 1, created: -1 });
payments.collection.createIndex({ state: 1, checked: 1 });

/** Orders of the paid plans of this service, by a condominium or an SCI. For the `pro` level it is an organisation: `condo` is its identifier. */
const invoice = Joi.object().keys({ number: text(30).required(), date: Joi.date().required(), filed: Joi.boolean() }); // `filed`: in the documents
export const orders = new Store('planorders', {
  reference: text(20).required(), // Of the bank transfer
  state: Joi.string().valid('waiting', 'paid', 'canceled', 'refunded').required(),
  level: Joi.string().valid('premium', 'pro').required(),
  organisation: Joi.boolean(),
  units: Joi.object({ lot: Joi.number().integer().min(0).required(), rental: Joi.number().integer().min(0).required(), included: Joi.number().integer().min(0).required() }),
  kind: Joi.string().valid('plan', 'letters').required(), // `letters`: only more letters, until the end of the plan
  people: Joi.number().integer(), // What the price depends on, on the day of the order
  entities: Joi.number().integer(),
  extras: Joi.array().items(Joi.object({
    key: Joi.string().valid('lot', 'rental', 'collaborator', 'syndic', 'management', 'letting').required(),
    count: Joi.number().integer().min(0).required(), unit: Joi.number().positive().required()
  })),
  letters: Joi.number().integer().min(0).required(), // Registered letters included, with the ones added
  signatures: Joi.number().integer().min(0), // Documents to sign included
  name: text(100).required(),
  months: Joi.number().integer().required(),
  price: Joi.number().required(), // Without the VAT
  rate: Joi.number().required(),
  vat: Joi.number().required(),
  total: Joi.number().required(),
  buyer: Joi.object().keys({ name: text(300).required(), address: text(500), siren: text(20) }).required(),
  user: oid(), // Who ordered it, and declared to have the power to do so
  category: text(50), // Of the expense. Without it, somebody else pays: only the invoice is kept
  method: text(50), // `transfer`, or a provider
  paid: Joi.date(),
  from: Joi.date(),
  to: Joi.date(), // The first day without the plan
  invoice,
  credit: invoice, // Credit note of a refund
  item: oid(), // Expense or operation
  payment: oid(),
  seller: Joi.object(), // Of the invoice, as it was
  error: text(100), // Of the books
  autoRenew: Joi.boolean(),
  previous: oid(),
  noticed: Joi.date()
});
orders.collection.createIndex({ condo: 1, created: -1 });
orders.collection.createIndex({ autoRenew: 1, to: 1 }, { partialFilterExpression: { autoRenew: true } });
orders.collection.createIndex({ previous: 1 }, { unique: true, partialFilterExpression: { previous: { $exists: true } } });
orders.collection.createIndex({ reference: 1 }, { unique: true });
for (const key of ['invoice', 'credit']) {
  orders.collection.createIndex({ [key + '.number']: 1 }, { unique: true, partialFilterExpression: { [key + '.number']: { $exists: true } } });
}

/** Electronic invoices sent to the tenants, and received from the suppliers. */
export const INVOICE_STATES = ['issued', 'sending', 'sent', 'delivered', 'accepted', 'disputed', 'refused', 'rejected', 'failed', 'received', 'recorded'];
export const einvoices = new Store('einvoices', {
  direction: Joi.string().valid('in', 'out').required(),
  provider: text(50).required(),
  test: Joi.boolean().required(),
  state: Joi.string().valid(...INVOICE_STATES).required(),
  events: Joi.array().items(Joi.object().keys({ code: text(50).required(), date: Joi.date().required(), reason: text(500) })).required(),
  reference: text(100), // Of the provider
  number: text(100).required(),
  date: Joi.date().required(),
  duedate: Joi.date(),
  credit: Joi.boolean(), // Credit note
  partner: Joi.object().keys({ name: text(300).required(), siren: text(20), vat: text(30), iban: text(34) }).required(),
  total: Joi.number().required(), // With the VAT
  vat: Joi.number().required(),
  fee: text(80), // Unique invoice number within the organisation and environment
  billing: Joi.object(), // Snapshot of the issued management fee
  call: oid(), // Rent which is invoiced
  lease: oid(),
  collected: amount(), // Part of the payment which was declared
  document: oid(), // Once recorded, with the expense or the operation
  item: oid(),
  checked: Joi.date(),
  error: text(100),
  reason: text(500)
});
einvoices.collection.createIndex({ condo: 1, created: -1 });
einvoices.collection.createIndex({ condo: 1, provider: 1, direction: 1, reference: 1 }, { unique: true, partialFilterExpression: { reference: { $exists: true } } });
einvoices.collection.createIndex({ condo: 1, fee: 1, test: 1 }, { unique: true, partialFilterExpression: { fee: { $exists: true } } });
// An invoice is only sent once
einvoices.collection.createIndex({ call: 1 }, { unique: true, partialFilterExpression: { call: { $exists: true } } });
