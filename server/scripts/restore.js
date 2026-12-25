// Put a backup back in an empty database and an empty folder of files: nothing is ever replaced.
// Usage: npm run restore -- <backup folder>
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { BSON, MongoClient } from 'mongodb';

const [folder] = process.argv.slice(2);
if (!folder) {
  throw new Error('Usage: npm run restore -- <backup folder>');
}
const uploads = path.resolve(process.env.UPLOAD_DIRECTORY || 'uploads/');
const manifest = JSON.parse(await readFile(path.join(folder, 'manifest.json'), 'utf8'));
if (manifest.version !== 1) {
  throw new Error('Unknown version of backup.');
}

// Check everything before the first change
const data = new Map();
for (const { name, count, sha256 } of manifest.collections) {
  const content = await readFile(path.join(folder, 'data', name + '.jsonl.gz'));
  if (createHash('sha256').update(content).digest('hex') !== sha256) {
    throw new Error('The file of `' + name + '` is damaged.');
  }
  const docs = gunzipSync(content).toString('utf8').split('\n').filter(Boolean).map((line) => BSON.EJSON.parse(line, { relaxed: false }));
  if (docs.length !== count) {
    throw new Error('The file of `' + name + '` is not complete.');
  }
  data.set(name, docs);
}

const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost/syncoop');
try {
  const db = client.db();
  for (const { name } of await db.listCollections({ type: 'collection' }, { nameOnly: true }).toArray()) {
    if (name !== 'locks' && await db.collection(name).findOne()) {
      throw new Error('The database is not empty: `' + name + '` has data.');
    }
  }
  if ((await readdir(uploads).catch(() => [])).length > 0) {
    throw new Error('The folder of the files is not empty: ' + uploads);
  }
  if (manifest.uploads) {
    await mkdir(uploads, { recursive: true });
    await cp(path.join(folder, 'uploads'), uploads, { recursive: true });
  }
  for (const [name, docs] of data) {
    if (docs.length > 0) {
      await db.collection(name).insertMany(docs);
    }
  }
  console.log('Restored ' + data.size + ' collections from ' + manifest.created);
} finally {
  await client.close();
}
