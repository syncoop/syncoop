// Syncoop's 18-column debit/credit profile (LPF A47 A-1). Amounts below are cents.
export const fecColumns = 'JournalCode JournalLib EcritureNum EcritureDate CompteNum CompteLib CompAuxNum CompAuxLib PieceRef PieceDate EcritureLib Debit Credit EcritureLet DateLet ValidDate Montantdevise Idevise'.split(' ');

export function validDate(value) {
  if (!/^\d{8}$/.test(value)) return false;
  const iso = value.slice(0, 4) + '-' + value.slice(4, 6) + '-' + value.slice(6);
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso);
}

function cents(value) {
  return /^\d{1,13},\d{2}$/.test(value) ? Number(value.replace(',', '')) : NaN;
}

export function accumulate(map, key, amount) {
  map.set(key, (map.get(key) ?? 0) + amount);
}

// Keys identify the main account AND auxiliary. Trial and opening balances are debit-positive.
export function validateFec(content, { from, to, trial, opening, ledger, external = false } = {}) {
  const issues = [];
  let count = 0;
  function flag(code, line, field) {
    count++;
    if (issues.length < 100) issues.push({ code, line, field });
  }
  const report = () => ({ valid: count === 0, count, issues, openingChecked: opening !== undefined });
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  const header = lines.shift();
  const separator = header?.includes('|') ? '|' : '\t';
  if (header !== fecColumns.join(separator)) {
    flag('header', 1);
    return { ...report(), openingChecked: false };
  }
  if (!lines.length) flag('empty', 2);
  const totals = new Map();
  const broughtForward = new Map();
  const labels = new Map();
  const seen = new Set();
  let entry;
  let previousDate = '';
  let sequence = 0;
  function finish() {
    if (!entry) return;
    if (entry.net !== 0) flag('unbalanced', entry.line, entry.number);
    // Two identical adjacent blocks share a number and can still balance perfectly.
    const half = entry.rows.length / 2;
    if (Number.isInteger(half) && half >= 2 && entry.rows.slice(0, half).every((row, i) => row === entry.rows[half + i])) {
      flag('duplicate', entry.line + half, entry.number);
    }
  }
  function remember(key, label, line, field) {
    if (labels.has(key) && labels.get(key) !== label) flag('inconsistent', line, field);
    else labels.set(key, label);
  }
  for (const [index, raw] of lines.entries()) {
    const line = index + 2;
    const row = raw.split(separator);
    if (row.length !== fecColumns.length) {
      flag('columns', line);
      continue;
    }
    for (const i of [0, 1, 2, 4, 5, 8, 10]) {
      if (!row[i].trim()) flag('required', line, fecColumns[i]);
    }
    for (const i of [3, 9, 14, 15]) {
      if (i === 14 && !row[i]) continue;
      if (!validDate(row[i])) flag('date', line, fecColumns[i]);
    }
    if ((from && row[3] < from) || (to && row[3] > to)) flag('period', line, 'EcritureDate');
    for (const i of [6, 13, 16]) {
      if (Boolean(row[i].trim()) !== Boolean(row[i + 1].trim())) flag('pair', line, fecColumns[i]);
    }
    if (row[16] && !/^-?\d+(,\d+)?$/.test(row[16])) flag('amount', line, 'Montantdevise');
    if (!/^\d[a-zA-Z0-9]*$/.test(row[4])) flag('account', line, 'CompteNum');
    remember('main:' + row[4], row[5], line, 'CompteLib');
    if (row[6]) remember('aux:' + row[6], row[4] + '/' + row[7], line, 'CompAuxNum');
    remember('journal:' + row[0], row[1], line, 'JournalLib');
    const number = external ? JSON.stringify([row[0], row[2]]) : row[2];
    const metadata = [row[0], row[3], row[8], row[9], row[15]].join(separator);
    if (entry?.number !== number) {
      finish();
      if (seen.has(number)) flag('duplicate', line, number);
      seen.add(number);
      if (!external && number !== String(++sequence)) flag('sequence', line, number);
      if (row[15] < previousDate) flag('chronology', line, 'ValidDate');
      previousDate = row[15];
      entry = { number, metadata, line, net: 0, rows: [] };
    } else if (metadata !== entry.metadata) flag('inconsistent', line, number);
    entry.rows.push(raw);
    const debit = cents(row[11]);
    const credit = cents(row[12]);
    if (!Number.isFinite(debit + credit) || (debit > 0) === (credit > 0)) {
      flag('amount', line, 'Debit/Credit');
      continue;
    }
    const key = row[4] + '/' + row[6];
    const net = debit - credit;
    entry.net += net;
    accumulate(totals, key, net);
    if (row[0] === 'AN') accumulate(broughtForward, key, net);
    if (![entry.net, totals.get(key), broughtForward.get(key) ?? 0].every(Number.isSafeInteger)) flag('amount', line, key);
    const expected = ledger?.[index];
    if (ledger && (!expected || expected.key !== key || expected.net !== net || expected.number !== number || expected.date !== row[3])) {
      flag('ledger', line, key);
    }
  }
  finish();
  if (ledger && ledger.length !== lines.length) flag('ledger');
  function compare(expected, actual, code) {
    if (!expected) return;
    for (const key of new Set([...expected.keys(), ...actual.keys()])) {
      if ((expected.get(key) ?? 0) !== (actual.get(key) ?? 0)) flag(code, undefined, key);
    }
  }
  compare(trial, totals, 'trial');
  compare(opening, broughtForward, 'opening');
  return report();
}
