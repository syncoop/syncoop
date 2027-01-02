import path from 'node:path';
import { constants } from 'node:fs';
import { readFile, lstat, copyFile, mkdir, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { BSON } from 'mongodb';
import db, { id } from '../db/connection.js';
import config from '../config.js';
import { checksum, getBackups, createBackup } from './backup.js';
import { runAlone } from './lock.js';
import { RuleError } from './errors.js';

const unzip = promisify(gunzip);
const owned = new Set(('accountingaccounts accountingentries accountingexercices accountingnumbers assemblies governance resolutiontemplates budgets documents estates estatesets expensecategories expenseReviews expenses fundraisings messages sharekeys tasks votedbudgets bankaccounts bankrules bankstatements banktransactions contracts estateprices estatesales events fundings latefees letters lettertemplates logentries matters meterreadings meters polls reminders sciassets sciassociates scibuildings sciclosings scigains sciinspections scileaseletters scileases sciloans scioperations sciproperties scirentcalls sciseasons scisharemoves scitaxyears scivatreturns sepabatches sepacreditors sepamandates suppliers worksfundrecords worksplans postersettings obligations officerecords').split(' '));
owned.add('agencyrecords');
owned.add('agencyjournal');
owned.add('agencybills');
const check = (ok) => {
  if (!ok) throw new RuleError('backup_conflict', 'Snapshot unavailable, incomplete or in conflict with current data.');
};
const stat = file => lstat(file).catch(error => {
  if (error.code !== 'ENOENT') throw error;
});

export async function backups() {
  const { directory, keep } = config.backup;
  return { enabled: !!directory, keep, items: directory ? await getBackups(directory) : [] };
}

export function backupNow() {
  check(config.backup.directory);
  return runAlone('job:backup', async () => ({ name: path.basename(await createBackup(config.backup.directory, { uploads: config.upload.directory })) }));
}

async function snapshot(name) {
  check((await backups()).items.some(item => item.name === name));
  const folder = path.join(config.backup.directory, name);
  check((await lstat(folder)).isDirectory());
  const manifest = JSON.parse(await readFile(path.join(folder, 'manifest.json'), 'utf8'));
  check(manifest.version === 1 && Array.isArray(manifest.collections));
  async function rows(collection) {
    const item = manifest.collections.find(row => row.name === collection);
    check(item);
    const bytes = await readFile(path.join(folder, 'data', collection + '.jsonl.gz'));
    check(createHash('sha256').update(bytes).digest('hex') === item.sha256);
    const lines = (await unzip(bytes)).toString().split('\n').filter(Boolean);
    check(lines.length === item.count);
    return lines.map(line => BSON.EJSON.parse(line, { relaxed: true }));
  }
  return { folder, manifest, rows };
}

export async function directory(name) {
  const { rows } = await snapshot(name);
  return (await rows('hoas')).map(({ _id, name }) => ({ _id, name }));
}

// Never merge two sets of books. Recover missing entities as archives and only
// repair missing files for still present documents of an existing entity.
export function recover(name, hoaid, confirmation, apply = false) {
  return runAlone('job:backup', async () => {
    const { rows, manifest, folder } = await snapshot(name);
    const hoa = (await rows('hoas')).find(item => String(item._id) === hoaid);
    check(hoa && hoa._id.equals(id(hoaid)));
    const current = await db.get('hoas').findOne({ _id: hoa._id });
    check(current ? hoa.owner.equals(current.owner) : await db.get('users').findOne({ _id: hoa.owner, state: 'active' }));
    const entities = (await rows('condominiums')).filter(item => String(item.hoa) === hoaid);
    const present = await db.get('condominiums').find({ _id: { $in: entities.map(item => item._id) } });
    check(present.every(item => String(item.hoa) === hoaid));
    const missing = entities.filter(item => !present.some(row => row._id.equals(item._id)));
    const ids = new Set(missing.map(item => String(item._id)));
    const inserts = new Map();
    const files = [];
    const keys = new Set();
    for (const key of Object.keys(manifest.hashes || {})) {
      if (ids.has(key.split('/')[0]) && /^[a-f0-9]{24}\/[a-f0-9]{24}\.[a-z0-9]+$/.test(key)) keys.add(key);
    }
    if (!current) inserts.set('hoas', [{ ...hoa, users: [], accountants: [] }]);
    if (missing.length) inserts.set('condominiums', missing.map(item => ({ ...item, archived: new Date() })));
    for (const { name: collection } of manifest.collections) {
      if (!owned.has(collection) || (!missing.length && collection !== 'documents')) continue;
      const data = await rows(collection);
      const restore = data.filter(row => ids.has(String(row.condo)) && (!collection.startsWith('agency') || String(row.hoa) === hoaid));
      if (collection === 'agencyrecords') {
        for (const row of restore) {
          delete row.reader;
          delete row.secret;
          delete row.bookingToken;
          delete row.applyToken;
          delete row.intake;
          delete row.applicant;
          delete row.application;
          delete row.bookedBy;
          if (row.kind === 'viewing' && row.stage === 'available') row.stage = 'cancelled';
          delete row.expires;
        }
      }
      if (restore.length) inserts.set(collection, restore);
      if (collection !== 'documents') continue;
      const existing = new Map((await db.get('documents').find({ condo: { $in: present.map(item => item._id) } })).map(doc => [String(doc._id), doc]));
      for (const doc of data) {
        const owner = String(doc.condo);
        const live = existing.get(String(doc._id));
        if (!ids.has(owner) && (!live || String(live.condo) !== owner || live.filetype !== doc.filetype || String(live.signed) !== String(doc.signed))) continue;
        keys.add(owner + '/' + doc._id + '.' + doc.filetype);
      }
    }
    for (const key of keys) {
      check(/^[a-f0-9]{24}\/[a-f0-9]{24}\.[a-z0-9]+$/.test(key));
      const source = path.join(folder, 'uploads', key);
      const target = path.join(config.upload.directory, key);
      const parent = await stat(path.dirname(target));
      check(!parent || parent.isDirectory());
      const found = await stat(target);
      if (found) {
        check(found.isFile() && (!ids.has(key.split('/')[0]) || await checksum(target) === manifest.hashes?.[key]));
        continue;
      }
      check((await stat(path.dirname(source)))?.isDirectory() && (await stat(source))?.isFile());
      check(manifest.hashes?.[key] && await checksum(source) === manifest.hashes[key]);
      files.push({ source, target, key });
    }
    const summary = { organisation: !current, entities: missing.map(item => item.name), files: files.length,
      records: [...inserts.values()].reduce((sum, items) => sum + items.length, 0) };
    const digest = createHash('sha256').update(JSON.stringify([name, hoaid, manifest, summary, files.map(file => file.key)])).digest('hex');
    if (!apply) return { ...summary, digest };
    check(confirmation === digest && (summary.records || files.length));
    const copied = [];
    try {
      for (const { source, target, key } of files) {
        await mkdir(path.dirname(target), { recursive: true });
        await copyFile(source, target, constants.COPYFILE_EXCL);
        copied.push(target);
        check(await checksum(target) === manifest.hashes[key]);
      }
      await db.transaction(async () => {
        const live = await db.get('hoas').findOne({ _id: hoa._id });
        check(current ? live && live.owner.equals(hoa.owner) : !live);
        for (const [collection, data] of inserts) await db.get(collection).insert(data);
      });
      return summary;
    } catch (error) {
      for (const file of copied) await unlink(file).catch(() => {});
      throw error;
    }
  });
}
