import db, { id } from '../db/connection.js';
import config from '../config.js';
import { getToday } from './scirules.js';
import { RuleError, InvalidRequestError } from './errors.js';

const policies = db.get('organisationPolicies');
const entities = db.get('condominiums');
const hoas = db.get('hoas');
export async function startTrial(hoa, days) {
  const trial = new Date(Date.now() + days * 86400000);
  await policies.update({ _id: hoa._id }, { $setOnInsert: { trial } }, { upsert: true });
}

export async function policy(target) {
  return await policies.findOne({ _id: id(target.hoa || target._id) }) || {};
}

/** Count linked lots only once within the same active portfolio, including vacant properties. */
export async function portfolioUnits(hoa) {
  const active = await entities.find({ hoa: id(hoa), archived: { $exists: false } }, { projection: { _id: 1 } });
  const condo = { $in: active.map(c => c._id) };
  const annexes = config.plan.includeAnnexes;
  const lots = await db.get('estates').find({ condo, ...(!annexes && { type: { $nin: ['parking_space', 'cellar', 'attic', 'garden'] } }) }, { projection: { _id: 1 } });
  const ids = new Set(lots.map(l => String(l._id)));
  const properties = await db.get('sciproperties').find({ condo, ...(!annexes && { type: { $ne: 'parking' } }),
    $or: [{ saledate: null }, { saledate: { $gt: getToday() } }] }, { projection: { link: 1 } });
  return { lot: lots.length, rental: properties.filter(p => !ids.has(String(p.link?.estate))).length };
}

export async function subscribed(hoa, pro = false) {
  if (!config.plan?.units) return true;
  if (pro && !config.plan.pro) return false;
  const options = await policy({ _id: hoa });
  if (options.suspended) return false;
  return options.trial > new Date() || !!await db.get('planorders').findOne({
    condo: id(hoa), kind: 'plan', state: 'paid', to: { $gt: getToday() }, ...(pro && { level: 'pro' })
  }, { projection: { _id: 1 } });
}

// Check the final portfolio, not each intermediate row of a building or import.
export async function withUnits(hoa, task) {
  if (!config.plan?.units) return task();
  return db.transaction(async () => {
    const _id = id(hoa);
    await policies.update({ _id }, { $inc: { version: 1 } }, { upsert: true });
    if (await subscribed(_id)) return task();
    const total = async () => {
      const counts = await portfolioUnits(_id);
      return counts.lot + counts.rental;
    };
    const before = await total();
    const result = await task();
    if (await total() > Math.max(before, config.plan.freeUnits)) {
      throw new RuleError('plan_units', 'The free portfolio allowance has been reached.');
    }
    return result;
  });
}

// Serialize competing allocations through the policy document in the same transaction.
export function allocate(hoa, field, task) {
  return db.transaction(async () => {
    const _id = id(hoa);
    const options = await policies.findOne({ _id });
    if (options?.[field] != null) {
      await policies.update({ _id }, { $inc: { version: 1 } });
      const current = await hoas.findOne({ _id });
      const count = field === 'entities' ? await entities.count({ hoa: _id, archived: { $exists: false } })
        : (current.users?.length || 0) + (current.accountants?.length || 0);
      if (count >= options[field]) throw new RuleError('organisation_quota', 'The organisation has reached its limit.');
    }
    return field === 'entities' ? withUnits(_id, task) : task();
  });
}

export async function setPolicy(hoa, body, subscription) {
  const _id = id(hoa);
  if (!await hoas.findOne({ _id })) throw new InvalidRequestError('Unknown organisation.');
  let values;
  if (subscription) {
    const { suspended, trial } = body;
    if (!config.plan || typeof suspended !== 'boolean' || (trial !== null && (typeof trial !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(trial) || !Number.isFinite(Date.parse(trial)) || new Date(trial).toISOString().slice(0, 10) !== trial))) throw new InvalidRequestError('Invalid subscription.');
    values = { suspended, trial: trial && new Date(trial + 'T23:59:59.999Z') };
  } else {
    const { entities, collaborators } = body;
    if (![entities, collaborators].every(value => value === null || (Number.isSafeInteger(value) && value >= 0))) throw new InvalidRequestError('Invalid quota.');
    values = { entities, collaborators };
  }
  await policies.update({ _id }, { $set: values }, { upsert: true });
  return values;
}

export async function usage() {
  const today = getToday();
  const [organisations, limits, condos, documents, estates, orders] = await Promise.all([
    hoas.find({}, { projection: { name: 1, users: 1, accountants: 1 } }),
    policies.find(), entities.find({}, { projection: { hoa: 1, archived: 1 } }),
    ...['documents', 'estates'].map(name => db.get(name).aggregate([{ $group: { _id: '$condo', total: { $sum: 1 } } }])),
    db.get('planorders').aggregate([{ $match: { kind: 'plan', state: 'paid' } }, { $group: { _id: '$condo', until: { $max: '$to' } } }])
  ]);
  const index = list => new Map(list.map(item => [String(item._id), item]));
  const rules = index(limits);
  const plans = index(orders);
  const docs = index(documents);
  const lots = index(estates);
  const rows = index(organisations.map(({ _id, name, users, accountants }) => {
    const { entities = null, collaborators = null, suspended = false, trial = null } = rules.get(String(_id)) || {};
    return { _id, name, entities, collaborators, trial, suspended, until: plans.get(String(_id))?.until,
      people: (users?.length || 0) + (accountants?.length || 0), active: 0, archived: 0, documents: 0, lots: 0, paid: 0 };
  }));
  for (const condo of condos) {
    const row = rows.get(String(condo.hoa));
    if (!row) continue;
    const key = String(condo._id);
    row[condo.archived ? 'archived' : 'active']++;
    row.documents += docs.get(key)?.total || 0;
    row.lots += lots.get(key)?.total || 0;
    if (plans.get(key)?.until > today) row.paid++;
  }
  return { enabled: !!config.plan, today, items: [...rows.values()] };
}
