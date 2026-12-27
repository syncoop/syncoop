import { roundAmount } from '../../services/AccountingService.js';
import { cleanIban, isIban } from '../../services/bankformats.js';
import { RuleError } from '../../services/errors.js';
import { getToday } from '../../services/scirules.js';
import { DOMAINS, FIELDS, checkCompany, createClient, isRefused } from '../qonto/api.js';

const service = { id: 'qontobank', domains: DOMAINS };
const { readAll, getOrganisation } = createClient(service.id);
/** What tells about the other side of a transaction depends on its kind. */
const DETAILS = ['transfer', 'income', 'swift_income', 'direct_debit', 'direct_debit_collection'];

const readBank = (promise) => promise.catch((error) => {
  throw Object.assign(new RuleError(isRefused(error) ? 'bank_key' : 'bank_sync_failed', error.message), { cause: error, details: error.details });
});

export function readTransaction(item) {
  const { id, settled_at: settled, emitted_at: emitted, amount, side, label, reference, clean_counterparty_name: name } = item;
  const details = DETAILS.map((key) => item[key]).find(Boolean);
  const texts = [label, reference].map((value) => String(value ?? '').trim()).filter(Boolean);
  const number = cleanIban(details?.counterparty_account_number);
  return {
    id, date: getToday(settled), valuedate: getToday(emitted || settled), amount: roundAmount(Math.abs(Number(amount)) * (side === 'debit' ? -1 : 1)), label: [...new Set(texts)].join(' ') || '?', counterparty: String(name || label || ''),
    iban: isIban(number) ? number : undefined, reference: String(reference ?? '')
  };
}

const getAccounts = async (credentials) => ((await readBank(getOrganisation(credentials))).bank_accounts || [])
  // The number is hidden until the bank has checked the company
  .filter(({ status, currency, iban }) => status !== 'closed' && currency === 'EUR' && isIban(cleanIban(iban)))
  .map(({ id, iban, name, balance }) => ({ account: id, iban: cleanIban(iban), name, balance }));

export default {
  ...service,
  kind: 'bankaccount',
  data: ['bank'],
  name: 'Qonto',
  website: 'https://qonto.com/fr',
  fields: FIELDS,
  shares: { kind: 'einvoice', id: 'qonto' },
  isTest: () => false,
  async check(credentials, siren) {
    checkCompany(await getOrganisation(credentials), siren);
    return { test: false };
  },
  getAccounts,
  async getTransactions(credentials, account, from) {
    const list = await readBank(readAll(credentials, '/transactions', [['bank_account_id', account], ['settled_at_from', from.toISOString()], ['sort_by', 'settled_at:asc']], 'transactions'));
    return list.filter(({ settled_at: settled, amount }) => settled && Number(amount)).map(readTransaction);
  },
  async getBalance(credentials, account) {
    const found = (await getAccounts(credentials)).find((item) => item.account === account);
    return Number.isFinite(found?.balance) ? { balance: roundAmount(found.balance), balancedate: getToday() } : undefined;
  }
};
