import { createPrivateKey } from 'node:crypto';
import jwt from 'jsonwebtoken';
import config from '../../config.js';
import { roundAmount } from '../../services/AccountingService.js';
import { cleanIban, parseDate } from '../../services/bankformats.js';
import { RuleError } from '../../services/errors.js';
import { createHttp } from '../http.js';
import { getSettings } from '../settings.js';

/**
 * Read the bank accounts through Enable Banking (https://enablebanking.com/docs/api/latest/). In Europe only a licensed company can do it
 * (payment services directive).
 */
const API = 'https://api.enablebanking.com';
const service = { id: 'enablebanking', domains: ['enablebanking.com'], operator: true };
const { request } = createHttp(service);
const TIMEOUT = 30000;
const MAX_DAYS = 180; // Longest agreement accepted by the banks
const MAX_PAGES = 100;
// The user has to connect the bank again
const ENDED = ['EXPIRED_SESSION', 'CLOSED_SESSION', 'REVOKED_SESSION', 'WRONG_SESSION_STATUS'];

function getToken({ application, key }) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 600 }, key, { algorithm: 'RS256', keyid: application });
}

async function call(method, path, body = undefined, settings = getSettings(service.id)) {
  if (!settings.application || !settings.key) {
    throw new RuleError('bank_sync_off', 'The connection with the banks is not configured.');
  }
  const response = await request(API + path, {
    method, timeout: TIMEOUT, headers: { Authorization: 'Bearer ' + getToken(settings), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) })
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

const getBanks = async (settings = getSettings(service.id)) => (await call('GET', '/aspsps?' + new URLSearchParams({ country: settings.country }), undefined, settings)).aspsps.map(({ name, country, logo }) => ({ name, country, logo }));

/** Address of the bank where the user gives their agreement. */
async function connect({ bank, state, language }) {
  const until = new Date(Date.now() + (MAX_DAYS - 1) * 86400000);
  const { url } = await call('POST', '/auth', {
    access: { valid_until: until.toISOString() }, aspsp: { name: bank, country: getSettings(service.id).country }, state, redirect_url: config.websiteRoot + '/bank/callback', psu_type: 'business', language: language === 'fr' ? 'fr' : 'en'
  });
  if (!/^https:\/\//.test(url)) {
    throw new RuleError('bank_sync_failed', 'The provider gave no address.');
  }
  return url;
}

/** With the code given by the bank once the user agreed. */
async function open(code) {
  const { session_id: session, accounts = [], aspsp, access } = await call('POST', '/sessions', { code });
  return {
    session, bank: aspsp?.name, validuntil: new Date(access.valid_until),
    accounts: accounts.map(({ uid, identification_hash: hash, account_id: account, name, currency }) => ({ account: uid, hash, iban: cleanIban(account?.iban), name, currency }))
  };
}

const close = (session) => call('DELETE', '/sessions/' + encodeURIComponent(session));

async function getTransactions(account, from) {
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
async function getBalance(account) {
  const { balances = [] } = await call('GET', '/accounts/' + encodeURIComponent(account) + '/balances');
  const found = ['CLBD', 'ITBD', 'CLAV'].map((type) => balances.find((balance) => balance.balance_type === type)).find(Boolean);
  const value = Number(found?.balance_amount?.amount);
  return found && Number.isFinite(value) ? { balance: roundAmount(value), balancedate: parseDate(found.reference_date) || new Date() } : undefined;
}

export default {
  ...service,
  kind: 'bank',
  name: 'Enable Banking',
  website: 'https://enablebanking.com',
  data: ['bank'],
  settings: [{ key: 'application' }, { key: 'key', type: 'textarea', secret: true, max: 10000 }, { key: 'country', value: 'FR', pattern: /^[A-Z]{2}$/ }],
  isDefault: ({ bankSync }) => !!(bankSync.application && bankSync.key),
  fromServer: ({ bankSync }) => bankSync,
  async checkSettings(settings) {
    try {
      createPrivateKey(settings.key);
    } catch {
      throw Object.assign(new RuleError('module_refused', 'The private key is not valid.'), { details: { reason: 'PEM' } });
    }
    await getBanks(settings);
  },
  getBanks, connect, open, close, getTransactions, getBalance
};
