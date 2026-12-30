import { createHash } from 'node:crypto';
import db, { id } from '../db/connection.js';
import * as exercises from '../db/accountingexercises.js';
import * as entries from '../db/accountingentries.js';
import { accumulate, validDate, validateFec } from './fec.js';
import { addDays, getToday, toDay } from './scirules.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { change } from './lock.js';

const originals = db.get('fecimports');
originals.createIndex({ condo: 1, digest: 1 }, { unique: true });
const digest = value => createHash('sha256').update(value).digest('hex');
const iso = date => date.toISOString().slice(0, 10);
const day = value => value.slice(0, 4) + '-' + value.slice(4, 6) + '-' + value.slice(6);
const asDate = value => toDay(day(value));
const key = row => row[4] + '/' + row[6];
const cents = value => Number(value.replace(',', ''));
const isOpening = journal => /^(AN|ANO|RAN|A-?NOUVEAUX)$/i.test(journal);

function read(file, period, condo) {
  const filename = file.originalname;
  const hash = digest(file.buffer);
  const matched = filename.match(/^(?:(\d{9})|Copro-[a-f0-9]{24}-)?FEC(\d{8})\.(?:txt|csv|fec)$/i);
  const to = period?.to ?? (matched && validDate(matched[2]) ? day(matched[2]) : '');
  const from = period?.from ?? (typeof to === 'string' && to.endsWith('-12-31') ? to.slice(0, 4) + '-01-01' : '');
  if (typeof from !== 'string' || typeof to !== 'string') throw new InvalidRequestError('Invalid FEC period.');
  const fileInfo = { filename, hash, from, to, siren: matched?.[1], issues: [], count: 0 };
  const fail = code => {
    fileInfo.issues.push({ code });
    return { fileInfo, rows: [] };
  };
  if (!/\.(txt|fec|csv)$/i.test(filename) || !file.buffer.length || file.buffer.includes(0)) return fail('encoding');
  if (fileInfo.siren && fileInfo.siren !== '000000000' && condo.company?.siren && fileInfo.siren !== condo.company.siren) return fail('siren');
  if (![from, to].every(value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && validDate(value.replaceAll('-', ''))) ||
      from >= to || to >= iso(getToday()) || (matched && day(matched[2]) !== to)) return fail('dates');
  let content;
  try {
    content = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
  } catch {
    content = new TextDecoder('windows-1252').decode(file.buffer);
  }
  const lines = content.split(/\r\n?|\n/);
  while (lines.at(-1) === '') lines.pop();
  if (lines.length > 50001) return fail('size');
  const separator = lines[0]?.includes('|') ? '|' : '\t';
  const parsed = lines.map((line, index) => {
    const row = line.split(separator).map(value => value.trim());
    if (index && row.length === 18) {
      for (const i of [11, 12]) {
        const parts = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(row[i] || '0');
        if (parts) row[i] = parts[1] + ',' + (parts[2] || '').padEnd(2, '0');
      }
    }
    return row;
  });
  const report = validateFec(parsed.map(row => row.join(separator)).join('\n'), {
    from: from.replaceAll('-', ''), to: to.replaceAll('-', ''), external: true
  });
  if (!report.valid) {
    fileInfo.issues = report.issues;
    return { fileInfo, rows: [] };
  }
  const rows = parsed.slice(1);
  fileInfo.count = new Set(rows.map(row => JSON.stringify([row[0], row[2]]))).size;
  fileInfo.debit = rows.reduce((total, row) => total + cents(row[11]), 0);
  if (!Number.isSafeInteger(fileInfo.debit)) return fail('amount');
  return { fileInfo, rows };
}

function carryForward(condo, balances, chart) {
  const result = new Map();
  let net = 0;
  for (const [account, amount] of balances) {
    if (/^[67]/.test(chart.get(account).code)) net += amount;
    else result.set(account, amount);
  }
  if (net && condo.type === 'sci') {
    const code = condo.company.regime === 'bic' ? '108' : net > 0 ? '129' : '120';
    const target = [...chart].find(([, item]) => item.code === code);
    if (target) accumulate(result, target[0], net);
    else result.set(code, net);
  }
  return result;
}

async function resolveAccounts(accounting, condo, batch, options) {
  const chart = new Map((await accounting.getFecChart(condo)).map(item => [String(item._id), item]));
  const accounts = new Map();
  const index = new Map();
  for (const [id, { columns }] of chart) {
    const source = columns[0] + '/' + columns[2];
    index.set(source, index.has(source) ? '' : id);
  }
  const auxiliaries = new Set();
  for (const { rows } of batch) {
    for (const row of rows) {
      const source = key(row);
      if (accounts.has(source)) continue;
      const match = index.get(source);
      const sameName = !row[6] || chart.get(match)?.columns[3] === row[7];
      const selected = options.mapping?.[source] ?? (sameName && match ? match : '');
      const target = chart.get(selected);
      const compatible = target && target.code[0] === row[4][0] && (!row[6] || target.columns[2]) && !auxiliaries.has(selected);
      if (compatible && target.columns[2]) auxiliaries.add(selected);
      accounts.set(source, { source, label: row[7] || row[5], target: compatible ? selected : '' });
    }
  }
  return { accounts, chart };
}

