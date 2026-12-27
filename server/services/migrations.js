import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const FOLDER = path.resolve(import.meta.dirname, '../migrations');
const NAME = /^\d{4}-[a-z0-9-]+\.js$/;
const LOCK = 'migrations';
const LEASE = 120000; // A server which stopped loses the lock after it
const RETRY = 1000;

const wait = (delay) => new Promise((resolve) => setTimeout(resolve, delay));

/** Names of the migrations, in their order. */
export async function getMigrations(folder = FOLDER) {
  const names = (await readdir(folder)).filter((name) => name.endsWith('.js')).sort();
  const wrong = names.filter((name, index) => !NAME.test(name) || name.slice(0, 4) === names[index - 1]?.slice(0, 4));
  if (wrong.length > 0) {
    throw new Error('Wrong name or number of migration: ' + wrong.join(', ') + '.');
  }
  return names.map((name) => name.slice(0, -3));
}

/** Several servers can start together: only one changes the database, the others wait for it. */
async function lock(db, logger) {
  const locks = db.get('locks');
  const owner = randomUUID();
  const getExpiry = () => new Date(Date.now() + LEASE);
  for (let told = false; ; told = true) {
    try {
      await locks.update({ _id: LOCK, expires: { $lt: new Date() } }, { $set: { owner, expires: getExpiry() } }, { upsert: true });
      break;
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }
      if (!told) {
        logger.info('Another server changes the database: waiting for it');
      }
      await wait(RETRY);
    }
  }
  const timer = setInterval(() => locks.update({ _id: LOCK, owner }, { $set: { expires: getExpiry() } }).catch((error) => logger.error(error)), LEASE / 4);
  return async () => {
    clearInterval(timer);
    await locks.remove({ _id: LOCK, owner });
  };
}

/** What is still to do. A database changed by a newer version could be damaged by this one. */
async function getPending(db, names) {
  const done = new Set((await db.get('migrations').find()).map(({ _id }) => _id));
  const unknown = [...done].filter((name) => !names.includes(name));
  if (unknown.length > 0) {
    throw new Error('The database was used by a newer version (' + unknown.join(', ') + '): update the server, or restore an older backup.');
  }
  return names.filter((name) => !done.has(name));
}

/**
 * Bring the database to the format of this version, before the indexes are created. A backup is made first when there is a folder for them. The
 * server does not start after a failure: what is done is kept, and the next start goes on from there. Returns the names of what was applied.
 */
export async function migrate(db, native, { folder = FOLDER, backups = process.env.BACKUP_DIRECTORY, uri = process.env.MONGODB_URI } = {}) {
  const names = await getMigrations(folder);
  if ((await getPending(db, names)).length === 0) {
    return [];
  }
  // Everything which uses the database loads this file: only take the time to load these ones when they are needed
  const [{ default: logger }, { createBackup }] = await Promise.all([import('../logger.js'), import('./backup.js')]);
  const unlock = await lock(db, logger);
  try {
    const pending = await getPending(db, names);
    const isEmpty = (await db.getNames()).every((name) => ['locks', 'migrations'].includes(name));
    if (isEmpty) {
      // It starts in the last format
      await db.get('migrations').insert(pending.map((name) => ({ _id: name, date: new Date(), empty: true })));
      return [];
    }
    if (pending.length > 0) {
      const changes = new Map();
      for (const name of pending) {
        const { default: migration } = await import(pathToFileURL(path.join(folder, name + '.js')).href);
        if (typeof migration?.up !== 'function') {
          throw new Error('The migration ' + name + ' has no function `up`.');
        }
        changes.set(name, migration);
      }
      if (backups) {
        logger.info('Backup before the change of the database: ' + await createBackup(backups, uri && { uri }));
      } else {
        logger.warn('The database is changed without a backup: BACKUP_DIRECTORY is not set');
      }
      for (const [name, { up, large }] of changes) {
        const start = Date.now();
        const apply = async () => {
          await up({ db, logger, ...(large && { native }) });
          await db.get('migrations').insert({ _id: name, date: new Date() });
        };
        await (large ? apply() : db.transaction(apply)).catch((error) => {
          throw new Error('The migration ' + name + ' failed: ' + error.message, { cause: error });
        });
        logger.info('Database changed by ' + name + ' in ' + (Date.now() - start) + ' ms');
      }
    }
    return pending;
  } finally {
    await unlock();
  }
}
