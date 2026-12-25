import db from '../db/connection.js';

/** Remember the last success of a job, for the monitoring. A failure stops the process, and is in the logs. */
export async function runJob(name, task) {
  await task();
  const query = { name };
  await db.get('jobs').insertIfMissing(query, query);
  await db.get('jobs').update(query, { $set: { done: new Date() } });
}
