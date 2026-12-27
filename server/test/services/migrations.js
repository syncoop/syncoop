import { expect } from 'chai';
import { execFile, execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { MongoClient } from 'mongodb';
import { checkMigrations, getRelease } from '../../scripts/releases.js';
import { getMigrations } from '../../services/migrations.js';

const RENAME = "export default { async up({ db }) { await db.get('people').updateAll({}, { $rename: { phone: 'mobile' } }); } };";
const FAILS = "export default { async up({ db }) { await db.get('people').updateAll({}, { $set: { lost: true } }); throw new Error('Wrong data'); } };";
const LARGE = "export default { large: true, async up({ native }) { await native.collection('people').rename('persons'); } };";

describe('Migrations of the database', () => {
  let folder, migrations, backups, client, db, uri;

  before(async () => {
    const url = new URL(process.env.MONGODB_URI);
    url.pathname = '/syncoop_migrations';
    uri = url.href;
    client = await MongoClient.connect(uri);
    db = client.db();
  });
  after(() => client.close());
  beforeEach(async () => {
    await db.dropDatabase();
    folder = await mkdtemp(path.join(tmpdir(), 'syncoop-migrations-'));
    [migrations, backups] = ['migrations', 'backups'].map((name) => path.join(folder, name));
    await mkdir(migrations);
  });
  afterEach(() => rm(folder, { recursive: true }));

  const add = (name, content) => writeFile(path.join(migrations, name + '.js'), content);
  // As a server which starts
  const start = async () => {
    const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', `
      const { default: db } = await import(process.env.CONNECTION);
      const { migrate } = await import(process.env.MIGRATIONS);
      const native = { collection: (name) => ({ rename: async (to) => { await db.get(to).insert(await db.get(name).find()); await db.get(name).remove({}); } }) };
      const result = await migrate(db, native, { folder: process.env.FOLDER, backups: process.env.BACKUPS }).catch(({ message }) => message);
      await db.close();
      console.log(JSON.stringify(result));
    `], { env: { ...process.env, MONGODB_URI: uri, FOLDER: migrations, BACKUPS: backups, UPLOAD_DIRECTORY: folder + '/none', CONNECTION: new URL('../../db/connection.js', import.meta.url).href, MIGRATIONS: new URL('../../services/migrations.js', import.meta.url).href }, timeout: 25000 });
    return JSON.parse(stdout.trim().split('\n').at(-1));
  };
  const getDone = async () => (await db.collection('migrations').find().sort({ _id: 1 }).toArray()).map(({ _id }) => _id);

  it('Should change an existing database once, after a backup', async () => {
    await db.collection('people').insertOne({ phone: '1' });
    expect(await start()).to.eql([]);
    await add('0001-rename', RENAME);
    await add('0002-large', LARGE);
    // Two servers at the same time
    const results = await Promise.all([start(), start()]);
    expect(results.flat().sort()).to.eql(['0001-rename', '0002-large']);
    expect(await db.collection('persons').findOne({}, { projection: { _id: 0 } })).to.eql({ mobile: '1' });
    expect(await getDone()).to.eql(['0001-rename', '0002-large']);
    expect(await readdir(backups)).to.have.length(1);
    expect(await start()).to.eql([]);
    expect(await db.collection('locks').countDocuments()).to.equal(0);
  }).timeout(60000);

  it('Should change nothing in an empty database, which has the last format', async () => {
    await add('0001-rename', FAILS);
    expect(await start()).to.eql([]);
    expect(await getDone()).to.eql(['0001-rename']);
  }).timeout(30000);

  it('Should stop at a failure without a half change, then go on', async () => {
    await db.collection('people').insertOne({ phone: '1' });
    await add('0001-rename', RENAME);
    await add('0002-fails', FAILS);
    expect(await start()).to.equal('The migration 0002-fails failed: Wrong data');
    expect(await db.collection('people').findOne({}, { projection: { _id: 0 } })).to.eql({ mobile: '1' });
    expect(await getDone()).to.eql(['0001-rename']);
    await add('0002-fails', RENAME);
    expect(await start()).to.eql(['0002-fails']);
  }).timeout(60000);

  it('Should refuse a database of a newer version, and wrong names', async () => {
    await db.collection('migrations').insertOne({ _id: '0009-future' });
    expect(await start()).to.include('newer version (0009-future)');
    await add('0001-a', RENAME);
    await add('0001-b', RENAME);
    expect(await start()).to.include('0001-b.js');
  }).timeout(30000);

  it('Should follow the releases of git', async () => {
    const git = (...values) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...values], { cwd: folder, stdio: 'pipe' });
    const target = path.join(folder, 'server/migrations');
    const write = (name, content) => writeFile(path.join(target, name + '.js'), content);
    await mkdir(target, { recursive: true });
    git('init', '-q');
    await write('0002-first', RENAME);
    git('add', '.');
    git('commit', '-qm', 'one');
    git('tag', 'v1.0.0-rc.1');
    expect(getRelease(folder)).to.equal(undefined);
    expect(checkMigrations([], folder)).to.eql([]);
    expect(checkMigrations(['0002-first'], folder)[0]).to.include('no release yet');
    git('tag', 'v1.9.0');
    git('tag', 'v1.10.0');
    expect(getRelease(folder)).to.equal('v1.10.0');
    expect(checkMigrations(['0002-first', '0003-next'], folder)).to.eql([]);
    expect(checkMigrations(['0001-late', '0002-first'], folder)).to.eql(['0001-late: its number has to be after 0002-first']);
    await write('0002-first', FAILS);
    expect(checkMigrations(['0002-first'], folder)[0]).to.include('it cannot change');
    await rm(path.join(target, '0002-first.js'));
    expect(checkMigrations([], folder)[0]).to.include('it cannot change');
  }).timeout(30000);

  it('Should have right migrations in this version', async () => {
    expect(checkMigrations(await getMigrations())).to.eql([]);
  });
});
