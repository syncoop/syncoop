// Run a local MongoDB for development, without installing it. The data is kept between two runs.
// Usage: node scripts/dev-db.js <port> <data folder>
import { mkdir } from 'node:fs/promises';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const [port, dbPath] = process.argv.slice(2);
await mkdir(dbPath, { recursive: true });
const mongod = await MongoMemoryReplSet.create({
  replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' },
  instanceOpts: [{ port: Number(port), dbPath }]
});
console.log('Database ready on ' + mongod.getUri('syncoop'));

const stop = async () => {
  await mongod.stop({ doCleanup: false });
  process.exit();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
