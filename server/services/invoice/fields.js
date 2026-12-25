import { roundAmount } from '../AccountingService.js';
import { cleanIban, isIban } from '../bankformats.js';
import { getVatNumber } from '../einvoice/cii.js';

const DAY = 86400000;
const MONTHS = ['janv|jan', 'fevr|fev|feb', 'mars|mar', 'avr|apr', 'mai|may', 'juin|jun', 'juil|jul', 'aout|aug', 'sept|sep', 'oct', 'nov', 'dec'];
const REQUIRED = ['supplier', 'number', 'date', 'total'];

/** Without accents, with the same length: the positions stay valid. */
const plain = (value) => value.normalize('NFC').replace(/[^\0-\x7f]/g, (char) => char.normalize('NFD')[0]);
const getDigits = (value) => String(value ?? '').replace(/\D/g, '');

/** Nine digits, whose last one checks the others (Luhn). */
export function isSiren(value) {
  return /^\d{9}$/.test(value) && Number(value) > 0 && [...value].reduce((sum, digit, index) => {
    const number = Number(digit) * (index % 2 ? 2 : 1);
    return sum + (number > 9 ? number - 9 : number);
  }, 0) % 10 === 0;
}

function toDate(year, month, day) {
  const date = new Date(Date.UTC(year < 100 ? 2000 + year : year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : undefined;
}

/**
 * What a reader found, whichever it is: only what is valid is kept. The amounts in another currency are not.
 * @param {object} values supplier, siren, number, date, duedate, net, vat, total, currency, iban, credit
 * @param {object} own what belongs to the condominium or the SCI, and not to the supplier: { siren, ibans }
 */
export function cleanFields(values, { siren: ownsiren, ibans = [] } = {}) {
  const result = { credit: values.credit === true };
  const text = (value, max) => (typeof value === 'string' && value.replace(/\s+/g, ' ').trim().slice(0, max)) || undefined;
  result.supplier = text(values.supplier, 300);
  result.number = text(values.number, 100);
  const siren = getDigits(values.siren).slice(0, 9);
  result.siren = isSiren(siren) && siren !== ownsiren ? siren : undefined;
  const iban = cleanIban(values.iban);
  result.iban = iban && isIban(iban) && !ibans.includes(iban) ? iban : undefined;
  for (const key of ['date', 'duedate']) {
    const date = values[key] ? new Date(values[key]) : undefined;
    result[key] = date && date.getUTCFullYear() >= 2000 && date.getTime() < Date.now() + 2 * 366 * DAY ? date : undefined;
  }
  if (result.duedate < result.date) {
    delete result.duedate;
  }
  if (values.currency && values.currency !== 'EUR') {
    result.currency = text(values.currency, 10);
  } else {
    const amount = (value) => (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < 1e9 ? roundAmount(Math.abs(value)) : undefined);
    result.total = amount(values.total) || undefined;
    const vat = amount(values.vat);
    result.vat = result.total && vat < result.total ? vat : undefined;
  }
  return Object.fromEntries([...Object.entries(result).filter(([, value]) => value !== undefined), ['missing', REQUIRED.filter((key) => result[key] === undefined)]]);
}

/* ---- Text of an invoice: nothing says where the fields are, so they are found by the words before them ---- */

const AMOUNT = /(?<![\d.,])(?:\d{1,3}(?:[ .,]\d{3})+|\d{1,9})[.,]\d{2}(?![.,]?\d)/g;
const LABELS = /\bh\.?t\b|\bt\.?v\.?a\b|\bt\.?t\.?c\b|\bnet a payer\b/gi;
const TOTALS = [
  /\b(?:total|montant)\s+(?:general\s+|total\s+|net\s+)?(?:t\.?\s?t\.?\s?c\b|toutes taxes)/i,
  /\bnet\s+a\s+(?:payer|regler)|\b(?:montant|somme|total|reste)\s+(?:total\s+)?(?:a\s+(?:payer|regler)|du\b)|\b(?:total|amount|balance)\s+due\b/i,
  /\bgrand\s+total\b|\btotal\s+(?:incl|general|de\s+la\s+facture|facture)|\bt\.?t\.?c\b/i,
  /^\s*total\b(?!.*\bh\.?t\b)/i
];
const NETS = [/\b(?:total|montant)\s+(?:general\s+|total\s+|net\s+)?(?:h\.?\s?t\b|hors\s+t)/i, /\bsous[- ]total\b|\bsub-?total\b/i];
const VATS = [/\b(?:total|montant)\s+(?:de\s+la\s+)?t\.?v\.?a\b/i, /^\s*(?:t\.?v\.?a|vat)\b/i];
const DUE = /echeance|\bdate\s+limite|\ba\s+(?:payer|regler)\s+(?:avant|le|au\s+plus)|\bpreleve\w*\s+(?:le|a partir)|\bdue\s+date|\bpayable\b/i;
const ISSUED = [/\bdate\s+(?:de\s+)?(?:la\s+)?(?:fact|d\W?\s?emission|emission)|\b(?:invoice|issue)\s+date|\bemise?\s+le\b/i, /\bfacture\b.{0,40}\bdu\b|\ben\s+date\s+du\b/i, /^\s*(?:date|le)\b|,\s+le\b|\bdate\s*:/i];
const ID = '(\\d{1,3}(?: \\d{3}){2,}|[A-Z0-9][A-Z0-9_/.-]*)';
const NUMBERS = [
  '\\b(?:facture|invoice|avoir|honoraires)\\s*(?:n\\s*[°ºo*]\\.?|no\\b\\.?|numero|number|num\\b\\.?|ref\\b\\.?|#)\\s*:?\\s*', '(?:\\bn\\s*[°ºo]\\.?|\\bnumero|\\breference|\\bref\\.?)\\s*(?:de\\s+(?:la\\s+|votre\\s+)?)?facture\\s*:?\\s*', '^\\s*(?:n\\s*[°ºo]\\.?|numero)\\s*:?\\s*', '\\b(?:facture|invoice)\\s*:?\\s*'
];
const COMPANY = /\b(?:SARL|S\.A\.R\.L\.?|SASU?|S\.A\.S\.?|EURL|EIRL|SA|S\.A\.|SCOP|SNC|SELARL|SCP|EI|Sarl|Sas|Eurl)(?![\w.])/;
const NOTNAME = /facture|invoice|\bdate|\bpage\b|client|devis|n\s*°|\btel|telephone|www\.|@|\bavoir\b|coproprietaires|\bsdc\b|syndic|destinataire|adresse|^\s*\d/i;

/** From 1, or 0 for another word: this is not a date then. */
const getMonth = (name) => MONTHS.findIndex((names) => new RegExp('^(?:' + names + ')', 'i').test(name)) + 1;

function findDates(line) {
  const found = [];
  for (const { 0: { length }, 1: day, 2: month, 3: year, index } of line.matchAll(/(?<!\d)(\d{1,2}) ?[/.-] ?(\d{1,2}) ?[/.-] ?(\d{4}|\d{2})(?!\d)/g)) {
    found.push({ index, length, date: toDate(Number(year), Number(month), Number(day)) });
  }
  for (const { 0: { length }, 1: year, 2: month, 3: day, index } of line.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) {
    found.push({ index, length, date: toDate(Number(year), Number(month), Number(day)) });
  }
  for (const { 0: { length }, 1: day, 2: name, 3: year, index } of line.matchAll(/(?<!\d)(\d{1,2})(?:er|st|nd|rd|th)? ([a-z]{3,9})\.? (\d{4})(?!\d)/gi)) {
    found.push({ index, length, date: toDate(Number(year), getMonth(name), Number(day)) });
  }
  for (const { 0: { length }, 1: name, 2: day, 3: year, index } of line.matchAll(/\b([a-z]{3,9})\.? (\d{1,2}), (\d{4})(?!\d)/gi)) {
    found.push({ index, length, date: toDate(Number(year), getMonth(name), Number(day)) });
  }
  return found.filter(({ date }) => date).sort((a, b) => a.index - b.index);
}

/** The first value after a label: on its line, or on one of the next two ones when the labels are the titles of columns. */
function findAfter(lines, pattern, read, choose = (values) => values[0]) {
  for (const [row, line] of lines.entries()) {
    const label = pattern.exec(line);
    if (label) {
      const [value] = read(line.slice(label.index + label[0].length));
      if (value !== undefined) {
        return value;
      }
      const values = [1, 2].map((offset) => (read(line).length === 0 ? read(lines[row + offset] || '') : [])).find((list) => list.length > 0);
      if (values) {
        return choose(values, line, label);
      }
    }
  }
  return undefined;
}

const readAmounts = (line) => (line.replace(/\d+(?:[.,]\d+)?\s*%/g, (rate) => '_'.repeat(rate.length)).match(AMOUNT) || []).map((value) => Number(getDigits(value)) / 100);

function findAmount(lines, patterns) {
  const choose = (values, line, label) => {
    // The amount without VAT, the VAT and their sum recognise each other, whatever the other columns are
    const first = values.findIndex((value, index) => value > 0 && roundAmount(value + values[index + 1]) === values[index + 2]);
    if (first >= 0) {
      return values[first + (/h\.?\s?t\b|hors/i.test(label[0]) ? 0 : (/v\.?a/i.test(label[0]) ? 1 : 2))];
    }
    const labels = [...line.matchAll(LABELS)];
    const position = labels.findIndex(({ index, 0: text }) => index + text.length >= label.index + label[0].length);
    return labels.length === values.length && position >= 0 ? values[position] : values.at(-1);
  };
  // The totals are at the end
  const reversed = lines.map((line, index) => [line, lines[index + 1] || '', lines[index + 2] || '']).reverse();
  for (const pattern of patterns) {
    for (const group of reversed.filter(([line]) => pattern.test(line))) {
      const value = findAfter(group.map((line, index) => (index > 0 && pattern.test(line) ? '' : line)), pattern, readAmounts, choose);
      if (value !== undefined) {
        return value;
      }
    }
  }
  return undefined;
}

function findNumber(lines) {
  const isNumber = (value) => /\d/.test(value) && value.length > 1 && !/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(value);
  for (const label of NUMBERS) {
    for (const [row, line] of lines.entries()) {
      const value = new RegExp(label + ID, 'i').exec(line)?.[1].replace(/[./-]+$/, '');
      if (value && isNumber(value)) {
        return value;
      }
      if (label !== NUMBERS.at(-1) && new RegExp(label + '$', 'i').test(line)) {
        const next = new RegExp('^\\s*' + ID, 'i').exec(lines[row + 1] || '')?.[1];
        if (next && isNumber(next)) {
          return next;
        }
      }
    }
  }
  return undefined;
}

function findSiren(text, own) {
  const labelled = [...text.matchAll(/\b(?:siret|siren|r\.?c\.?s)\b[^\d\n]{0,40}(\d{3}[ .]?\d{3}[ .]?\d{3})/gi)].map(({ 1: value }) => getDigits(value));
  const vats = [...text.matchAll(/\bFR ?(\d{2}) ?(\d{3} ?\d{3} ?\d{3})(?!\d)/g)].map(({ 1: key, 2: value }) => ({ key, siren: getDigits(value) })).filter(({ key, siren }) => getVatNumber(siren) === 'FR' + key + siren).map(({ siren }) => siren);
  return [...labelled, ...vats].find((siren) => isSiren(siren) && siren !== own);
}

function findSupplier(lines, names) {
  const kept = lines.map((line) => ({ line, simple: plain(line) })).filter(({ simple }) => !names.some((name) => simple.toLowerCase().includes(name)) && !/coproprietaires|\bsdc\b/i.test(simple));
  const company = kept.find(({ line }) => COMPANY.test(line) && !/\b(?:client|destinataire)/i.test(line));
  const line = company?.line ?? kept.slice(0, 12).find(({ simple }) => /[a-z]{3}/i.test(simple) && !NOTNAME.test(simple))?.line;
  // What follows the name on the same line
  return line?.split(/\s+[-–—|]\s+|\s{3,}|,|\s+(?=au capital|capital|siret|siren|rcs|r\.c\.s|t[ée]l\b|tva\b|facture\b)/i)[0].trim();
}

function findIban(text) {
  for (const { index } of text.matchAll(/\b[A-Z]{2}\d{2}(?= ?[A-Z0-9]{4})/g)) {
    // The length depends on the country: the check number says when it is complete
    const value = cleanIban(text.slice(index, index + 45).split('\n')[0]).replace(/[^A-Z0-9].*$/, '');
    for (let length = value.length; length >= 15; --length) {
      if (isIban(value.slice(0, length))) {
        return value.slice(0, length);
      }
    }
  }
  return undefined;
}

/** @param {object} own { names, siren, ibans } */
export function readText(content, own = {}) {
  const lines = content.slice(0, 60000).replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ').normalize('NFC').split(/\r?\n/).map((line) => line.trim().slice(0, 400)).filter(Boolean);
  const simple = lines.map(plain);
  const text = simple.join('\n');
  const total = findAmount(simple, TOTALS);
  const net = findAmount(simple, NETS);
  let vat = findAmount(simple, VATS);
  if (net <= total && total - net <= 0.21 * net) {
    vat = total - net;
  } else if (/\b293\s?B\b/i.test(text)) {
    vat = 0;
  } else if (!(vat <= 0.17 * total)) {
    vat = undefined;
  }
  const readDates = (line) => findDates(line).map(({ date }) => date);
  const duedate = findAfter(simple, DUE, readDates, (values) => values.at(-1));
  // The words of the due date would be read as the ones of the invoice
  const others = simple.map((line) => line.replace(new RegExp('(?:date\\s+d\\W?\\s?)?(?:' + DUE.source + ').*$', 'i'), ''));
  let date;
  for (const pattern of ISSUED) {
    date ??= findAfter(others, pattern, readDates);
  }
  date ??= others.flatMap(readDates).find((value) => value <= new Date());
  return cleanFields({
    supplier: findSupplier(lines, (own.names || []).map((name) => plain(name).toLowerCase()).filter(Boolean)), siren: findSiren(text, own.siren), number: findNumber(simple), date, duedate, vat, total, iban: findIban(text),
    credit: /\bfacture\s+d\W?\s?avoir\b|^\s*avoir\b|\bavoir\s+n\s*[°ºo]|\bcredit\s+note\b|\bnote\s+de\s+credit\b/im.test(text)
  }, own);
}
