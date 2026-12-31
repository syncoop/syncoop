import { createHash, randomBytes } from 'node:crypto';
import { id } from '../db/connection.js';
import * as accountingentries from '../db/accountingentries.js';
import * as condominiums from '../db/condominiums.js';
import { bankaccounts, connections, rules, statements, transactions } from '../db/bank.js';
import * as sci from '../db/sci.js';
import { roundAmount } from './AccountingService.js';
import { Connectors } from './connectors.js';
import { cleanIban, isIban, normalize, readStatement } from './bankformats.js';
import { prepareBic } from './bic.js';
import { isPDF, readStatementPDF } from './bankpdf.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { holdingKey, getPeople, isCurrentOwner } from './owners.js';
import { change } from './lock.js';
import { CATEGORIES } from './scichart.js';
import { addDays, getToday, toDay } from './scirules.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
// A payment is not in the books on the same day as in the bank: days before and after
const AROUND = 10;
const WAITING = 120; // An invoice or a check can wait longer
const OVERLAP = 14; // Days read again, as a bank can add some late
const FIRST_DAYS = 90; // Read by the first synchronization
const NOTICE_DAYS = 7;
const ENDED = ['bank_sync_ended', 'bank_key']; // Somebody has to connect the bank again
const MONTHS = /\b(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|janv|fevr|avr|juil|sept|oct|nov|dec)\b/g;

/** What stays the same every month in a label, with the direction of the money. */
export const getRuleKey = ({ label, amount }) => {
  const words = normalize(label).replace(MONTHS, ' ').split(' ').filter((word) => word.length > 1 && !/\d/.test(word));
  return words.length === 0 ? undefined : (amount > 0 ? '+ ' : '- ') + words.slice(0, 8).join(' ');
};
/** Every word of the name is in the label. */
const hasName = (words, name) => {
  const parts = normalize(name).split(' ').filter((part) => part.length > 1);
  return parts.length > 0 && parts.every((part) => words.has(part));
};

/**
 * The bank accounts: their transactions come from a file or from the bank itself, then each one is matched with the books. Something is
 * suggested when it is possible, and nothing is recorded without the user.
 */
