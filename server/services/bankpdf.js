import { isIban, normalize, parseAmount } from './bankformats.js';
import { roundAmount } from './AccountingService.js';
import { RuleError } from './errors.js';
import { readRows, usePDF } from './invoice/pdf.js';

const MAX_PAGES = 100;
const DAY = 24 * 3600 * 1000;
const MONTHS = ['janv', 'fevr', 'mars', 'avri', 'mai', 'juin', 'juil', 'aout', 'sept', 'octo', 'nove', 'dece'];
const AMOUNT = /^[+\-−–]?\s?(\d{1,3}([ .\u00a0\u202f]\d{3})+|\d+),\d{2}\s?[+\-−–]?(\s?(€|EUR))?$/;
const DATE = /^(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{4}|\d{2}))?(?=\s|$)/;
const BALANCE = /\bsolde\b/;
const COLUMNS = { debit: /^(montant )?(du )?debits?( eur| euros?)?$/, credit: /^(montant )?(du )?credits?( eur| euros?)?$/, amount: /^montants?( eur| euros?| en euros?)?$/, balance: /^solde( eur| euros?)?$/ };

const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
export const isPDF = (buffer) => buffer.subarray(0, 1024).includes('%PDF-');

function toDate(year, month, date) {
  const result = new Date(Date.UTC(year, month - 1, date));
  return result.getUTCMonth() === month - 1 && result.getUTCDate() === date ? result : undefined;
}

/** The complete dates of a text: 31/01/2026, 31.01.26 or 31 janvier 2026. */
function findDates(text) {
  const numbers = [...text.matchAll(/(?<![\d/.])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?![\d/])/g)].map(([, date, , month, year]) => toDate(Number(year) + (year.length === 2 ? 2000 : 0), Number(month), Number(date)));
  const words = [...normalize(text).matchAll(/\b(\d{1,2})(?:er)? ([a-z]{3,9}) (20\d{2})\b/g)].map(([, date, name, year]) => {
    const month = MONTHS.findIndex((item) => name.startsWith(item)) + 1;
    return month > 0 ? toDate(Number(year), month, Number(date)) : undefined;
  });
  return [...numbers, ...words].filter(Boolean);
}

/** The words which are close to each other. The parts of an amount can be separated: 1 234,56. */
function getCells(row) {
  const cells = [];
  for (const { str, x, width, fontSize } of row.items) {
    const last = cells.at(-1);
    const gap = last ? x - last.right : 0;
    if (last && gap < 0.6 * fontSize) {
      last.text += (gap > 0.1 * fontSize ? ' ' : '') + str;
      last.right = x + width;
    } else {
      cells.push({ text: str, left: x, right: x + width });
    }
  }
  return cells.map((cell) => ({ ...cell, text: cell.text.replace(/\s+/g, ' ').trim() })).filter(({ text }) => text);
}

const isAmount = ({ text }) => AMOUNT.test(text);
/** A minus can be after the amount. */
const getValue = ({ text }) => parseAmount(/[-−–]\s?(€|EUR)?$/.test(text) ? '-' + text.replace(/[-−–]/g, '') : text);

function getColumns(cells) {
  const columns = {};
  for (const cell of cells) {
    const name = normalize(cell.text);
    const key = Object.keys(COLUMNS).find((item) => COLUMNS[item].test(name));
    if (key) {
      columns[key] = cell;
    }
  }
  return (columns.debit && columns.credit) || columns.amount ? columns : undefined;
}

/** The amounts are below the title of their column, on its right or in its middle. */
function getColumn(columns, cell) {
  const distance = ({ left, right }) => Math.min(Math.abs(right - cell.right), Math.abs(left + right - cell.left - cell.right) / 2);
  return Object.keys(columns).sort((a, b) => distance(columns[a]) - distance(columns[b]))[0];
}

function getSigned(columns, cell) {
  const key = getColumn(columns, cell);
  const value = getValue(cell);
  return key === 'debit' ? -Math.abs(value) : (key === 'credit' ? Math.abs(value) : value);
}

