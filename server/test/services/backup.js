import { expect } from 'chai';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createBackup, getBackups, getKept, removeOldBackups } from '../../services/backup.js';

const RULES = { days: 7, weeks: 5, months: 12 };
const DAY = 24 * 3600 * 1000;
const toName = (date) => 'syncoop-' + date.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');

describe('Backups kept', () => {
  let folder;
  beforeEach(async () => { folder = await mkdtemp(path.join(tmpdir(), 'syncoop-kept-')); });
  afterEach(() => rm(folder, { recursive: true }));

  it('keeps the last days, weeks and months of two years of daily backups', () => {
    const last = Date.UTC(2026, 11, 24, 3);
    const backups = Array.from({ length: 730 }, (_, index) => new Date(last - index * DAY)).map((date) => ({ name: toName(date), date }));
    const names = getKept(backups, RULES);
    const kept = backups.filter(({ name }) => names.has(name)).map(({ date }) => date.toISOString().slice(0, 10));
    expect(kept.slice(0, 7)).to.deep.equal(['2026-12-24', '2026-12-23', '2026-12-22', '2026-12-21', '2026-12-20', '2026-12-19', '2026-12-18']);
    // The last day of each older week (a Sunday), then of each older month
    expect(kept).to.include.members(['2026-12-13', '2026-12-06', '2026-11-29', '2026-11-30', '2026-10-31', '2026-01-31']);
    expect(kept).to.not.include('2025-12-31');
    expect(kept.length).to.be.below(7 + 5 + 12);
  });

  it('keeps the only backup, however old', async () => {
    await mkdir(path.join(folder, 'syncoop-20200101-030000'));
    expect(await removeOldBackups(folder, RULES)).to.deep.equal([]);
  });

  it('only removes the finished backups', async () => {
    const names = ['syncoop-20260101-030000', 'syncoop-20260102-030000', 'syncoop-20260103-030000', 'photos', 'syncoop-20260101-030000.partial', 'syncoop-copy'];
    await Promise.all(names.map((name) => mkdir(path.join(folder, name))));
    expect((await getBackups(folder)).map(({ name }) => name)).to.deep.equal(names.slice(0, 3).reverse());
    expect(await removeOldBackups(folder, { days: 1, weeks: 0, months: 0 })).to.have.members(names.slice(0, 2));
    expect((await readdir(folder)).sort()).to.deep.equal(names.slice(2).sort());
  });

  it('Should keep the backups which start in the same second', async () => {
    const options = { uri: process.env.MONGODB_URI, uploads: path.join(folder, 'none') };
    const created = [...await Promise.all([createBackup(folder, options), createBackup(folder, options)]), await createBackup(folder, options)];
    expect(new Set(created).size).to.equal(3);
    expect(await getBackups(folder)).to.have.length(3);
  }).timeout(20000);
});
