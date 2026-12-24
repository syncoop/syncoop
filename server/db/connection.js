import { MongoClient, ObjectId } from 'mongodb';

const connectionString = process.env.MONGODB_URI || 'mongodb://localhost/syncoop';
const client = new MongoClient(connectionString);
const database = client.db();

/**
 * Convert an hexadecimal string to an ObjectId. A new ObjectId is generated when called without value.
 */
export function id(value) {
  if (value === undefined || value === null) {
    return new ObjectId();
  }
  return (typeof value === 'string') ? ObjectId.createFromHexString(value) : value;
}

/**
 * Thin wrapper around the driver collections, which returns documents rather than cursors.
 */
class Collection {
  constructor(name) {
    this.collection = database.collection(name);
  }

  find(query = {}, options = undefined) {
    return this.collection.find(query, options).toArray();
  }

  findOne(query, options = undefined) {
    return this.collection.findOne(query, options);
  }

  count(query = {}) {
    return this.collection.countDocuments(query);
  }

  aggregate(stages) {
    return this.collection.aggregate(Array.isArray(stages) ? stages : [stages]).toArray();
  }

  async insert(docs) {
    if (Array.isArray(docs)) {
      if (docs.length > 0) {
        await this.collection.insertMany(docs);
      }
    } else {
      await this.collection.insertOne(docs);
    }
    return docs;
  }

  async update(query, changes, options = undefined) {
    const result = await this.collection.updateOne(query, changes, options);
    return { matched: result.matchedCount, modified: result.modifiedCount };
  }

  /** Insert a document with the given values, unless one already matches the query. */
  async insertIfMissing(query, values) {
    const result = await this.collection.updateOne(query, { $setOnInsert: values }, { upsert: true });
    return { inserted: result.upsertedCount };
  }

  async remove(query) {
    const result = await this.collection.deleteMany(query);
    return { deleted: result.deletedCount };
  }

  createIndex(fields, options = undefined) {
    return this.collection.createIndex(fields, options).catch((error) => {
      console.error('Cannot create index on collection `' + this.collection.collectionName + '`', error);
    });
  }
}

export default {
  get: (name) => new Collection(name),
  close: () => client.close()
};