/** What is in the table, without checking it. */
function readTable(pages) {
  const result = { transactions: [], balances: [], totals: [], ibans: new Set(), dates: [], isRead: false };
  let columns;
  for (const rows of pages) {
    let current; // Its label can go on the next lines
    for (const row of rows) {
      const cells = getCells(row);
      const text = cells.map((cell) => cell.text).join(' ');
      const found = getColumns(cells);
      result.dates.push(...findDates(text));
      if (found) {
        columns = found;
        result.isRead = true;
        current = undefined;
        continue;
      }
      const amounts = cells.filter(isAmount);
      const name = normalize(text);
      if (BALANCE.test(name.split(' ').slice(0, 7).join(' ')) && amounts.length > 0) {
        const amount = columns && !/debiteur/.test(name) ? getSigned(columns, amounts.at(-1)) : getValue(amounts.at(-1));
        result.balances.push({ amount: /debiteur/.test(name) ? -Math.abs(amount) : (/crediteur/.test(name) ? Math.abs(amount) : amount), date: findDates(text)[0] });
        current = undefined;
        continue;
      }
      if (/\btota(l|ux)\b/.test(name) && amounts.length > 0) {
        result.totals.push(amounts.map((cell) => Math.abs(getValue(cell))));
        current = undefined;
        continue;
      }
      const date = columns && cells[0]?.text.match(DATE);
      const cell = date && amounts.find((item) => getColumn(columns, item) !== 'balance');
      if (cell) {
        const first = { ...cells[0], text: cells[0].text.slice(date[0].length).trim() };
        const others = [first, ...cells.slice(1)].filter((item) => item.text && !amounts.includes(item));
        const words = [];
        let valuedate;
        for (const item of others) {
          const match = item.text.match(DATE);
          // The date of value is before the label, or alone after it
          if (match && !valuedate && (words.length === 0 || match[0] === item.text)) {
            valuedate = match;
            words.push(item.text.slice(match[0].length).trim());
          } else {
            words.push(item.text);
          }
        }
        current = { date, valuedate, amount: getSigned(columns, cell), words, y: row.y, size: row.size, left: others.find(({ text: value }) => !DATE.test(value))?.left ?? cells[0].right };
        result.transactions.push(current);
      } else if (current && amounts.length === 0 && !date && cells.length > 0 && current.y - row.y < 2.5 * row.size && cells[0].left >= current.left - row.size && cells.at(-1).right < Math.min(...Object.values(columns).map(({ right }) => right))) {
        current.words.push(text);
        current.y = row.y;
      } else {
        current = undefined;
        (text.match(/\bFR\d{2}[ ]?(?:[0-9A-Z]{4}[ ]?){5}[0-9A-Z]{3}\b/g) || []).map((value) => value.replace(/ /g, '')).filter(isIban).forEach((value) => result.ibans.add(value));
      }
    }
  }
  return result;
}

/**
 * The statement in PDF of a bank. Its layout is different for each one, so it is only accepted when the transactions explain the change of the balance,
 * or give its totals: { format, iban, balance, balancedate, transactions }.
 */
export async function readStatementPDF(buffer, own = undefined) {
  const { transactions, balances, totals, ibans, dates, isRead } = readTable(await usePDF(buffer, (pdf) => readRows(pdf, MAX_PAGES)));
  if (!isRead || transactions.length === 0) {
    throw new RuleError('bank_pdf', 'The transactions of this PDF are not recognized.');
  }
  // The dates of the lines often have no year: they are before the last balance
  const known = balances.map(({ date }) => date).filter(Boolean);
  const last = (known.length > 0 ? known : dates.filter((date) => date.getTime() <= Date.now() + 31 * DAY)).reduce((max, date) => (!max || date > max ? date : max), undefined);
  const getDate = ([, date, , month, year]) => {
    if (year) {
      return toDate(Number(year) + (year.length === 2 ? 2000 : 0), Number(month), Number(date));
    }
    const result = last && toDate(last.getUTCFullYear(), Number(month), Number(date));
    return result && result.getTime() > last.getTime() + 15 * DAY ? toDate(last.getUTCFullYear() - 1, Number(month), Number(date)) : result;
  };
  const list = transactions.map(({ date, valuedate, amount, words }) => ({ date: getDate(date), valuedate: valuedate && getDate(valuedate), amount, label: words.join(' ').replace(/\s+/g, ' ').trim() }));
  if (list.some(({ date, amount }) => !date || !Number.isFinite(amount))) {
    throw new RuleError('bank_pdf', 'A date of this PDF is not recognized.');
  }
  const total = sum(list.map(({ amount }) => amount));
  const closing = balances.findLast((end, index) => balances.some((start, position) => position !== index && roundAmount(end.amount - start.amount) === total && (start.date && end.date ? start.date <= end.date : position < index)));
  const [debit, credit] = [-1, 1].map((sign) => Math.abs(sum(list.map(({ amount }) => (Math.sign(amount) === sign ? amount : 0)))));
  if (!closing && !totals.some((amounts) => debit > 0 && credit > 0 && amounts.includes(debit) && amounts.includes(credit))) {
    throw new RuleError('bank_pdf_check', 'The transactions read in this PDF do not match its balances.');
  }
  const iban = ibans.has(own) ? own : (ibans.size === 1 ? [...ibans][0] : undefined);
  return {
    format: 'pdf', iban, ...(closing && { balance: closing.amount, balancedate: closing.date || last }),
    transactions: list.filter(({ amount }) => amount !== 0).map((item) => ({ ...item, label: item.label || '?' }))
  };
}
