import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

let mongod;
let client;
let server;
let uploads;
let website;

export const context = {
  baseUrl: undefined,
  db: undefined
};

// Always run on a disposable database. TEST_API_BASE and TEST_MONGODB_URI allow to target an already running server instead.
export const mochaHooks = {
  async beforeAll() {
    this.timeout(300000); // The first run downloads the MongoDB binary
    let uri = process.env.TEST_MONGODB_URI;
    if (!process.env.TEST_API_BASE) {
      mongod = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' }, instanceOpts: [{ launchTimeout: 60000 }] });
      uri = mongod.getUri('syncoop_test');
      process.env.NODE_ENV = 'test';
      process.env.MONGODB_URI = uri;
      process.env.TOKEN_SECRET = 'test-secret';
      process.env.LIMIT_ATTEMPTS = 'false'; // All the tests have the same address
      process.env.MCP = 'true';
      process.env.RENT_INDEXES = 'false'; // Never the real service
      process.env.MODULES_PATH = path.join(import.meta.dirname, 'private');
      delete process.env.SMTP_HOST; // Never send a real email
      // There is no website: the documents have to fail at once, and never open the one of a developer
      website = createServer((socket) => socket.destroy());
      await new Promise((resolve) => website.listen(0, '127.0.0.1', resolve));
      process.env.PDF_ROOT = 'http://127.0.0.1:' + website.address().port;
      uploads = await mkdtemp(path.join(tmpdir(), 'syncoop-test-'));
      process.env.UPLOAD_DIRECTORY = uploads;
    }
    client = new MongoClient(uri);
    context.db = client.db();

    if (process.env.TEST_API_BASE) {
      context.baseUrl = process.env.TEST_API_BASE;
    } else {
      const { default: app } = await import('../app.js');
      // As the server does when it starts
      const { default: db } = await import('../db/connection.js');
      await db.checkIndexes();
      server = await new Promise((resolve) => {
        const instance = app.listen(0, () => resolve(instance));
      });
      context.baseUrl = 'http://localhost:' + server.address().port;
    }
  },

  async afterAll() {
    await client.close();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      const { default: db } = await import('../db/connection.js');
      await db.close();
      await new Promise((resolve) => website.close(resolve));
      await mongod.stop();
      await rm(uploads, { recursive: true, force: true });
    }
  }
};
