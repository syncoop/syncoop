import db from '../db/connection.js';

const HOUR = 3600000;

/** What the administrators see and decide about the modules: { _id, off, used, problem: { code, date } }. Never what was sent, nor the answers. */
export const states = db.get('modules');

const seen = new Map();

async function save(id, changes) {
  // A log must not change the result of what is being done, nor be part of it
  if (!db.inTransaction()) {
    await states.update({ _id: id }, changes, { upsert: true }).catch(() => {});
  }
}

export async function reportProblem(id, code) {
  seen.delete(id);
  await save(id, { $set: { problem: { code, date: new Date() } } });
}

/** Written once an hour, or after a problem. */
export async function reportSuccess(id) {
  if (!(Date.now() - seen.get(id) < HOUR)) {
    seen.set(id, Date.now());
    await save(id, { $set: { used: new Date() }, $unset: { problem: '' } });
  }
}
