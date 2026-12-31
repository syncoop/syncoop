import Joi from 'joi';
import * as models from './models.js';
import { Store, amount, oid } from './sci.js';

/**
 * Daily management, the same for a condominium and an SCI. A `target` is what is managed: an estate of the condominium or a property of the
 * SCI. A `payer` is who pays for it: the owner of the estate, or the lease of the tenants.
 */
const text = (max = 200) => Joi.string().trim().allow('').max(max);
const day = () => Joi.date();
const list = (items, max = 50) => Joi.array().items(items).max(max);

/* ---- Late payments ---- */

export const REMINDERS = ['before', 'friendly', 'formal'];
export const reminders = new Store('reminders', {
  target: oid().required(),
  payer: text().required(), // `user:` or `guest:` with its identifier, or `lease`
  kind: Joi.string().valid(...REMINDERS).required(),
  date: day().required(),
  amount: amount().required(),
  since: day(), // Oldest amount
  document: oid(), // Of the formal notice
  channels: list(Joi.string().valid('email', 'sms'), 2), // How it was sent
  user: oid()
});
reminders.collection.createIndex({ condo: 1, target: 1, date: -1 });

/** Interest and recovery costs added to what a late co-owner or tenant owes. */
export const latefees = new Store('latefees', {
  target: oid().required(),
  payer: text().required(),
  kind: Joi.string().valid('interest', 'cost').required(),
  label: text(300).required(),
  date: day().required(),
  amount: amount().required(),
  from: day(), // Of the interest
  to: day(),
  segments: list(Joi.object().keys({ from: day().required(), to: day().required(), days: Joi.number().required(), base: amount().required(), rate: Joi.number().required(), amount: amount().required() }), 1000),
  agreed: Joi.boolean(), // The rate is the one of the contract, not the legal one
  rates: Joi.object().pattern(/^\d{4}-[12]$/, Joi.number().min(0).max(30)), // Legal rates which were not confirmed yet, by half-year
  entry: oid(), // Of a condominium
  call: oid() // Of an SCI
});
latefees.collection.createIndex({ condo: 1, target: 1, date: -1 });

/* ---- Letters ---- */

export const templates = new Store('lettertemplates', { name: text(100).required(), subject: text().required(), text: text(10000).required() });

/** Letters written with a template or freely, with who receives each one: see `getPeople` of MailService for its key. */
export const letters = new Store('letters', {
  key: text().required(), kind: Joi.string().valid('formalnotice', 'other').required(), document: oid().required()
});
letters.collection.createIndex({ document: 1 });

/* ---- Suppliers ---- */

export const suppliers = new Store('suppliers', {
  name: text().required(),
  activity: text(),
  siren: Joi.string().pattern(/^\d{9}$/),
  contact: text(),
  email: Joi.string().email(),
  phone: text(50),
  address: models.address,
  iban: text(40),
  bic: text(11),
  insurance: Joi.object().keys({ company: text(), number: text(100), until: day() }), // Professional liability
  note: text(5000)
});

export const contracts = new Store('contracts', {
  supplier: oid(),
  label: text().required(),
  type: Joi.string().valid('maintenance', 'insurance', 'energy', 'management', 'other').required(),
  reference: text(100),
  amount: amount(), // For a year
  startdate: day().required(),
  enddate: day(), // Of the first period
  renewal: Joi.number().integer().min(0).max(120).required(), // Months of each new period, 0 when it ends by itself
  notice: Joi.number().integer().min(0).max(24).required(), // Months before the end of a period
  ended: day(),
  document: oid(),
  note: text(5000)
});

/* ---- Incidents, works and claims ---- */

