import jwt from 'jsonwebtoken';
import config from '../config.js';
import { roundAmount } from './AccountingService.js';
import { cleanIban, parseDate } from './bankformats.js';
import { RuleError } from './errors.js';

/**
 * Read the bank accounts through Enable Banking (https://enablebanking.com/docs/api/latest/). In Europe only a licensed company can do it
 * (payment services directive). Another provider only has to offer the same functions.
 */
const API = 'https://api.enablebanking.com';
const TIMEOUT = 30000;
const MAX_DAYS = 180; // Longest agreement accepted by the banks
const MAX_PAGES = 100;
// The user has to connect the bank again
const ENDED = ['EXPIRED_SESSION', 'CLOSED_SESSION', 'REVOKED_SESSION', 'WRONG_SESSION_STATUS'];

export const isEnabled = () => !!(config.bankSync.application && config.bankSync.key);

function getToken() {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 600 }, config.bankSync.key, { algorithm: 'RS256', keyid: config.bankSync.application });
}

async function call(method, path, body = undefined) {
  if (!isEnabled()) {
    throw new RuleError('bank_sync_off', 'The connection with the banks is not configured.');
  }
  const response = await fetch(API + path, {
    method, signal: AbortSignal.timeout(TIMEOUT), headers: { Authorization: 'Bearer ' + getToken(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) })
  }).catch((error) => {
    throw Object.assign(new RuleError('bank_sync_failed', 'The provider does not answer.'), { cause: error });
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = String(data.error ?? response.status);
    throw Object.assign(new RuleError(ENDED.includes(reason) ? 'bank_sync_ended' : 'bank_sync_failed', 'The provider refused the request: ' + reason), { details: { reason } });
  }
  return data;
}

export const getBanks = async () => (await call('GET', '/aspsps?' + new URLSearchParams({ country: config.bankSync.country }))).aspsps.map(({ name, country, logo }) => ({ name, country, logo }));

/** Address of the bank where the user gives their agreement. */
export async function connect({ bank, state, language }) {
  const until = new Date(Date.now() + (MAX_DAYS - 1) * 86400000);
  const { url } = await call('POST', '/auth', {
    access: { valid_until: until.toISOString() }, aspsp: { name: bank, country: config.bankSync.country }, state, redirect_url: config.websiteRoot + '/bank/callback', psu_type: 'business', language: language === 'fr' ? 'fr' : 'en'
  });
  if (!/^https:\/\//.test(url)) {
    throw new RuleError('bank_sync_failed', 'The provider gave no address.');
  }
  return url;
}

/** With the code given by the bank once the user agreed. */
export async function open(code) {
  const { session_id: session, accounts = [], aspsp, access } = await call('POST', '/sessions', { code });
  return {
    session, bank: aspsp?.name, validuntil: new Date(access.valid_until),
    accounts: accounts.map(({ uid, identification_hash: hash, account_id: account, name, currency }) => ({ account: uid, hash, iban: cleanIban(account?.iban), name, currency }))
  };
}

export const close = (session) => call('DELETE', '/sessions/' + encodeURIComponent(session));

export async function getTransactions(account, from) {
  const result = [];
  let next;
  for (let page = 0; page < MAX_PAGES; ++page) {
    const query = new URLSearchParams({ date_from: from.toISOString().slice(0, 10), transaction_status: 'BOOK', ...(next && { continuation_key: next }) });
    const { transactions = [], continuation_key: following } = await call('GET', '/accounts/' + encodeURIComponent(account) + '/transactions?' + query);
    for (const item of transactions) {
      const date = parseDate(item.booking_date ?? item.value_date);
      const amount = roundAmount(Math.abs(Number(item.transaction_amount?.amount)) * (item.credit_debit_indicator === 'DBIT' ? -1 : 1));
      if (item.status !== 'PDNG' && date && amount) {
        const party = amount > 0 ? item.debtor : item.creditor;
        const partyaccount = amount > 0 ? item.debtor_account : item.creditor_account;
        const texts = [party?.name, ...(item.remittance_information || [])].map((value) => String(value ?? '').trim()).filter(Boolean);
        result.push({
          id: item.entry_reference || undefined, date, valuedate: parseDate(item.value_date), amount, label: [...new Set(texts)].join(' ') || '?', counterparty: party?.name || '',
          iban: cleanIban(partyaccount?.iban), reference: String(item.reference_number ?? '')
        });
      }
    }
    if (!following) {
      return result;
    }
    next = following;
  }
  return result;
}

/** Balance of the booked transactions, when the bank gives it. */
export async function getBalance(account) {
  const { balances = [] } = await call('GET', '/accounts/' + encodeURIComponent(account) + '/balances');
  const found = ['CLBD', 'ITBD', 'CLAV'].map((type) => balances.find((balance) => balance.balance_type === type)).find(Boolean);
  const value = Number(found?.balance_amount?.amount);
  return found && Number.isFinite(value) ? { balance: roundAmount(value), balancedate: parseDate(found.reference_date) || new Date() } : undefined;
}
