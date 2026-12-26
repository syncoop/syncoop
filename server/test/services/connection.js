import { expect } from 'chai';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = async (uri, script) => {
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, MONGODB_URI: uri, MODULE: new URL('../../db/connection.js', import.meta.url).href }, timeout: 20000 });
  return JSON.parse(stdout.trim().split('\n').at(-1));
};

describe('Connection to the database', () => {
  it('Should work after a start which took longer than the limit of the driver', async () => {
    const uri = new URL(process.env.MONGODB_URI);
    uri.searchParams.set('serverSelectionTimeoutMS', '300');
    uri.pathname = '/syncoop_slow';
    // The indexes are asked while the modules are loaded, then the process is busy
    const result = await run(uri.href, `
      const { default: db } = await import(process.env.MODULE);
      const items = db.get('slowitems');
      const index = items.createIndex({ name: 1 }, { unique: true });
      await new Promise((resolve) => setImmediate(resolve));
      for (const end = Date.now() + 1500; Date.now() < end;);
      await index;
      await items.insert({ name: 'one' });
      const again = await items.insert({ name: 'one' }).then(() => 'added', ({ code }) => code);
      await items.remove({});
      await db.close();
      console.log(JSON.stringify([again]));
    `);
    expect(result).to.eql([11000]);
  });

  it('Should tell the monitoring quickly that there is no database', async () => {
    const [message, time] = await run('mongodb://127.0.0.1:9/syncoop', `
      const { default: db } = await import(process.env.MODULE);
      const start = Date.now();
      const message = await db.ping().then(() => 'ok', () => 'failed');
      console.log(JSON.stringify([message, Date.now() - start]));
      process.exit();
    `);
    expect(message).to.equal('failed');
    expect(time).to.be.below(4000);
  });
});
