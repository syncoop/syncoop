import { RuleError } from '../errors.js';

const TIMEOUT = 60000;
const MAX_BYTES = 30 * 1024 * 1024;

/** The reason given by the provider is shown to the user, who has the account. */
export const refuse = (reason, details = undefined) => Object.assign(new RuleError('mail_provider', 'The provider refused the request: ' + String(reason ?? '?').slice(0, 300)), { details: { reason: String(reason ?? '?').slice(0, 300) }, ...details });

export async function request(url, options = {}) {
  return fetch(url, { redirect: 'error', ...options, signal: AbortSignal.timeout(TIMEOUT) }).catch((error) => {
    // Nobody knows whether the provider received it
    throw Object.assign(new RuleError('mail_unreachable', 'The provider does not answer.'), { cause: error, uncertain: true });
  });
}

export const isHost = (url, domains) => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && domains.some((domain) => hostname === domain || hostname.endsWith('.' + domain));
  } catch {
    return false;
  }
};

/** Read a proof from an address given by the provider, only if it is one of its own ones. */
export async function download(url, domains, headers = {}) {
  if (!isHost(url, domains)) {
    throw refuse('address of the proof');
  }
  const response = await request(url, { headers });
  if (!response.ok) {
    throw refuse(response.status);
  }
  const content = Buffer.from(await response.arrayBuffer());
  if (content.length > MAX_BYTES || content.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw refuse('the proof is not a PDF');
  }
  return content;
}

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