export default class BankService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.connectors = new Connectors('bankaccount', container);
  }

  /* ---- Accounts ---- */

  /** The current account always exists. */
  async getAccounts(condo) {
    const accounts = await bankaccounts.getAll(condo._id);
    if (accounts.length > 0) {
      return accounts;
    }
    return change(condo._id, async () => {
      const known = await bankaccounts.getAll(condo._id);
      if (known.length === 0) {
        const number = await this.container.get('accounting').findAccountingNumberCondoChild(condo.region, 'financial', '512', condo._id);
        known.push(await bankaccounts.create({ condo: condo._id, label: number.label, number: number._id }));
      }
      return known;
    });
  }

  async getAccount(condo, accountid) {
    const account = (await this.getAccounts(condo)).find(({ _id }) => isSame(_id, accountid));
    if (!account) {
      throw new InvalidRequestError('Unknown bank account.');
    }
    return account;
  }

  async getOverview(condo) {
    const accounts = await this.getAccounts(condo);
    await this.refresh(condo);
    return Promise.all(accounts.map(async ({ sync: connection, ...account }, index) => {
      const [last] = await statements.getAll(condo._id, { account: account._id }, { date: -1 });
      const [latest] = await transactions.collection.find({ account: account._id }, { sort: { date: -1 }, limit: 1 });
      return {
        ...account, main: index === 0, books: await this.getBookBalance(condo, account), bank: last && { date: last.date, balance: last.balance }, latest: latest?.date,
        waiting: await transactions.count(condo._id, { account: account._id, state: 'new' }),
        ...(connection && { sync: { provider: connection.provider, bank: connection.bank, validuntil: connection.validuntil, last: connection.last, error: connection.error } })
      };
    }));
  }

  prepareIban(value) {
    const iban = cleanIban(value);
    if (iban && !isIban(iban)) {
      throw new RuleError('iban', 'The IBAN is not valid.');
    }
    return iban;
  }

  /** Another account of a condominium, such as the one of the works fund. */
  createAccount(condo, { label, iban, bic }) {
    if (condo.type === 'sci') {
      throw new RuleError('bank_single', 'An SCI has only one bank account here.');
    }
    const value = this.prepareIban(iban);
    const code = prepareBic(bic);
    return change(condo._id, async () => {
      const accounts = await this.getAccounts(condo);
      const accounting = this.container.get('accounting');
      const parent = await accounting.findAccountingNumber(condo.region, 'financial', '512');
      const numbers = await accounting.getAllAccountingNumbers(condo.region, 'financial', parent._id, condo._id);
      const free = numbers.find(({ _id }) => !accounts.some(({ number }) => isSame(number, _id)));
      const next = Math.max(...numbers.map(({ code }) => Number(code.split('-')[1]) || 0)) + 1;
      const number = free || await accounting.createAccountingNumber({
        label: String(label ?? '').trim() || parent.label, region: condo.region, nclass: 'financial', code: '512-' + String(next).padStart(2, '0'), parent: parent._id
      }, condo._id);
      return bankaccounts.create({ condo: condo._id, label: String(label ?? '').trim() || number.label, number: number._id, iban: value, bic: value && code });
    });
  }

  async updateAccount(condo, accountid, { label, iban, bic }) {
    const account = await this.getAccount(condo, accountid);
    const value = this.prepareIban(iban);
    const code = bic === undefined && value === account.iban ? account.bic : prepareBic(bic);
    return bankaccounts.update(condo._id, account._id, { ...account, label, iban: value, bic: value && code });
  }

  async removeAccount(condo, accountid) {
    const accounts = await this.getAccounts(condo);
    const account = await this.getAccount(condo, accountid);
    if (isSame(accounts[0]._id, accountid) || await transactions.count(condo._id, { account: account._id }) > 0) {
      throw new RuleError('bank_used', 'The current account, or an account with transactions, cannot be removed.');
    }
    await this.disconnect(condo, accountid);
    return bankaccounts.remove(condo._id, { _id: account._id });
  }

  /* ---- Import ---- */

  async importFile(condo, accountid, buffer) {
    const account = await this.getAccount(condo, accountid);
    const { format, iban, balance, balancedate, transactions: list } = isPDF(buffer) ? await readStatementPDF(buffer, account.iban) : readStatement(buffer);
    if (iban && account.iban && iban !== account.iban) {
      throw new RuleError('bank_other', 'The file is about another bank account.');
    }
    if (list.length === 0 && balance === undefined) {
      throw new RuleError('bank_empty', 'The file has no transaction.');
    }
    return this.record(condo, account, format, list, { balance, balancedate, iban });
  }

  /**
   * A file can overlap the previous ones: the same transactions are known by their date, amount and label, and by their rank when there are
   * several of them. From another source the label can be different: they are the same if the date and the amount are.
   */
  record(condo, account, source, list, { balance, balancedate, iban } = {}) {
    return change(condo._id, async () => {
      const first = Math.min(...(await this.container.get('accounting').getAllExercises(condo._id, ['draft', 'opened'])).map(({ fromdate }) => toDay(fromdate).getTime()));
      const kept = list.filter(({ date }) => date.getTime() >= first && date <= addDays(new Date(), 1));
      const dates = kept.map(({ date }) => date.getTime());
      const known = kept.length === 0 ? [] : await transactions.getAll(condo._id, { account: account._id, date: { $gte: new Date(Math.min(...dates)), $lte: new Date(Math.max(...dates)) } });
      const fingerprints = new Set(known.map(({ fingerprint }) => fingerprint));
      const ranks = new Map();
      const news = [];
      for (const { id: reference, ...item } of kept) {
        const key = [item.date.toISOString().slice(0, 10), item.amount, normalize(item.label)].join('|');
        ranks.set(key, (ranks.get(key) || 0) + 1);
        news.push({ ...item, fingerprint: createHash('sha256').update(reference ? 'id|' + reference : key + '|' + ranks.get(key)).digest('hex') });
      }
      const others = known.filter((item) => (item.source === 'sync') !== (source === 'sync') || (item.source !== source && item.source !== 'sync'));
      let created = 0;
      for (const item of news) {
        if (fingerprints.has(item.fingerprint)) {
          continue;
        }
        const same = others.findIndex((other) => other.date.getTime() === item.date.getTime() && other.amount === item.amount);
        if (same >= 0) {
          others.splice(same, 1);
          continue;
        }
        fingerprints.add(item.fingerprint);
        await transactions.create({ ...item, label: item.label.slice(0, 1000), counterparty: item.counterparty?.slice(0, 200), reference: item.reference?.slice(0, 200), condo: condo._id, account: account._id, source, state: 'new' });
        ++created;
      }
      if (balance !== undefined && balancedate) {
        await statements.remove(condo._id, { account: account._id, date: toDay(balancedate) });
        await statements.create({ condo: condo._id, account: account._id, date: toDay(balancedate), balance });
      }
      if (iban && !account.iban) {
        await bankaccounts.set(condo._id, account._id, { iban });
      }
      this.logger.info(created + ' bank transactions added to condominium #' + condo._id);
      return { created, known: kept.length - created, old: list.length - kept.length };
    });
  }

  /* ---- Synchronization ---- */

  getReader() {
    return this.container.get('module').getFirst('bank');
  }

  /** Before reading something new. */
  async checkReader() {
    const reader = await this.getReader();
    if (!reader) {
      throw new RuleError('bank_sync_off', 'The connection with the banks is not configured.');
    }
    return reader;
  }

  /** Also when the reading is off: the agreement of the user must not stay open. */
  async close(session) {
    if (!session) {
      return;
    }
    const [found] = await this.container.get('module').getConfigured('bank');
    await found?.close(session).catch((error) => this.logger.error(error));
  }

  async getSync(condo) {
    return { enabled: !!await this.getReader(), allowed: await this.container.get('plan').isActive(condo), keys: (await this.connectors.getAll(condo._id)).map(({ provider, name, connected, broken, off }) => ({ provider, name, usable: !!connected && !broken && !off })) };
  }

  /** What each account is in the bank: the one with the same IBAN. When only one is left on both sides, the IBAN is not needed. */
  matchAccounts(accounts, found) {
    const pairs = accounts.map((account) => [account, found.find(({ iban }) => iban === account.iban)]).filter(([, item]) => item);
    const blank = accounts.filter(({ iban }) => !iban);
    const free = found.filter(({ iban }) => !accounts.some((account) => account.iban === iban));
    return blank.length === 1 && free.length === 1 ? [...pairs, [blank[0], free[0]]] : pairs;
  }

  /**
   * Key given by the bank to its customer, such as Qonto: it needs neither the reader of the operator nor its plan. The accounts of this bank are then read, and nothing
   * is stored when there is none.
   */
  async saveKey(condo, provider, values) {
    const credentials = await this.connectors.check(condo._id, provider, values, condo.type === 'sci' ? condo.company.siren : condo.siren);
    if (!credentials) {
      return null;
    }
    const { name, getAccounts } = this.container.get('module').find('bankaccount', provider);
    const accounts = await this.getAccounts(condo);
    const pairs = this.matchAccounts(accounts, await getAccounts(credentials));
    if (pairs.length === 0) {
      throw new RuleError(accounts.every(({ iban }) => iban) ? 'bank_other' : 'bank_iban', 'The IBAN of the account is not in the ones of this bank.');
    }
    await this.connectors.store(condo._id, provider, credentials);
    for (const { _id } of accounts.filter(({ _id, sync }) => sync?.provider === provider && !pairs.some(([account]) => isSame(account._id, _id)))) {
      await bankaccounts.unset(condo._id, _id, 'sync');
    }
    for (const [account, found] of pairs) {
      await this.attach(condo, account, found, { provider, bank: name });
      // It stays connected: the error is shown with the account
      await this.synchronize(condo, account._id).catch((error) => this.logger.error(error));
    }
    return { saved: true, linked: pairs.length };
  }

  async removeKey(condo, provider) {
    for (const { _id } of await bankaccounts.getAll(condo._id, { 'sync.provider': String(provider) })) {
      await bankaccounts.unset(condo._id, _id, 'sync');
    }
    return this.connectors.remove(condo._id, provider);
  }

  /** The account is now read this way: a previous agreement ends. */
  async attach(condo, account, { iban, account: number }, connection) {
    await this.close(account.sync?.session);
    await bankaccounts.set(condo._id, account._id, { ...(iban && { iban }), sync: { ...connection, account: number } });
  }

  /** How to read an account: with the key of its own bank, or else with the reader of this server, which the operator pays. */
  async getSource(condo, { sync: { provider } }) {
    if (!provider) {
      await this.container.get('plan').check(condo);
      return this.checkReader();
    }
    const { getTransactions, getBalance } = await this.container.get('module').check('bankaccount', provider);
    const credentials = await this.connectors.getCredentials(condo._id, provider);
    return { getTransactions: (...values) => getTransactions(credentials, ...values), getBalance: (...values) => getBalance(credentials, ...values) };
  }

  async getBanks() {
    return (await this.checkReader()).getBanks();
  }

  /** Where the user gives the agreement of the bank. They come back with the state, which is only valid once. */
  async connect(condo, accountid, { bank, provider }, user) {
    if (provider) {
      return this.connectKey(condo, accountid, String(provider));
    }
    await this.container.get('plan').check(condo);
    const account = await this.getAccount(condo, accountid);
    const state = condo._id + '.' + randomBytes(24).toString('base64url');
    const url = await (await this.checkReader()).connect({ bank: String(bank ?? ''), state, language: user.language });
    await connections.create({ condo: condo._id, account: account._id, user: id(user._id.toString()), state });
    return { url };
  }

  /** Another account of a bank whose key is already there. */
  async connectKey(condo, accountid, provider) {
    const { getAccounts, name } = await this.container.get('module').check('bankaccount', provider);
    const account = await this.getAccount(condo, accountid);
    const pairs = this.matchAccounts(await this.getAccounts(condo), await getAccounts(await this.connectors.getCredentials(condo._id, provider)));
    const [, found] = pairs.find(([item]) => isSame(item._id, account._id)) || [];
    if (!found) {
      throw new RuleError(account.iban ? 'bank_other' : 'bank_iban', 'The IBAN of the account is not in the ones of this bank.');
    }
    await this.attach(condo, account, found, { provider, bank: name });
    return this.synchronize(condo, account._id);
  }

  async finishConnection(condo, { state, code }, user) {
    const [connection] = await connections.getAll(condo._id, { state: String(state ?? ''), user: id(user._id.toString()) });
    if (!connection || !code) {
      throw new RuleError('bank_state', 'The connection expired: start again.');
    }
    await connections.remove(condo._id, { _id: connection._id });
    const account = await this.getAccount(condo, connection.account);
    const { session, bank, validuntil, accounts } = await (await this.checkReader()).open(String(code));
    // Nothing is read from the other accounts of the user
    const found = account.iban ? accounts.find(({ iban }) => iban === account.iban) : (accounts.length === 1 ? accounts[0] : undefined);
    if (!found) {
      await this.close(session);
      throw new RuleError(account.iban ? 'bank_other' : 'bank_iban', 'The IBAN of the account is not in the ones of this bank.');
    }
    await this.attach(condo, account, found, { session, hash: found.hash ?? '', bank: bank ?? '', validuntil });
    return this.synchronize(condo, account._id);
  }

  async disconnect(condo, accountid) {
    const account = await this.getAccount(condo, accountid);
    if (account.sync) {
      await this.close(account.sync.session);
      await bankaccounts.unset(condo._id, account._id, 'sync');
      const { provider } = account.sync;
      // A key which is not used anymore is not kept
      if (provider && await bankaccounts.count(condo._id, { 'sync.provider': provider }) === 0) {
        await this.connectors.remove(condo._id, provider);
      }
    }
    return { matched: 1 };
  }

  /** The consents given to the banks end with the condominium. */
  async disconnectAll(condoid) {
    for (const { sync: { session } } of await bankaccounts.getAll(condoid, { sync: { $exists: true } })) {
      await this.close(session);
    }
  }

  async synchronize(condo, accountid) {
    const account = await this.getAccount(condo, accountid);
    if (!account.sync) {
      throw new RuleError('bank_sync_ended', 'The account is not connected.');
    }
    const from = account.sync.last ? addDays(account.sync.last, -OVERLAP) : addDays(new Date(), -FIRST_DAYS);
    const reader = await this.getSource(condo, account);
    try {
      const list = await reader.getTransactions(account.sync.account, from);
      const balance = await reader.getBalance(account.sync.account).catch((error) => this.logger.error(error));
      const result = await this.record(condo, account, 'sync', list, balance || {});
      await bankaccounts.set(condo._id, account._id, { 'sync.last': new Date() });
      await bankaccounts.unset(condo._id, account._id, 'sync.error');
      if (account.sync.provider) {
        await bankaccounts.unset(condo._id, account._id, 'sync.noticed');
      }
      return result;
    } catch (error) {
      if (error.code) {
        await bankaccounts.set(condo._id, account._id, { 'sync.error': error.code });
      }
      throw error;
    }
  }

  /** Every few hours. The managers are told when the agreement ends, or when a key is refused, only once. A refused key is tried again: it may have been replaced. */
  async synchronizeAll() {
    const reader = await this.getReader();
    const keys = (await this.container.get('module').getActive('bankaccount')).map(({ id: provider }) => provider);
    for (const account of await bankaccounts.collection.find({ sync: { $exists: true } })) {
      const condo = await condominiums.getById(account.condo);
      const { provider, error: previous, validuntil: end } = account.sync;
      if (!condo || condo.archived || previous === 'bank_sync_ended' || !(provider ? keys.includes(provider) : reader && await this.container.get('plan').isActive(condo))) {
        continue;
      }
      try {
        if (!end || end > new Date()) {
          await this.synchronize(condo, account._id);
        } else {
          await bankaccounts.set(condo._id, account._id, { 'sync.error': 'bank_sync_ended' });
        }
      } catch (error) {
        this.logger.error(error);
      }
      const { sync: { error, validuntil, noticed } = {} } = await bankaccounts.getById(condo._id, account._id) || {};
      if (!noticed && (ENDED.includes(error) || validuntil < addDays(new Date(), NOTICE_DAYS))) {
        await bankaccounts.set(condo._id, account._id, { 'sync.noticed': new Date() });
        await this.container.get('notification').pushNotificationToUsers(await this.container.get('condominium').getManagers(condo), {
          title: 'notif.bankended', description: 'notif.bankended_descr', condo: condo._id, icon: 'bank-off', category: 'other', label: account.label, route: '/condominium/' + condo._id + '/bank'
        });
      }
    }
  }

  /* ---- Matching ---- */

  /** What was canceled in the books since its match is to do again. */
  async refresh(condo) {
    const matched = await transactions.getAll(condo._id, { state: 'matched' });
    const links = matched.flatMap((item) => item.links || []);
    const alive = condo.type === 'sci'
      ? await sci.operations.getAll(condo._id, { _id: { $in: links }, state: 'confirmed' })
      : (await accountingentries.getByIds(condo._id, links)).filter(({ state, reversedby }) => state === 'confirmed' && !reversedby);
    const known = new Set(alive.map(({ _id }) => _id.toString()));
    for (const { _id, made, origin, links: all = [] } of matched.filter((item) => (item.links || []).some((link) => !known.has(link.toString())))) {
      const left = all.filter((link) => known.has(link.toString()));
      // The expense stays without its payment
      const isLeft = made === 'expense' ? await this.container.get('expense').getExpense(condo._id, origin) : ['created', 'confirmed'].includes(made) && left.length > 0;
      await this.release(condo, _id, isLeft ? { made, links: left, ...(made === 'expense' && { origin }) } : undefined);
    }
  }

  /** What a match wrote and is still in the books is in `rest`: the next choice replaces it. */
  async release(condo, transactionid, rest = undefined) {
    await transactions.collection.update({ condo: condo._id, _id: transactionid }, { $set: { state: 'new', ...(rest && { rest }) }, $unset: { links: '', made: '', origin: '', ...(!rest && { rest: '' }) } });
  }

  async getUsedLinks(condo, accountid) {
    return new Set((await transactions.getAll(condo._id, { account: accountid, state: 'matched' })).flatMap(({ links = [] }) => links.map(String)));
  }

  /** Amount of an entry on the bank account, positive when the money is received. */
  getBankAmount({ splits }, number) {
    return sum(splits.filter(({ accountnumber }) => isSame(accountnumber, number)).map(({ debit = 0, credit = 0 }) => debit - credit));
  }

  /** The entries of the bank account in the open years, without the ones which cancel each other. */
  async getEntries(condo, account) {
    const accounting = this.container.get('accounting');
    const entries = (await Promise.all((await accounting.getAllExercises(condo._id, ['draft', 'opened'])).map(({ _id }) => accounting.getAllEntriesOnExercise(condo._id, _id, account.number)))).flat();
    return entries.filter(({ state, reversal, reversedby }) => state !== 'canceled' && !reversal && !reversedby)
      .map((entry) => ({ ...entry, amount: this.getBankAmount(entry, account.number) })).filter(({ amount }) => amount !== 0);
  }

  /** Everything the suggestions need, read only once. */
  async getContext(condo, account) {
    const used = await this.getUsedLinks(condo, account._id);
    // The year of today can be new, with its own expected payments
    const dues = condo.type === 'sci' ? undefined : await this.container.get('late').getDues(condo);
    const context = {
      payout: (await this.container.get('payment').connectors.getUsable(condo._id)).filter(({ test }) => !test),
      rules: new Map((await rules.getAll(condo._id)).map(({ key, choice }) => [key, choice])),
      batches: (await this.container.get('sepa').getBatches(condo)).filter(({ state }) => state === 'created')
    };
    if (condo.type === 'sci') {
      context.items = (await sci.operations.getAll(condo._id, { state: { $ne: 'dismissed' }, opening: { $exists: false }, online: { $exists: false }, paidby: null })).filter(({ _id }) => !used.has(_id.toString()))
        .map(({ _id, date, label, amount, category, state }) => ({ _id, date, label, state, amount: amount * CATEGORIES[category].sign }));
      context.people = (await this.container.get('rental').getAll(condo._id)).map((lease) => ({
        target: lease._id, names: lease.tenants.flatMap(({ firstname, lastname }) => [firstname + ' ' + lastname, lastname]), due: lease.remaining, usual: lease.usual, own: lease.own, active: lease.active, ...(lease.aid?.direct && lease.aid.amount > 0 && { aid: lease.aid })
      }));
      return context;
    }
    context.items = (await this.getEntries(condo, account)).filter(({ _id, type }) => !used.has(_id.toString()) && type !== 'opening')
      .map(({ _id, date, label, amount, state }) => ({ _id, date, label, state, amount }));
    context.people = [];
    for (const estate of await this.container.get('condominium').getAllEstates(condo._id)) {
      const owner = (estate.owners || []).findLast(isCurrentOwner);
      // Anybody of a joint ownership can pay
      const names = [];
      for (const { user, guest } of getPeople(owner)) {
        const person = user ? await this.container.get('user').getPerson(user, condo._id) : await this.container.get('guest').getById(guest);
        const { firstname = '', lastname = '' } = person?.contact || {};
        names.push(firstname + ' ' + lastname, lastname);
      }
      context.people.push({ target: estate._id, num: estate.num, owner: holdingKey(estate) || String(estate._id), names, due: dues.get(estate._id.toString())?.due || 0, active: true });
    }
    return context;
  }

  /** The choice the user would probably make, `sure` when nothing else is likely. */
  suggest(condo, item, context) {
    const isDue = (other) => other.amount === item.amount && other.date >= addDays(item.date, other.state === 'draft' ? -WAITING : -AROUND) && other.date <= addDays(item.date, AROUND);
    const near = context.items.filter(isDue).map((other) => ({ ...other, distance: Math.abs(other.date - item.date) })).sort((a, b) => a.distance - b.distance);
    if (near.length > 0) {
      const [{ _id, label }] = near;
      return { choice: { type: 'link', links: [_id] }, label, sure: near.length === 1 };
    }
    const batch = context.batches.find(({ total, date }) => total === item.amount && item.date >= addDays(date, -3));
    if (batch) {
      return { choice: { type: 'batch', batch: batch._id }, label: batch.label, sure: true };
    }
    const payout = context.payout.find(({ name }) => [item.label, item.counterparty].join(' ').toLowerCase().includes(name.toLowerCase()));
    if (payout) {
      return { choice: { type: 'payout' }, label: payout.name, sure: payout.provider !== 'mollie' };
    }
    const type = condo.type === 'sci' ? 'lease' : 'owner';
    const rule = context.rules.get(getRuleKey(item));
    if (item.amount > 0) {
      const words = new Set(normalize([item.label, item.counterparty, item.reference].join(' ')).split(' '));
      const full = context.people.filter(({ names }) => hasName(words, names[0]) || names.some((name) => name.trim().includes(' ') && hasName(words, name)));
      const named = full.length > 0 ? full : context.people.filter(({ names }) => names.some((name) => hasName(words, name)));
      const aided = context.people.filter(({ aid, active }) => aid && active && words.has(aid.office));
      const give = (people, amounts, sure) => ({ choice: { type, parts: people.map(({ target }, index) => ({ target, amount: amounts[index] })) }, sure });
      // One payment of the housing benefit office for all its tenants, or for one of them
      if (aided.length > 0) {
        const own = aided.filter((person) => named.includes(person));
        const exact = aided.filter(({ aid }) => aid.amount === item.amount);
        if (own.length !== 1 && exact.length !== 1 && sum(aided.map(({ aid }) => aid.amount)) === item.amount) {
          return give(aided, aided.map(({ aid }) => aid.amount), true);
        }
        const [found] = [own, exact, aided].find(({ length }) => length === 1) || aided;
        return give([found], [item.amount], own.length === 1 || exact.length === 1);
      }
      if (new Set(named.map(({ owner, target }) => owner || target)).size === 1 || (named.length > 0 && type === 'lease')) {
        // One payment for several lots
        if (type === 'owner' && named.length > 1 && sum(named.map(({ due }) => due)) === item.amount) {
          return give(named.filter(({ due }) => due > 0), named.filter(({ due }) => due > 0).map(({ due }) => due), true);
        }
        const exact = named.filter(({ due, usual, own }) => [due, usual, own].includes(item.amount));
        const [found] = exact.length > 0 ? exact : [...named].sort((a, b) => Number(b.active) - Number(a.active));
        return give([found], [item.amount], exact.length === 1 || named.length === 1);
      }
      if (rule?.type === type) {
        return context.people.some(({ target }) => isSame(target, rule.target)) ? give([{ target: rule.target }], [item.amount], true) : undefined;
      }
      const exact = context.people.filter(({ due }) => due === item.amount);
      if (!rule && exact.length === 1) {
        return give(exact, [item.amount], false);
      }
    }
    return rule && rule.type !== type ? { choice: rule, sure: true } : undefined;
  }

  async getTransactions(condo, accountid, { state } = {}) {
    const account = await this.getAccount(condo, accountid);
    await this.refresh(condo);
    const list = await transactions.getAll(condo._id, { account: account._id, ...(['new', 'matched', 'ignored'].includes(state) && { state }) }, { date: -1, _id: -1 });
    const context = list.some((item) => item.state === 'new') ? await this.getContext(condo, account) : undefined;
    const claimed = new Set();
    const suggestions = new Map([...list].reverse().filter((item) => item.state === 'new').map((item) => {
      // The oldest first: the same entry is not suggested twice
      const suggestion = this.suggest(condo, item, { ...context, items: context.items.filter(({ _id }) => !claimed.has(_id.toString())) });
      suggestion?.choice.links?.forEach((link) => claimed.add(link.toString()));
      return [item._id.toString(), suggestion];
    }));
    const labels = await this.getLabels(condo, list.flatMap(({ links = [] }) => links));
    return list.map(({ fingerprint, ...item }) => ({ ...item, suggestion: suggestions.get(item._id.toString()), matches: (item.links || []).map((link) => labels.get(link.toString())).filter(Boolean) }));
  }

  async getLabels(condo, links) {
    const found = condo.type === 'sci' ? await sci.operations.getAll(condo._id, { _id: { $in: links } }) : await accountingentries.getByIds(condo._id, links);
    return new Map(found.map(({ _id, label, date }) => [_id.toString(), { _id, label, date }]));
  }

  /** What the user can choose for a transaction, besides the lists the client already has. */
  async getCandidates(condo, transactionid) {
    const item = await this.getTransaction(condo, transactionid);
    const { items } = await this.getContext(condo, await this.getAccount(condo, item.account));
    return items.filter(({ amount }) => Math.sign(amount) === Math.sign(item.amount)).sort((a, b) => Number(b.amount === item.amount) - Number(a.amount === item.amount) || Math.abs(a.date - item.date) - Math.abs(b.date - item.date)).slice(0, 50);
  }

  async getTransaction(condo, transactionid) {
    const item = await transactions.getById(condo._id, id(transactionid.toString()));
    if (!item) {
      throw new InvalidRequestError('Unknown transaction.');
    }
    return item;
  }

  match(condo, transactionid, choice) {
    return change(condo._id, async () => {
      const item = await this.getTransaction(condo, transactionid);
      if (item.state !== 'new') {
        throw new RuleError('bank_matched', 'The transaction is already done.');
      }
      const account = await this.getAccount(condo, item.account);
      const type = choice?.type;
      const handler = { link: 'link', batch: 'collect', payout: 'receivePayout', ...(condo.type === 'sci' ? { lease: 'receiveRents', operation: 'createOperation' } : { owner: 'receiveOwners', income: 'receiveIncome', expense: 'createExpense', account: 'writeAccount' }) }[type];
      if (!handler) {
        throw new InvalidRequestError('Unknown choice.');
      }
      if (item.rest) {
        const chosen = new Set((choice.links || []).map(String));
        await this.undoLinks(condo, { ...item.rest, links: item.rest.links.filter((link) => !chosen.has(link.toString())) });
        await transactions.unset(condo._id, item._id, 'rest');
      }
      const { links, made = 'created', origin, rule } = await this[handler](condo, account, item, choice);
      await transactions.set(condo._id, item._id, { state: 'matched', links, made, ...(origin && { origin }) });
      const key = rule && getRuleKey(item);
      if (key) {
        await rules.remove(condo._id, { key });
        await rules.create({ condo: condo._id, key, choice: rule });
      }
      return { matched: 1, links };
    });
  }

  /** The ones which only have one likely choice, checked again. The other ones stay. */
  async confirmAll(condo, accountid, ids) {
    const wanted = new Set((ids || []).map(String));
    let matched = 0;
    for (const { _id, suggestion } of (await this.getTransactions(condo, accountid, { state: 'new' })).filter((item) => wanted.has(item._id.toString()) && item.suggestion?.sure)) {
      try {
        await this.match(condo, _id, suggestion.choice);
        ++matched;
      } catch (error) {
        if (!error.status) {
          throw error;
        }
        this.logger.warn('Transaction #' + _id + ' is not matched: ' + error.message);
      }
    }
    return { matched, refused: wanted.size - matched };
  }

  async ignore(condo, transactionid) {
    const item = await this.getTransaction(condo, transactionid);
    if (item.state !== 'new') {
      throw new RuleError('bank_matched', 'The transaction is already done.');
    }
    return transactions.set(condo._id, item._id, { state: 'ignored' });
  }

  /** Back to the previous state of the books. What already existed there only loses its link. */
  undo(condo, transactionid) {
    return change(condo._id, async () => {
      const item = await this.getTransaction(condo, transactionid);
      await this.undoLinks(condo, item);
      await this.release(condo, item._id, item.rest);
      return { matched: 1 };
    });
  }

  async undoLinks(condo, { made, links = [], origin }) {
    const accounting = this.container.get('accounting');
    if (made === 'batch') {
      await this.container.get('sepa').cancel(condo, origin);
    } else if (condo.type === 'sci' && ['created', 'confirmed'].includes(made)) {
      const operations = this.container.get('scioperation');
      for (const link of links) {
        await (made === 'created' ? operations.remove(condo._id, link) : operations.update(condo._id, link, { state: 'draft' }));
      }
    } else if (['created', 'confirmed', 'expense'].includes(made)) {
      const entries = await accounting.getEntriesByIds(condo._id, links);
      await accounting.removeEntries(condo._id, links);
      if (made === 'expense') {
        await this.container.get('expense').removeExpense(condo._id, origin);
      } else if (made === 'confirmed') {
        // Still to pay
        for (const { exercise, label, date, type, period, expense, note, splits } of entries.filter(({ reversedby }) => !reversedby)) {
          await accounting.createEntry(condo._id, exercise, { label, date, type, state: 'draft', splits, ...(period && { period }), ...(expense && { expense }), ...(note && { note }) });
        }
      }
    }
  }

  /* ---- Choices ---- */

  /** Already in the books, or expected: only the total has to be the same. */
  async link(condo, account, item, { links }) {
    const ids = [...new Set((links || []).map(String))].map((value) => id(value));
    const { items } = await this.getContext(condo, account);
    const found = ids.map((value) => items.find(({ _id }) => isSame(_id, value)));
    if (found.length === 0 || found.includes(undefined) || sum(found.map(({ amount }) => amount)) !== item.amount) {
      throw new RuleError('bank_amount', 'The total is not the amount of the transaction.');
    }
    const drafts = found.filter(({ state }) => state === 'draft');
    if (drafts.length > 0 && drafts.length < found.length) {
      throw new RuleError('bank_mixed', 'Choose either recorded operations, or expected ones.');
    }
    for (const { _id } of drafts) {
      if (condo.type === 'sci') {
        await this.container.get('scioperation').confirm(condo._id, _id, item.date);
      } else {
        const accounting = this.container.get('accounting');
        const { label, splits, type } = await accounting.getEntryById(condo._id, _id);
        // The real date of the payment, unlike its period
        await accounting.updateEntry(condo._id, _id, { label, splits, type, date: item.date });
        await accounting.updateEntryState(condo._id, _id, 'confirmed');
      }
    }
    return { links: ids, made: drafts.length > 0 ? 'confirmed' : 'found' };
  }

  async collect(condo, account, item, { batch }) {
    const { total, links } = await this.container.get('sepa').collect(condo, batch, { date: item.date, number: account.number });
    if (total !== item.amount) {
      throw new RuleError('bank_amount', 'The total is not the amount of the transaction.');
    }
    return { links, made: 'batch', origin: id(batch.toString()) };
  }

  checkParts(item, parts) {
    const values = (parts || []).map(({ target, amount }) => ({ target: id(String(target)), amount: roundAmount(Number(amount ?? (parts.length === 1 ? Math.abs(item.amount) : NaN))) }));
    if (values.length === 0 || values.some(({ amount }) => !(amount > 0)) || sum(values.map(({ amount }) => amount)) !== Math.abs(item.amount)) {
      throw new RuleError('bank_amount', 'The total is not the amount of the transaction.');
    }
    return values;
  }

  async write(condo, account, item, lines, label = item.label) {
    const exercise = await this.container.get('funding').findExercise(condo._id, item.date);
    const total = Math.abs(item.amount);
    const [money, other] = item.amount > 0 ? ['debit', 'credit'] : ['credit', 'debit'];
    const { _id } = await this.container.get('accounting').createEntry(condo._id, exercise._id, {
      label, date: item.date, type: 'payment', splits: [{ accountnumber: account.number, [money]: total }, ...lines.map(({ number, amount }) => ({ accountnumber: number, [amount > 0 ? other : money]: Math.abs(amount) }))]
    });
    return [_id];
  }

  /** Transfer of a payment provider. Its fees are given here when it does not tell them. */
  async receivePayout(condo, account, item, { fee }) {
    const costs = roundAmount(Number(fee || 0));
    if (!(costs >= 0) || (costs > 0 && item.amount < 0)) {
      throw new InvalidRequestError('The fees are not valid.');
    }
    if (condo.type === 'sci') {
      const operations = this.container.get('scioperation');
      const values = { date: item.date, label: item.label.slice(0, 200) };
      const links = [(await operations.create(condo._id, { ...values, category: item.amount > 0 ? 'online_payout' : 'online_debit', amount: Math.abs(item.amount) }))._id];
      if (costs > 0) {
        links.push((await operations.createOnline(condo._id, { ...values, category: 'bank_fees', amount: costs }))._id);
      }
      return { links };
    }
    const accounting = this.container.get('accounting');
    const find = async (nclass, code) => (await accounting.findAccountingNumber(condo.region, nclass, code))?._id;
    const lines = [{ number: await find('thirdparty', '461'), amount: Math.abs(item.amount) + costs }];
    if (!lines[0].number) {
      throw new RuleError('payment_region', 'The accounts of this region do not allow it.');
    }
    if (costs > 0) {
      // On the side of the bank
      lines.push({ number: await find('expense', '662'), amount: -costs });
    }
    return { links: await this.write(condo, account, item, lines) };
  }

  /** A debit is a refund, or a direct debit or a check which was not paid. */
  async receiveOwners(condo, account, item, { parts }) {
    const accounting = this.container.get('accounting');
    const values = this.checkParts(item, parts);
    const lines = [];
    for (const { target, amount } of values) {
      if (!await this.container.get('estate').getById(condo._id, target)) {
        throw new InvalidRequestError('Unknown estate.');
      }
      lines.push({ number: (await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condo._id, target))._id, amount });
    }
    return { links: await this.write(condo, account, item, lines), rule: values.length === 1 ? { type: 'owner', target: values[0].target } : undefined };
  }

  async receiveIncome(condo, account, item, { from }) {
    const code = { insurance: '713', interests: '715', other: '714' }[from];
    if (!code || item.amount < 0) {
      throw new InvalidRequestError('Unknown origin.');
    }
    const number = await this.container.get('accounting').findAccountingNumber(condo.region, 'income', code);
    return { links: await this.write(condo, account, item, [{ number: number._id, amount: item.amount }]), rule: { type: 'income', from } };
  }

  /** Any account of the chart, or another bank account of the condominium. */
  async writeAccount(condo, account, item, { number }) {
    const target = number && await this.container.get('accounting').getAccountingNumber(String(number), condo._id);
    if (!target || target.region !== condo.region || isSame(target._id, account.number)) {
      throw new InvalidRequestError('Unknown account.');
    }
    return { links: await this.write(condo, account, item, [{ number: target._id, amount: Math.abs(item.amount) }]), rule: { type: 'account', number: target._id } };
  }

  /** The invoice and its payment, divided between the owners. */
  async createExpense(condo, account, item, { category, division, budget, label }) {
    if (item.amount > 0) {
      throw new RuleError('bank_income', 'An expense is money paid.');
    }
    const [main] = await this.getAccounts(condo);
    if (!isSame(main._id, account._id)) {
      throw new RuleError('bank_main', 'The expenses are paid from the current account.');
    }
    if (!category) {
      throw new InvalidRequestError('The category is required.');
    }
    const divided = division || { type: 'fraction' };
    const expense = await this.container.get('expense').createExpense(condo._id, {
      category, label: String(label ?? '').trim() || item.label, fromdate: item.date, amount: Math.abs(item.amount), frequency: { type: 'once', factor: 1 }, division: divided, ...(budget && { budget })
    });
    const accounting = this.container.get('accounting');
    const payment = (await accounting.getExpenseEntries(condo._id, expense._id)).find(({ type }) => type === 'payment');
    if (!payment) {
      throw new RuleError('entry_date', 'There is no open accounting year for this date.');
    }
    await accounting.updateEntryState(condo._id, payment._id, 'confirmed');
    return { links: [payment._id], made: 'expense', origin: expense._id, rule: { type: 'expense', category: String(category), division: divided } };
  }

  async receiveRents(condo, account, item, { parts }) {
    const values = this.checkParts(item, parts);
    const links = [];
    const words = new Set(normalize([item.label, item.counterparty, item.reference].join(' ')).split(' '));
    let isAid = false;
    for (const { target, amount } of values) {
      const { aid } = await sci.leases.getById(condo._id, target) || {};
      const payer = item.amount > 0 && aid?.direct && words.has(aid.office) ? 'aid' : undefined;
      isAid ||= !!payer;
      const { _id } = await this.container.get('scioperation').create(condo._id, { date: item.date, category: item.amount > 0 ? 'rent' : 'rent_refund', label: item.label.slice(0, 200), amount, lease: target, payer });
      links.push(_id);
    }
    return { links, rule: values.length === 1 && !isAid ? { type: 'lease', target: values[0].target } : undefined };
  }

  async createOperation(condo, account, item, { values = {} }) {
    const { category, label, property, key, lease, associate, loan, recoverable, interest, insurance, land, vat, note } = values;
    if (CATEGORIES[category]?.sign !== Math.sign(item.amount)) {
      throw new RuleError('bank_sign', 'The category is not in the direction of the money.');
    }
    const { _id } = await this.container.get('scioperation').create(condo._id, {
      date: item.date, category, label: (String(label ?? '').trim() || item.label).slice(0, 200), amount: Math.abs(item.amount), property, key, lease, associate, loan, recoverable, interest, insurance, land, vat, note
    });
    // The amounts are not the same every time
    const kept = Object.fromEntries(Object.entries({ category, property, key, lease, associate, loan }).filter(([, value]) => value));
    return { links: [_id], rule: ['loan_payment', 'purchase'].includes(category) ? undefined : { type: 'operation', values: kept } };
  }

  /* ---- Reconciliation ---- */

  /** Money in the books at the end of a day. The balances of the closed years are in the entries of the opened ones. */
  async getBookBalance(condo, account, date = getToday()) {
    const accounting = this.container.get('accounting');
    let total = 0;
    for (const { _id } of await accounting.getAllExercises(condo._id, ['draft', 'opened'])) {
      const entries = await accounting.getAllEntriesOnExercise(condo._id, _id, account.number, undefined, addDays(date, 1), 'confirmed');
      total += sum(entries.filter((entry) => toDay(entry.date) <= toDay(date)).map((entry) => this.getBankAmount(entry, account.number)));
    }
    return roundAmount(total);
  }

  /** Why the bank and the books do not have the same balance. */
  async getReconciliation(condo, accountid) {
    const account = await this.getAccount(condo, accountid);
    await this.refresh(condo);
    const [last] = await statements.getAll(condo._id, { account: account._id }, { date: -1 });
    if (!last) {
      return { account: account._id };
    }
    const list = await transactions.getAll(condo._id, { account: account._id, date: { $lte: last.date } }, { date: 1 });
    const books = await this.getBookBalance(condo, account, last.date);
    const waiting = list.filter(({ state }) => state === 'new').map(({ _id, date, label, amount }) => ({ _id, date, label, amount }));
    const ignored = sum(list.filter(({ state }) => state === 'ignored').map(({ amount }) => amount));
    const used = await this.getUsedLinks(condo, account._id);
    if (condo.type === 'sci') {
      (await sci.operations.getAll(condo._id, { _id: { $in: [...used].map((value) => id(value)) } })).forEach(({ entry }) => used.add(String(entry)));
    }
    const first = list[0]?.date;
    // Written before the first transaction of the bank: there is nothing to compare them with
    const entries = !first ? [] : (await this.getEntries(condo, account))
      .filter(({ _id, state, type, date }) => state === 'confirmed' && type !== 'opening' && toDay(date) >= first && toDay(date) <= last.date && !used.has(_id.toString()))
      .map(({ _id, date, label, amount }) => ({ _id, date, label, amount })).sort((a, b) => a.date - b.date);
    const difference = roundAmount(last.balance - books);
    return {
      account: account._id, date: last.date, bank: last.balance, books, difference, transactions: waiting, entries, ignored,
      unexplained: roundAmount(difference - sum(waiting.map(({ amount }) => amount)) - ignored + sum(entries.map(({ amount }) => amount)))
    };
  }

  /** What is waiting for the managers. */
  async getSuggestions(condo) {
    const count = await transactions.count(condo._id, { state: 'new' });
    return count > 0 ? [{ type: 'bank_transactions', count }] : [];
  }
}
