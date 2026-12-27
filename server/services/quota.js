import db from '../db/connection.js';

const DUPLICATE_KEY = 11000;
const DAY = 86400000;

/** What the operator pays to a provider, counted for each month. The counters are a list of [name, maximum]. */
const quotas = db.get('quotas');
quotas.createIndex({ date: 1 }, { expireAfterSeconds: 100 * DAY / 1000 });

const getId = (name) => new Date().toISOString().slice(0, 7) + ' ' + name;

/** What is left this month. */
export async function getLeft(counters) {
  const left = await Promise.all(counters.map(async ([name, max]) => max - ((await quotas.findOne({ _id: getId(name) }))?.count || 0)));
  return Math.max(0, Math.min(...left));
}

/** Count one more, before it is sent, only when all the limits allow it. */
export async function reserve(counters) {
  const done = [];
  for (const [name, max] of counters) {
    const _id = getId(name);
    try {
      if (max <= 0) {
        throw Object.assign(new Error('Nothing is allowed.'), { code: DUPLICATE_KEY });
      }
      // Over the limit, nothing is found and the same identifier cannot be added again
      await quotas.update({ _id, count: { $lt: max } }, { $inc: { count: 1 }, $setOnInsert: { date: new Date() } }, { upsert: true });
      done.push(_id);
    } catch (error) {
      await Promise.all(done.map((counter) => quotas.update({ _id: counter }, { $inc: { count: -1 } })));
      if (error.code !== DUPLICATE_KEY) {
        throw error;
      }
      return false;
    }
  }
  return true;
}
