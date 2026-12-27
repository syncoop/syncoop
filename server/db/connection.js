import { AsyncLocalStorage } from 'node:async_hooks';
import { MongoClient, ObjectId } from 'mongodb';
import { InvalidRequestError } from '../services/errors.js';
import { migrate } from '../services/migrations.js';

const connectionString = process.env.MONGODB_URI || 'mongodb://localhost/syncoop';
const client = new MongoClient(connectionString);
const database = client.db();
const transactions = new AsyncLocalStorage();
const PING_TIMEOUT = 3000;
let connection;
let prepared;

/**
 * Everything waits for the same connection. Without it, a first operation which fails closes the driver for good: a slow start would need a restart.
 * After a failure, the next operation tries again.
 */
function connect() {
  connection ??= client.connect().catch(() => client.connect()).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

/** An index can need the new format of the data: the migrations come first. */
function prepare() {
  prepared ??= connect().then(() => migrate(db, database), (error) => {
    prepared = undefined;
    throw error;
  });
  return prepared;
}

/** Use the current transaction. It only accepts one operation at a time, even when they are started together. */
async function run(operation) {
  const current = transactions.getStore();
  if (!current || current.state === 'done') {
    await connect();
    return operation({});
  }
  const result = current.queue.then(() => {
    if (current.state === 'failed') {
      throw new Error('The transaction was canceled.');
    }
    return operation({ session: current.session });
  });
  current.queue = result.catch(() => {});
  return result;
}

/** Everything done by the task is kept, or nothing. The task runs again after a conflict with another one. */
async function transaction(task) {
  if (inTransaction()) {
    return task();
  }
  await connect();
  const session = client.startSession();
  try {
    return await session.withTransaction(() => {
      const current = { session, state: 'running', queue: Promise.resolve() };
      return transactions.run(current, async () => {
        try {
          const result = await task();
          await current.queue;
          current.state = 'done';
          return result;
        } catch (error) {
          current.state = 'failed';
          await current.queue;
          throw error;
        }
      });
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
  } finally {
    await session.endSession();
  }
}

function inTransaction() {
  return transactions.getStore()?.state === 'running';
}

const indexes = [];
const failures = [];

/** The database is ready: in the format of this version, and with its indexes. Without them, a value which must be unique could be written twice. */
async function checkIndexes() {
  await prepare();
  await Promise.all(indexes);
  if (failures.length > 0) {
    throw new Error('Some indexes cannot be created: ' + [...new Set(failures)].join(', ') + '.');
  }
}

/** The transactions need a replica set, even with a single server. */
async function checkReplicaSet() {
  await connect();
  const { setName } = await database.command({ hello: 1 });
  if (!setName) {
    throw new Error('MongoDB must run as a replica set, see README.md.');
  }
}

/**
 * Convert an hexadecimal string to an ObjectId. A new ObjectId is generated when called without value.
 */
export function id(value) {
  if (value === undefined || value === null) {
    return new ObjectId();
  }
  if (typeof value !== 'string') {
    return value;
  }
  if (!/^[0-9a-f]{24}$/i.test(value)) {
    throw new InvalidRequestError('The identifier is not valid.');
  }
  return ObjectId.createFromHexString(value);
}

/**
 * Thin wrapper around the driver collections, which returns documents rather than cursors.
 */
class Collection {
  constructor(name) {
    this.collection = database.collection(name);
  }

  find(query = {}, options = undefined) {
    return run((session) => this.collection.find(query, { ...options, ...session }).toArray());
  }

  findOne(query, options = undefined) {
    return run((session) => this.collection.findOne(query, { ...options, ...session }));
  }

  count(query = {}) {
    return run((session) => this.collection.countDocuments(query, session));
  }

  aggregate(stages) {
    return run((session) => this.collection.aggregate(Array.isArray(stages) ? stages : [stages], session).toArray());
  }

  async insert(docs) {
    if (Array.isArray(docs)) {
      if (docs.length > 0) {
        await run((session) => this.collection.insertMany(docs, session));
      }
    } else {
      await run((session) => this.collection.insertOne(docs, session));
    }
    return docs;
  }

  async update(query, changes, options = undefined) {
    const result = await run((session) => this.collection.updateOne(query, changes, { ...options, ...session }));
    return { matched: result.matchedCount, modified: result.modifiedCount };
  }

  /** Insert a document with the given values, unless one already matches the query. */
  async insertIfMissing(query, values) {
    const result = await run((session) => this.collection.updateOne(query, { $setOnInsert: values }, { upsert: true, ...session }));
    return { inserted: result.upsertedCount };
  }

  async remove(query) {
    const result = await run((session) => this.collection.deleteMany(query, session));
    return { deleted: result.deletedCount };
  }

  async updateAll(query, changes) {
    const result = await run((session) => this.collection.updateMany(query, changes, session));
    return { matched: result.matchedCount, modified: result.modifiedCount };
  }

  /** Add to a number, and return the changed document. */
  increment(query, values) {
    return run((session) => this.collection.findOneAndUpdate(query, { $inc: values }, { returnDocument: 'after', ...session }));
  }

  createIndex(fields, options = undefined) {
    const created = prepare().then(() => this.collection.createIndex(fields, options)).catch((error) => {
      console.error('Cannot create index on collection `' + this.collection.collectionName + '`', error);
      failures.push(this.collection.collectionName);
    });
    indexes.push(created);
    return created;
  }
}

/** For the monitoring: fails when the database does not answer. */
async function ping() {
  let timer;
  const late = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('The database does not answer.')), PING_TIMEOUT);
  });
  try {
    await Promise.race([connect(), late]);
    await database.command({ ping: 1 }, { timeoutMS: PING_TIMEOUT });
  } finally {
    clearTimeout(timer);
  }
}

const db = {
  ping,
  get: (name) => new Collection(name),
  getNames: async () => connect().then(async () => (await database.listCollections({ type: 'collection' }, { nameOnly: true }).toArray()).map(({ name }) => name).filter((name) => !name.startsWith('system.'))),
  transaction,
  inTransaction,
  checkReplicaSet,
  checkIndexes,
  // A short job can end before the indexes are created
  close: async () => {
    await Promise.all(indexes);
    await client.close();
  }
};

export default db;