export const MATTER_STATES = ['new', 'accepted', 'quotes', 'ordered', 'done', 'refused'];
export const matters = new Store('matters', {
  num: Joi.number().integer().required(),
  type: Joi.string().valid('incident', 'works', 'claim').required(),
  title: text().required(),
  description: text(5000),
  place: text(), // Where it is, in words
  target: oid(),
  urgent: Joi.boolean().required(),
  shared: Joi.boolean().required(), // Seen by everybody, otherwise by its author and the managers
  state: Joi.string().valid(...MATTER_STATES).required(),
  author: oid(),
  supplier: oid(),
  cost: amount(),
  quotes: list(Joi.object().keys({ _id: oid().required(), supplier: oid(), label: text().required(), amount: amount().required(), date: day().required(), file: oid(), chosen: Joi.boolean() })).required(),
  insurance: Joi.object().keys({ company: text(), reference: text(100), declared: day(), expert: day(), paid: amount() }),
  files: list(Joi.object().keys({ _id: oid().required(), name: text().required(), filetype: Joi.string().valid('pdf', 'jpg').required(), user: oid(), date: day().required(), managers: Joi.boolean() }), 60).required(),
  events: list(Joi.object().keys({ date: day().required(), user: oid(), state: Joi.string().valid(...MATTER_STATES), text: text(5000), managers: Joi.boolean() }), 500).required(),
  closed: day()
});
matters.collection.createIndex({ condo: 1, num: 1 }, { unique: true });

/* ---- Maintenance log ---- */

export const LOG_TYPES = ['maintenance', 'works', 'diagnostic', 'insurance', 'planned'];
export const logentries = new Store('logentries', {
  type: Joi.string().valid(...LOG_TYPES).required(),
  title: text().required(),
  date: day().required(), // Expected one for the planned works
  until: day(), // End of validity
  target: oid(),
  supplier: oid(),
  company: text(), // Without supplier: kept as it was
  cost: amount(),
  reference: text(100), // Of the insurance of the works
  document: oid(),
  matter: oid(),
  planned: day(), // Expected date of the works of the plan, once they are done
  assembly: oid(), // Which decides about the planned works, with the item of its agenda
  agendaitem: oid(),
  budget: oid(), // Of the voted works
  note: text(5000)
});
logentries.collection.createIndex({ condo: 1, matter: 1 });

/** Adoption of the multi-year works plan: one by condominium. */
export const worksplans = new Store('worksplans', {
  adopted: day(), // Outside the application, otherwise the assembly gives it
  assembly: oid(),
  agendaitem: oid(),
  amount: amount().required() // Of the works when it was adopted
}, { single: true });

/* ---- Meters ---- */

export const METERS = { water_cold: 'm³', water_hot: 'm³', heating: 'kWh', heating_units: 'u', electricity: 'kWh', gas: 'm³' };
export const meters = new Store('meters', {
  type: Joi.string().valid(...Object.keys(METERS)).required(),
  number: text(100).required(),
  target: oid(), // None for the main meter
  place: text(),
  factor: Joi.number().greater(0).max(1000).required(), // Of the radiator for the heat cost allocators
  removed: day(),
  note: text(1000)
});
export const readings = new Store('meterreadings', {
  meter: oid().required(),
  date: day().required(),
  value: Joi.number().min(0).max(1e9).required(),
  reset: Joi.number().min(0).max(1e9), // First value of the new device, when it was replaced on that day
  estimated: Joi.boolean(),
  automatic: Joi.boolean() // Given by the service of the network
});
readings.collection.createIndex({ condo: 1, meter: 1, date: 1 }, { unique: true });

/* ---- Daily life ---- */

export const events = new Store('events', {
  title: text().required(), date: day().required(), enddate: day().min(Joi.ref('date')), allday: Joi.boolean().required(), place: text(500), description: text(5000), managers: Joi.boolean().required()
});

export const polls = new Store('polls', {
  question: text(500).required(),
  description: text(5000),
  options: Joi.array().items(Joi.object().keys({ _id: oid().required(), label: text().required() })).min(2).max(20).required(),
  multiple: Joi.boolean().required(),
  secret: Joi.boolean().required(), // The names are given to nobody
  enddate: day(),
  closed: day(),
  answers: Joi.array().items(Joi.object().keys({ user: oid().required(), options: Joi.array().items(oid()).min(1).required(), date: day().required() })).required()
});
