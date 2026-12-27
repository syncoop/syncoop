import { randomUUID } from 'node:crypto';
import db from '../db/connection.js';

const LEASE = 30000; // A stopped process loses its lock after it
const PATIENCE = 60000;
const RETRY = 40;

const queues = new Map();
const locks = db.get('locks');
const wait = (delay) => new Promise((resolve) => setTimeout(resolve, delay));

/** The jobs have their own process, and there can be several servers: the lock is in the database. */
async function acquire(name, patience = PATIENCE) {
  const owner = randomUUID();
  const end = Date.now() + patience;
  for (;;) {
    try {
      const expires = new Date(Date.now() + LEASE);
      await locks.update({ _id: name, expires: { $lt: new Date() } }, { $set: { owner, expires } }, { upsert: true });
      break;
    } catch (error) {
      // Somebody else has it
      if (error.code !== 11000) {
        throw error;
      }
      if (Date.now() > end) {
        throw Object.assign(new Error('The lock `' + name + '` is still used.', { cause: error }), { locked: true });
      }
      await wait(RETRY + Math.random() * RETRY);
    }
  }
  const renewal = setInterval(() => {
    locks.update({ _id: name, owner }, { $set: { expires: new Date(Date.now() + LEASE) } }).catch(() => {});
  }, LEASE / 3);
  return async () => {
    clearInterval(renewal);
    await locks.remove({ _id: name, owner });
  };
}

async function runLocked(name, task, patience) {
  const release = await acquire(name, patience);
  try {
    return await task();
  } finally {
    // Without it, the lock expires by itself
    await release().catch(() => {});
  }
}

/** Returns false, without waiting, when somebody else does the same. */
export async function runUnlessLocked(name, task) {
  let started = false;
  try {
    await runLocked(name, () => {
      started = true;
      return task();
    }, 0);
    return true;
  } catch (error) {
    if (error.locked && !started) {
      return false;
    }
    throw error;
  }
}

/**
 * Run the tasks of a same key one after the other, for the changes which depend on what they read first.
 * A transaction doesn't see what the others wrote after its start, so it is always protected by a lock taken before it: see `change`.
 */
export function runAlone(key, task) {
  if (db.inTransaction()) {
    return Promise.resolve().then(task);
  }
  const name = key.toString();
  const run = (queues.get(name) || Promise.resolve()).then(() => runLocked(name, task));
  const queue = run.catch(() => {}).finally(() => {
    if (queues.get(name) === queue) {
      queues.delete(name);
    }
  });
  queues.set(name, queue);
  return run;
}

/**
 * Change the books of a condominium or an SCI: everything is written, or nothing, and one change at a time.
 * The task can run again after a conflict: it must not send anything, nor modify what it was given.
 */
export function change(condoid, task) {
  return runAlone('books' + condoid, () => db.transaction(task));
}
