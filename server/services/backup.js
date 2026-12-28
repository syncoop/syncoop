import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, mkdir, readdir, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { BSON, MongoClient } from 'mongodb';

const compress = promisify(gzip);
const NAME = /^syncoop-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/;

export async function checksum(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** Folder of a new backup, while it is written. Two of them can start in the same second: the next one takes the name of the following second. */
async function reserveFolder(folder) {
  await mkdir(folder, { recursive: true });
  for (let time = Date.now(); ; time += 1000) {
    const target = path.resolve(folder, 'syncoop-' + new Date(time).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-'));
    const partial = target + '.partial';
    const isReserved = await mkdir(partial).then(() => true, (error) => {
      if (error.code !== 'EEXIST') {
        throw error;
      }
      return false;
    });
    if (isReserved && !await stat(target).catch(() => undefined)) {
      return { target, partial };
    }
    if (isReserved) {
      await rmdir(partial);
    }
  }
}

/** Save the database and the uploaded files in a new folder, while the server is running. Returns its path. */
export async function createBackup(folder, { uri = process.env.MONGODB_URI || 'mongodb://localhost/syncoop', uploads = process.env.UPLOAD_DIRECTORY || 'uploads/' } = {}) {
  const files = path.resolve(uploads);
  const { target, partial } = await reserveFolder(folder);
  await mkdir(path.join(partial, 'data'), { recursive: true });

  const client = new MongoClient(uri);
  try {
    const db = client.db();
    // All the collections as they are at the same moment, even if somebody changes them now
    const session = client.startSession({ snapshot: true });
    const collections = [];
    for (const collection of (await db.listCollections({ type: 'collection' }, { nameOnly: true }).toArray()).map((item) => item.name).sort()) {
      if (['locks', 'supportGrants'].includes(collection) || collection.startsWith('system.')) {
        continue;
      }
      const lines = [];
      for await (const doc of db.collection(collection).find({}, { session })) {
        lines.push(BSON.EJSON.stringify(doc, { relaxed: false }));
      }
      const content = await compress(lines.join('\n'));
      await writeFile(path.join(partial, 'data', collection + '.jsonl.gz'), content);
      collections.push({ name: collection, count: lines.length, sha256: createHash('sha256').update(content).digest('hex') });
    }
    await session.endSession();
    // After the database: each document it knows is then in the files
    const hasUploads = await stat(files).then((info) => info.isDirectory(), () => false);
    const hashes = {};
    if (hasUploads) {
      const root = path.join(partial, 'uploads');
      await cp(files, root, { recursive: true });
      for (const dir of await readdir(root, { withFileTypes: true })) {
        if (!dir.isDirectory() || !/^[a-f0-9]{24}$/.test(dir.name)) continue;
        const folder = path.join(root, dir.name);
        for (const file of await readdir(folder, { withFileTypes: true })) {
          if (file.isFile()) hashes[dir.name + '/' + file.name] = await checksum(path.join(folder, file.name));
        }
      }
    }
    await writeFile(path.join(partial, 'manifest.json'), JSON.stringify({ version: 1, created: new Date(), uploads: hasUploads, hashes, collections }, null, 2));
    await rename(partial, target);
    return target;
  } finally {
    await client.close();
  }
}

/** Finished backups of a folder, the latest first: [{ name, date }] */
export async function getBackups(folder) {
  const names = await readdir(folder).catch(() => []);
  return names.map((name) => [name, NAME.exec(name)]).filter(([, match]) => match)
    .map(([name, [, year, month, day, ...time]]) => ({ name, date: new Date(year + '-' + month + '-' + day + 'T' + time.join(':') + 'Z') }))
    .sort((a, b) => b.date - a.date);
}

/** The latest backup of each of the last days, weeks and months which have one. */
export function getKept(backups, { days, weeks, months }) {
  const day = 24 * 3600 * 1000;
  const periods = [
    [days, ({ date }) => Math.floor(date / day)],
    [weeks, ({ date }) => Math.floor((date / day + 3) / 7)], // From Monday
    [months, ({ date }) => date.toISOString().slice(0, 7)]
  ];
  return new Set(periods.flatMap(([count, getPeriod]) => {
    const latest = new Map();
    backups.forEach((backup) => {
      if (!latest.has(getPeriod(backup))) {
        latest.set(getPeriod(backup), backup.name);
      }
    });
    return [...latest.values()].slice(0, count);
  }));
}

/** Only touches what `createBackup` wrote in this folder. The latest backup is always kept. */
export async function removeOldBackups(folder, rules) {
  const backups = await getBackups(folder);
  const kept = getKept(backups, rules);
  const removed = backups.slice(1).filter(({ name }) => !kept.has(name)).map(({ name }) => name);
  for (const name of removed) {
    await rm(path.join(folder, name), { recursive: true });
  }
  return removed;
}
