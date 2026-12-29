import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PERIOD = 30;
const DIGITS = 6;
const RECOVERY_CODES = 10;

export function toBase32(bytes) {
  const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{1,5}/g).map((part) => ALPHABET[parseInt(part.padEnd(5, '0'), 2)]).join('');
}

export function fromBase32(text) {
  const bits = [...text].map((letter) => ALPHABET.indexOf(letter).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) || []).map((part) => parseInt(part, 2)));
}

export const createSecret = () => toBase32(randomBytes(20));

/** Code of a period, as in RFC 6238: the one of the usual authenticator applications. */
export function getCode(secret, counter) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hash = createHmac('sha1', fromBase32(secret)).update(message).digest();
  const value = hash.readUInt32BE(hash.at(-1) & 0xf) & 0x7fffffff;
  return String(value % 10 ** DIGITS).padStart(DIGITS, '0');
}

export const getCounter = (date = new Date()) => Math.floor(date.getTime() / 1000 / PERIOD);

const isEqual = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Period of the code, or undefined when it is wrong. One period of delay is accepted, and each code only once: after the `last` one. */
export function verifyCode(secret, code, last = 0, date = new Date()) {
  const current = getCounter(date);
  return [current, current - 1, current + 1].find((counter) => counter > last && isEqual(getCode(secret, counter), code));
}

/** Address read by the applications, usually from a QR code. */
export function getUri(secret, account, issuer = 'Syncoop') {
  const params = new URLSearchParams({ secret, issuer, digits: DIGITS, period: PERIOD });
  // Optional FreeOTP extension for authenticators that support custom icons.
  if (issuer === 'Syncoop') params.set('image', 'https://syncoop.org/icon-192.png');
  return 'otpauth://totp/' + encodeURIComponent(issuer + ':' + account) + '?' + params;
}

/** Codes to use without the phone, each one once. */
export const createRecoveryCodes = () => Array.from({ length: RECOVERY_CODES }, () => randomBytes(5).toString('hex').replace(/^(.{5})/, '$1-'));

export const normalizeCode = (code) => String(code ?? '').toLowerCase().replace(/[^0-9a-f]/g, '');

/** They are random, so a simple hash is enough to not keep them. */
export const hashRecoveryCode = (code) => createHash('sha256').update(normalizeCode(code)).digest('hex');
