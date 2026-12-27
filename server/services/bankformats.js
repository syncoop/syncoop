import { XMLParser } from 'fast-xml-parser';
import { roundAmount } from './AccountingService.js';
import { RuleError } from './errors.js';

/**
 * The statements that the French banks let their customers download. Each reader gives { format, iban, balance, balancedate, transactions },
 * with the transactions as { date, valuedate, amount, label, counterparty, iban, reference }. The money received is positive.
 */

const list = (value) => (value === undefined || value === null ? [] : (Array.isArray(value) ? value : [value]));
const day = (year, month, date) => {
  const result = new Date(Date.UTC(Number(year), Number(month) - 1, Number(date)));
  return result.getUTCMonth() === Number(month) - 1 && result.getUTCDate() === Number(date) ? result : undefined;
};
const join = (...parts) => parts.flat().map((part) => String(part ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).filter((part, index, all) => all.indexOf(part) === index).join(' ');
export const cleanIban = (value) => String(value ?? '').replace(/\s+/g, '').toUpperCase() || undefined;

/** Remainder by 97 of an identifier whose letters are numbers: an IBAN, or the creditor identifier of a direct debit. */
export function getMod97(value) {
  return [...value].reduce((rest, char) => {
    const digits = /\d/.test(char) ? char : String(char.charCodeAt(0) - 55);
    return Number(String(rest) + digits) % 97;
  }, 0);
}
export const isIban = (value) => /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value) && (!value.startsWith('FR') || value.length === 27) && getMod97(value.slice(4) + value.slice(0, 4)) === 1;

/** Old files are not in UTF-8. */
export function decode(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

/** 1 234,56 or 1,234.56: the last separator is the one of the decimals. */
export function parseNumber(value) {
  let text = String(value ?? '').replace(/[\s\u00a0\u202f€]|EUR/gi, '').replace(/[−–]/g, '-');
  if (/^\(.*\)$/.test(text)) {
    text = '-' + text.slice(1, -1);
  }
  const last = Math.max(text.lastIndexOf(','), text.lastIndexOf('.'));
  if (last >= 0) {
    text = text.slice(0, last).replace(/[.,]/g, '') + '.' + text.slice(last + 1);
  }
  return /^[+-]?\d*\.?\d+$|^[+-]?\d+\.$/.test(text) ? Number(text) : undefined;
}

export function parseAmount(value) {
  const number = parseNumber(value);
  return number === undefined ? undefined : roundAmount(number);
}

export function parseDate(value) {
  const text = String(value ?? '').trim();
  let match = text.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (match) {
    return day(match[1], match[2], match[3]);
  }
  match = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/);
  return match ? day(match[3].length === 2 ? '20' + match[3] : match[3], match[2], match[1]) : undefined;
}

/* ---- CAMT.053, the ISO 20022 statement ---- */

const text = (value) => (value !== null && typeof value === 'object' ? value['#text'] : value);

function readCamt(content) {
  const parser = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, parseTagValue: false, processEntities: { enabled: true, maxTotalExpansions: 100000 } });
  const root = parser.parse(content).Document;
  const statements = list(root?.BkToCstmrStmt?.Stmt ?? root?.BkToCstmrAcctRpt?.Rpt);
  const sign = (item) => (item.CdtDbtInd === 'DBIT' ? -1 : 1) * Number(text(item.Amt));
  const result = { format: 'camt', transactions: [] };
  for (const statement of statements) {
    const iban = cleanIban(text(statement.Acct?.Id?.IBAN));
    if (result.iban && iban && iban !== result.iban) {
      throw new RuleError('bank_accounts', 'The file has several accounts.');
    }
    result.iban ??= iban;
    const closing = list(statement.Bal).find((balance) => text(balance.Tp?.CdOrPrtry?.Cd) === 'CLBD');
    const balancedate = closing && parseDate(closing.Dt?.Dt ?? closing.Dt?.DtTm);
    if (balancedate && !(result.balancedate > balancedate)) {
      Object.assign(result, { balance: roundAmount(sign(closing)), balancedate });
    }
    for (const entry of list(statement.Ntry)) {
      const status = text(entry.Sts?.Cd) ?? text(entry.Sts);
      if (status && status !== 'BOOK') {
        continue;
      }
      const date = parseDate(entry.BookgDt?.Dt ?? entry.BookgDt?.DtTm ?? entry.ValDt?.Dt ?? entry.ValDt?.DtTm);
      const amount = roundAmount(sign(entry));
      const details = list(entry.NtryDtls).flatMap(({ TxDtls }) => list(TxDtls));
      const [detail] = details;
      const party = amount > 0 ? detail?.RltdPties?.Dbtr : detail?.RltdPties?.Cdtr;
      const account = amount > 0 ? detail?.RltdPties?.DbtrAcct : detail?.RltdPties?.CdtrAcct;
      const single = details.length === 1; // Otherwise it is a batch: its details are only about a part of it
      const counterparty = single ? join(text(party?.Nm ?? party?.Pty?.Nm)) : '';
      const remittance = single ? list(detail.RmtInf?.Ustrd).map(text) : [];
      result.transactions.push({
        date, amount, valuedate: parseDate(entry.ValDt?.Dt ?? entry.ValDt?.DtTm),
        label: join(counterparty, remittance.length > 0 ? remittance : [], remittance.length === 0 || !counterparty ? text(entry.AddtlNtryInf) : ''),
        counterparty, iban: single ? cleanIban(text(account?.Id?.IBAN)) : undefined,
        reference: join(single ? text(detail.Refs?.EndToEndId) : text(detail?.Refs?.PmtInfId)).replace(/^NOT ?PROVIDED$/i, '')
      });
    }
  }
  return result;
}

