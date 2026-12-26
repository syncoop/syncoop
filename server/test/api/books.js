import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium } from '../helpers.js';
import { context } from '../setup.js';

const run = promisify(execFile);

describe('Books', () => {
  let c;
  let books;
  before(async () => {
    c = await createCondominium();
    books = getBooks(c);
  });

  it('Should refuse the entries which are not balanced, empty, or outside the year', async () => {
    const [a, b] = [await books.getNumber('601'), await books.getNumber('401')];
    const splits = (debit, credit) => ({ body: { splits: [{ accountnumber: a, debit }, { accountnumber: b, credit }] } });
    expectCode(await books.write('601', '401', 0, splits(10, 9.99)), 'entry_unbalanced');
    expectCode(await books.write('601', '401', 0), 'entry_amounts');
    expectCode(await books.write('601', '401', 0, { body: { splits: [{ accountnumber: a, debit: 10 }, { accountnumber: b, debit: -10 }] } }), 'entry_amounts');
    expectCode(await books.write('601', '401', 10, { body: { date: '2001-01-01' } }), 'entry_date');
    expect((await books.write('601', '401', 0, splits(0.3, 0.3))).status).to.equal(200);
  });

  it('Should never change a confirmed entry, and number them without gap', async () => {
    const { data: entry } = await books.write('601', '401', 10);
    const url = '/accounting/entry/' + entry._id;
    expectCode(await books.call('PUT', url, { ...entry, label: 'Changed' }), 'entry_final');
    expect((await books.call('PUT', url + '/state', { state: 'canceled' })).data.matched).to.equal(0);
    const { data: draft } = await books.write('601', '401', 20, { body: { state: 'draft' } });
    expect(draft.num).to.equal(undefined);
    expect((await books.call('DELETE', '/accounting/entry/' + draft._id)).data).to.include({ deleted: 1, reversed: 0 });
    expect((await books.call('DELETE', url)).data).to.include({ deleted: 0, reversed: 1 });
    expectCode(await books.call('DELETE', url), 'entry_reversed');

    // At the same time, from several users
    await Promise.all(Array.from({ length: 12 }, (_, index) => books.write('601', '401', index + 1)));
    const numbers = (await books.getEntries()).map(({ num }) => num).sort((x, y) => x - y);
    expect(numbers).to.deep.equal(numbers.map((_, index) => index + 1));
    const tracks = await context.db.collection('tracks').find({ objectid: new ObjectId(entry._id) }).toArray();
    expect(tracks.map(({ action }) => action)).to.include('reversed');
  });

  it('Should write everything or nothing', async () => {
    const { default: db, id } = await import('../../db/connection.js');
    const { runAlone } = await import('../../services/lock.js');
    const before = (await books.getEntries()).length;
    const { default: container } = await import('../../container.js');
    const exercise = await books.getExercise();
    const [a, b] = [await books.getNumber('601'), await books.getNumber('401')];
    const write = () => container.get('accounting').createEntry(c.condo._id, exercise._id, { label: 'X', date: new Date(), splits: [{ accountnumber: a, debit: 1 }, { accountnumber: b, credit: 1 }] });
    const failure = await db.transaction(async () => {
      await Promise.all([write(), write()]);
      expect(await db.get('accountingentries').count({ condo: id(c.condo._id) })).to.equal(before + 2);
      throw new Error('stopped');
    }).catch((error) => error);
    expect(failure.message).to.equal('stopped');
    expect(await books.getEntries()).to.have.length(before);
    expect((await write()).num).to.equal(before + 1);

    // One at a time
    let running = 0;
    await Promise.all(Array.from({ length: 5 }, () => runAlone('test', async () => {
      expect(++running).to.equal(1);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
    })));
    expect(await db.get('locks').count({ _id: 'test' })).to.equal(0);
  });

  it('Should wait for the lock of another process, and take the one of a stopped process', async () => {
    const { runAlone } = await import('../../services/lock.js');
    const locks = context.db.collection('locks');
    await locks.insertOne({ _id: 'other', owner: 'process', expires: new Date(Date.now() + 400) });
    const start = Date.now();
    await runAlone('other', () => {});
    expect(Date.now() - start).to.be.within(350, 3000);
  });

  it('Should keep the accounts and the years which are used', async () => {
    const exercise = await books.getExercise();
    expectCode(await books.call('DELETE', '/accounting/exercise/' + exercise._id), 'exercise_used');
    expectCode(await books.call('PUT', '/accounting/exercise/' + exercise._id + '/state', { state: 'canceled' }), 'exercise_used');
    expectCode(await books.call('PUT', '/accounting/exercise/' + exercise._id + '/state', { state: 'closed' }), 'close_early');
    expectCode(await books.call('POST', '/accounting/exercise', { label: 'Same', fromdate: exercise.fromdate, todate: exercise.todate }), 'exercise_overlap');
    const { default: container } = await import('../../container.js');
    const error = await container.get('accounting').removeAccountingNumber(await books.getNumber('601')).catch((failure) => failure);
    expect(error.code).to.equal('number_used');
  });

  it('Should archive a condominium with entries, and restore it', async () => {
    const list = async (query = '') => (await api('GET', '/hoa/' + c.hoa._id + '/condominiums' + query, { token: c.admin.token })).data.map(({ _id }) => _id);
    expect((await books.call('DELETE', '')).data).to.deep.equal({ archived: 1 });
    expect(await list()).to.deep.equal([]);
    expect(await list('?archived=true')).to.deep.equal([c.condo._id]);
    expect((await books.getEntries()).length).to.be.above(10);
    expect((await books.write('601', '401', 10)).status).to.equal(401);
    expectCode(await api('DELETE', '/hoa/' + c.hoa._id, { token: c.admin.token }), 'hoa_not_empty');
    expect((await api('PUT', '/hoa/' + c.hoa._id + '/condominium/' + c.condo._id + '/restore', { token: c.admin.token })).status).to.equal(200);
    expect((await books.write('601', '401', 10)).status).to.equal(200);

    const empty = await createCondominium();
    expect((await api('DELETE', empty.base, { token: empty.admin.token })).data).to.deep.equal({ deleted: 1 });
  });

  it('Should restore a backup exactly, and refuse a damaged one', async function () {
    // Four programs are started, while the other tests use the computer
    this.timeout(120000);
    const folder = await mkdtemp(path.join(tmpdir(), 'syncoop-backup-'));
    try {
      const uri = new URL(process.env.MONGODB_URI);
      const script = (name, argument, env = {}) => run(process.execPath, ['scripts/' + name + '.js', argument], { env: { ...process.env, ...env } });
      await writeFile(path.join(process.env.UPLOAD_DIRECTORY, 'file.pdf'), 'content');
      const { stdout } = await script('backup', folder);
      const backup = stdout.trim().replace('Backup written in ', '');
      expect((await script('restore', backup).catch((error) => error)).stderr).to.include('not empty');

      uri.pathname = '/syncoop_restored';
      const target = { MONGODB_URI: uri.toString(), UPLOAD_DIRECTORY: path.join(folder, 'uploads') };
      await script('restore', backup, target);
      const restored = context.db.client.db('syncoop_restored');
      for (const name of ['accountingentries', 'accountingexercices', 'condominiums', 'users', 'estates']) {
        const read = (db) => db.collection(name).find().sort({ _id: 1 }).toArray();
        expect(await read(restored), name).to.deep.equal(await read(context.db));
      }
      expect(await readFile(path.join(folder, 'uploads', 'file.pdf'), 'utf8')).to.equal('content');

      await writeFile(path.join(backup, 'data', 'users.jsonl.gz'), 'x');
      await restored.dropDatabase();
      expect((await script('restore', backup, { ...target, UPLOAD_DIRECTORY: path.join(folder, 'other') }).catch((error) => error)).stderr).to.include('damaged');
      expect(await restored.collection('accountingentries').countDocuments()).to.equal(0);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});
