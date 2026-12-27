import db from '../db/connection.js';
import { RuleError } from '../services/errors.js';
import { runAlone } from '../services/lock.js';

const turns = db.get('moduleturns');

/**
 * Wait before a call to a service which limits them: `gap` milliseconds between two calls, `day` calls a day, and `hour` calls an hour. The turns are in the database, as
 * the jobs and the website have their own process.
 */
export async function takeTurn(id, { gap, day, hour = Infinity }) {
  const delay = await runAlone('turn' + id, async () => {
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);
    const last = await turns.findOne({ _id: id });
    const count = last?.today === today ? last.count : 0;
    const time = new Date(now).toISOString().slice(0, 13);
    const hourly = last?.time === time ? last.hourly : 0;
    if (count >= day || hourly >= hour) {
      throw Object.assign(new RuleError('metering_quota', 'The largest number of calls is reached.'), { whole: true });
    }
    const start = Math.max(now, last?.next?.getTime() || 0);
    await turns.update({ _id: id }, { $set: { today, count: count + 1, time, hourly: hourly + 1, next: new Date(start + gap) } }, { upsert: true });
    return start - now;
  });
  await new Promise((resolve) => setTimeout(resolve, delay));
}
