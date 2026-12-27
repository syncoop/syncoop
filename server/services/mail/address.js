import { RuleError } from '../errors.js';

/** Name of the country, as the providers expect it. */
export const getCountry = (code) => new Intl.DisplayNames(['en'], { type: 'region' }).of(code || 'FR');

/** Cut a text between its words, in lines of a given length. */
export function toLines(text, length, count) {
  const lines = [];
  for (const word of String(text ?? '').split(/\s+/).filter(Boolean)) {
    if (lines.length > 0 && (lines.at(-1) + ' ' + word).length <= length) {
      lines[lines.length - 1] += ' ' + word;
    } else {
      lines.push(word);
    }
  }
  if (lines.length > count || lines.some((line) => line.length > length)) {
    throw new RuleError('mail_address_long', 'The address is too long for this provider.');
  }
  return lines;
}

export const getName = ({ company, firstname, lastname }) => company || [firstname, lastname].filter(Boolean).join(' ');