/* ---- OFX, for the accounting software ---- */

function readOfx(content) {
  const unescape = (value) => value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
  // The closing tags are optional
  const get = (block, tag) => {
    const match = block.match(new RegExp('<' + tag + '>([^<\\r\\n]*)', 'i'));
    return match ? unescape(match[1]) : undefined;
  };
  if ((content.match(/<STMTRS>/gi) || []).length > 1) {
    throw new RuleError('bank_accounts', 'The file has several accounts.');
  }
  const transactions = content.split(/<STMTTRN>/i).slice(1).map((part) => part.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]).map((block) => {
    const [name, memo, check] = ['NAME', 'MEMO', 'CHECKNUM'].map((tag) => get(block, tag));
    return { date: parseDate(get(block, 'DTPOSTED')), amount: parseAmount(get(block, 'TRNAMT')), label: join(name, memo, !name && !memo && check ? 'Chèque ' + check : ''), counterparty: join(name), reference: check };
  });
  const [, ledger = ''] = content.split(/<LEDGERBAL>/i);
  const account = cleanIban(get(content, 'ACCTID'));
  return { format: 'ofx', iban: account && isIban(account) ? account : undefined, balance: parseAmount(get(ledger, 'BALAMT')), balancedate: parseDate(get(ledger, 'DTASOF')), transactions };
}

/* ---- CFONB 120, the French interbank format ---- */

// The last character has the last digit and the sign
const POSITIVE = '{ABCDEFGHI';
const NEGATIVE = '}JKLMNOPQR';

export function parseCfonbAmount(value, decimals) {
  const last = value.slice(-1);
  const sign = NEGATIVE.includes(last) ? -1 : 1;
  const digit = Math.max(POSITIVE.indexOf(last), NEGATIVE.indexOf(last));
  const digits = value.slice(0, -1).trim() + (digit >= 0 ? digit : last);
  return /^\d+$/.test(digits) ? roundAmount(sign * Number(digits) / 10 ** (Number(decimals) || 0)) : undefined;
}

function readCfonb(content) {
  const lines = content.includes('\n') ? content.split(/\r?\n/) : content.match(/.{1,120}/gs);
  const at = (line, from, to) => line.slice(from - 1, to);
  const getDate = (value) => (/^\d{6}$/.test(value) ? day('20' + value.slice(4), value.slice(2, 4), value.slice(0, 2)) : undefined);
  const result = { format: 'cfonb', transactions: [] };
  let account;
  for (const line of lines.map((value) => value.padEnd(120))) {
    const code = at(line, 1, 2);
    if (code === '01') {
      const number = at(line, 3, 7) + at(line, 12, 16) + at(line, 22, 32);
      if (account && account !== number) {
        throw new RuleError('bank_accounts', 'The file has several accounts.');
      }
      account = number;
    } else if (code === '04') {
      result.transactions.push({
        date: getDate(at(line, 35, 40)), valuedate: getDate(at(line, 43, 48)), amount: parseCfonbAmount(at(line, 91, 104), at(line, 20, 20)),
        label: join(at(line, 49, 79)), reference: join(at(line, 105, 120)), counterparty: ''
      });
    } else if (code === '05' && result.transactions.length > 0) {
      const last = result.transactions.at(-1);
      const [kind, value] = [at(line, 46, 48), at(line, 49, 118)];
      if (['NPY', 'NBE'].includes(kind)) {
        last.counterparty = join(value);
      }
      if (['NPY', 'NBE', 'LCC', 'LC2', 'LCS', 'LIB', '   '].includes(kind)) {
        last.label = join(last.label, value);
      }
    } else if (code === '07') {
      result.balance = parseCfonbAmount(at(line, 91, 104), at(line, 20, 20));
      result.balancedate = getDate(at(line, 35, 40));
    }
  }
  return result;
}