// Only import closed periods preceding the live books. Rebuild the whole plan inside the write lock.
export async function importFec(accounting, condo, user, files, options, apply) {
  if (!files.length || files.reduce((total, f) => total + f.size, 0) > 12 * 1024 * 1024) throw new InvalidRequestError('Select up to 12 MB of FEC files.');
  const batch = files.map(file => {
    const data = read(file, options.periods?.[digest(file.buffer)], condo);
    return { ...data, file };
  }).sort((a, b) => a.fileInfo.from.localeCompare(b.fileInfo.from));
  const check = async () => {
    const { accounts, chart } = await resolveAccounts(accounting, condo, batch, options);
    const mapping = [...accounts.values()];
    const mapped = mapping.every(item => item.target);
    const existing = (await exercises.getAll(condo._id, undefined, true)).filter(item => item.state !== 'canceled');
    const archives = await originals.find({ condo: condo._id }, { projection: { data: 0, mapping: 0 } });
    const hashes = new Set(archives.map(item => item.digest));
    const periods = batch.map(({ fileInfo }) => ({ ...fileInfo, issues: [...fileInfo.issues] }));
    const sirens = new Set([...archives, ...periods].map(item => item.siren).filter(value => value && value !== '000000000'));
    const years = [...archives];
    for (const [i, period] of periods.entries()) {
      if (period.issues.length) continue;
      if (sirens.size > 1) period.issues.push({ code: 'siren' });
      if (hashes.has(period.hash)) period.issues.push({ code: 'already' });
      hashes.add(period.hash);
      if (existing.some(item => period.from <= iso(item.todate) && period.to >= iso(item.fromdate)) ||
          existing.some(item => !item.imported && period.to >= iso(item.fromdate)) ||
          periods.slice(0, i).some(other => period.from <= other.to)) period.issues.push({ code: 'overlap' });
      if (!mapped) continue;
      const balances = new Map();
      const opening = new Map();
      for (const row of batch[i].rows) {
        const account = accounts.get(key(row)).target;
        const amount = cents(row[11]) - cents(row[12]);
        accumulate(balances, account, amount);
        if (isOpening(row[0])) accumulate(opening, account, amount);
      }
      const compare = (carry, broughtForward) => {
        period.openingChecked = true;
        const expected = new Map(carry);
        const actual = new Map(broughtForward);
        for (const account of new Set([...expected.keys(), ...actual.keys()])) {
          if ((actual.get(account) || 0) !== (expected.get(account) || 0)) {
            period.issues.push({ code: 'opening', field: chart.get(account)?.code || account });
          }
        }
      };
      const prior = years.find(item => iso(addDays(item.to, 1)) === period.from);
      const next = years.find(item => iso(addDays(item.from, -1)) === period.to);
      const carry = [...carryForward(condo, balances, chart)];
      if (prior) compare(prior.carry, opening);
      if (next) compare(carry, next.opening);
      batch[i].carry = carry;
      batch[i].opening = [...opening];
      years.push({ ...period, carry, opening });
    }
    const valid = mapped && periods.every(period => !period.issues.length);
    const targets = [...chart.values()].map(({ _id, label, code, columns }) => ({ _id, label, code, auxiliary: !!columns[2] }));
    const preview = digest(JSON.stringify([String(condo._id), periods, mapping, mapping.map(item => chart.get(item.target)?.columns)]));
    if (!apply) return { valid, preview, periods, mapping, chart: targets };
    if (!valid || options.preview !== preview) throw new RuleError('fec_preview', 'The import must be reviewed again.');
    for (const item of batch) await save(accounting, condo, user, item, accounts, chart);
    return { imported: periods.length };
  };
  return apply ? change(condo._id, check) : check();
}

async function save(accounting, condo, user, { fileInfo, file, rows, carry, opening }, accounts, chart) {
  const { from, to, hash, filename, siren } = fileInfo;
  const year = {
    _id: id(), condo: condo._id, label: from.slice(0, 4) === to.slice(0, 4) ? to.slice(0, 4) : from + ' – ' + to,
    fromdate: toDay(from), todate: toDay(to), state: 'closed', imported: true, lastnum: fileInfo.count
  };
  await db.get('accountingexercices').insert(year);
  const list = [];
  const used = new Set();
  for (const row of rows) {
    let entry = list.at(-1);
    if (!entry || entry.fec.journal !== row[0] || entry.fec.number !== row[2]) {
      entry = {
        condo: condo._id, exercise: year._id, state: 'confirmed', linked: true, type: isOpening(row[0]) ? 'opening' : 'detail',
        num: list.length + 1, validated: asDate(row[15]), date: asDate(row[3]), label: row[10], lastupdate: new Date(),
        fec: { journal: row[0], number: row[2], reference: row[8] }, splits: []
      };
      list.push(entry);
    }
    const number = chart.get(accounts.get(key(row)).target)._id;
    used.add(number);
    entry.splits.push({ accountnumber: number, debit: cents(row[11]) / 100, credit: cents(row[12]) / 100 });
  }
  await accounting.createAccounts(condo._id, year._id, [...used]);
  await entries.createList(list);
  await originals.insert({ condo: condo._id, exercise: year._id, user: user._id, digest: hash, filename, from, to, count: list.length, carry, opening, siren,
    data: file.buffer.toString('base64'), created: new Date(), mapping: [...accounts.values()] });
}

export async function getFecHistory(condo) {
  return originals.find({ condo: condo._id }, { projection: { exercise: 1, from: 1, to: 1, filename: 1, count: 1 }, sort: { to: -1 } });
}

export function getOriginalFec(condo, exerciseid) {
  return originals.findOne({ condo: condo._id, exercise: id(exerciseid) });
}