/* ---- CSV, different for each bank ---- */

/** Rows of cells, with the separator which is the most used. */
export function readCsv(content) {
  const source = content.replace(/^\ufeff/, '');
  const head = source.split(/\r?\n/).slice(0, 15).join('\n').replace(/"[^"]*"/g, '');
  const separator = [';', '\t', ','].map((char) => [char, head.split(char).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; ++i) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += source[++i];
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (char === separator || char === '\n') {
      rows.at(-1).push(cell.trim());
      cell = '';
      if (char === '\n') {
        rows.push([]);
      }
    } else {
      cell += char;
    }
  }
  rows.at(-1).push(cell.trim());
  return rows.filter((row) => row.some((value) => value !== ''));
}

export const normalize = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const HEADERS = {
  date: /^(date|date (de )?(l )?(operation|comptable|comptabilisation|transaction)|date (d )?operation|booking date|date op)$/,
  valuedate: /^((date (de )?)?valeur|value date)$/,
  debit: /^(montant )?(du )?debit( eur| euros)?$/,
  credit: /^(montant )?(du )?credit( eur| euros)?$/,
  amount: /^(montant|amount|montant (en )?(eur|euros?|de l operation|operation))$/,
  label: /^(libelle.*|label|description|nature de l operation|operation|detail.*|intitule.*|motif|communication|informations? complementaires?)$/,
  counterparty: /^(tiers|contrepartie|nom( du)? (tiers|contrepartie|beneficiaire)|beneficiaire|counterparty|emetteur)$/,
  reference: /^(reference.*|ref.*|numero d operation|n operation)$/,
  iban: /^(iban.*(tiers|contrepartie|beneficiaire).*)$/
};

function readBankCsv(content) {
  const rows = readCsv(content);
  const getColumns = (row) => {
    const columns = {};
    row.forEach((cell, index) => {
      const key = Object.keys(HEADERS).find((name) => HEADERS[name].test(normalize(cell)));
      if (key) {
        (columns[key] ??= []).push(index);
      }
    });
    // `Valeur` is the date of value, or the amount when there is no other one
    if (columns.valuedate && !columns.amount && !columns.debit && !columns.credit) {
      const index = columns.valuedate.findIndex((position) => normalize(row[position]) === 'valeur');
      if (index !== -1) {
        columns.amount = columns.valuedate.splice(index, 1);
      }
    }
    return columns;
  };
  const start = rows.findIndex((row) => {
    const { date, amount, debit, credit, label } = getColumns(row);
    return date && label && (amount || (debit && credit));
  });
  if (start === -1) {
    throw new RuleError('bank_columns', 'The columns of the file are not recognized: a date, a label and an amount are required.');
  }
  const columns = getColumns(rows[start]);
  const transactions = rows.slice(start + 1).map((row) => {
    const get = (key) => row[columns[key]?.[0]];
    const [debit, credit] = [parseAmount(get('debit')), parseAmount(get('credit'))];
    const amount = columns.amount ? parseAmount(get('amount')) : (credit ? Math.abs(credit) : (debit ? -Math.abs(debit) : undefined));
    return {
      date: parseDate(get('date')), valuedate: parseDate(get('valuedate')), amount, counterparty: join(get('counterparty')), iban: cleanIban(get('iban')), reference: join(get('reference')),
      label: join(get('counterparty'), columns.label.map((index) => row[index]))
    };
  }).filter(({ date, amount }) => date && amount !== undefined); // Totals and balances under the table
  return { format: 'csv', transactions };
}

/** Find the format from the content: the extensions are not reliable. */
export function readStatement(buffer) {
  const content = decode(buffer);
  let result;
  if (/<(\w+:)?BkToCstmr(Stmt|AcctRpt)\b/.test(content)) {
    result = readCamt(content);
  } else if (/<OFX>/i.test(content)) {
    result = readOfx(content);
  } else if (/^\s?01\d{5}/.test(content) && /(^|\n)0[47]|^.{120}0[47]/s.test(content)) {
    result = readCfonb(content.trimStart());
  } else if (/^\s*[<%{]|\0/.test(content)) {
    throw new RuleError('bank_format', 'The format of the file is not recognized.');
  } else {
    result = readBankCsv(content);
  }
  if (result.transactions.some(({ date, amount }) => !date || !Number.isFinite(amount))) {
    throw new RuleError('bank_format', 'A date or an amount of the file is not valid.');
  }
  result.transactions = result.transactions.filter(({ amount }) => amount !== 0).map((item) => ({ ...item, label: item.label || item.counterparty || item.reference || '?' }));
  return result;
}
