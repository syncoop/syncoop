import { id } from '../db/connection.js';
import * as condominiums from '../db/condominiums.js';
import * as estates from '../db/estates.js';
import { roundAmount } from './AccountingService.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (list) => roundAmount(list.reduce((total, value) => total + (value || 0), 0));
/** An estate has its account, and each seller can have another one: 450-1, then 450-1-A1. */
const isOwnerAccount = ({ estate, code }) => !!estate || /^450-/.test(code || '');
// Their label is about the condominium. The other ones, such as a payment or a sale, can name an owner
const COMMON_TYPES = ['fundraising', 'closing', 'opening', 'funding'];

/** What a co-owner reads when the balances are private: their own accounts, and the ones of the others as a single account (450). */
class OwnBalances {
  constructor(accounting, condo, parent, hidden) {
    Object.assign(this, { accounting, condo, parent, hidden });
  }

  hides(numberid) {
    return this.hidden.has(String(numberid));
  }

  isShared(numberid) {
    return !!this.parent && isSame(numberid, this.parent._id);
  }

  getNumbers(numbers) {
    return numbers.filter(({ _id }) => !this.hides(_id));
  }

  getEstate(estate) {
    if (estate?.refs?.account && this.hides(estate.refs.account.number)) {
      delete estate.refs.account;
    }
    return estate;
  }

  getLabel({ label, type, expense, splits }) {
    const others = splits.filter(({ accountnumber }) => this.hides(accountnumber));
    const isMine = splits.some(({ accountnumber }) => this.own.has(String(accountnumber)));
    return others.length === 0 || isMine || expense || COMMON_TYPES.includes(type) ? label : this.parent.label;
  }

  getEntry(entry) {
    const others = entry.splits.filter(({ accountnumber }) => this.hides(accountnumber));
    if (others.length === 0) {
      return entry;
    }
    const label = this.getLabel(entry);
    const { note, ...values } = entry;
    const merged = ['debit', 'credit'].map((side) => ({ accountnumber: this.parent._id, [side]: sum(others.map((split) => split[side])) })).filter(({ debit, credit }) => debit || credit);
    return { ...values, ...(note && label === entry.label && { note }), label, splits: [...entry.splits.filter((split) => !others.includes(split)), ...merged] };
  }

  async getEntries(exerciseid, numberid, { fromdate, todate, state, type } = {}) {
    if (numberid && this.hides(numberid)) {
      return [];
    }
    const isShared = this.isShared(numberid);
    const entries = (await this.accounting.getAllEntriesOnExercise(this.condo._id, exerciseid, isShared ? undefined : numberid, fromdate, todate, state, type)).map((entry) => this.getEntry(entry));
    return isShared ? entries.filter(({ splits }) => splits.some(({ accountnumber }) => isSame(accountnumber, numberid))) : entries;
  }

  async getAccounts(accounts, exerciseid) {
    const others = (await this.accounting.getAllAccounts(this.condo._id, exerciseid)).filter(({ number }) => this.hides(number));
    return accounts.filter(({ number }) => !this.hides(number)).map((account) => (this.isShared(account.number) ? this.addBalances(account, others) : account));
  }

  /** The shared account is only stored with its first entry, but the list needs it. */
  async getAllAccounts(exerciseid, withRefs) {
    let accounts = await this.accounting.getAllAccounts(this.condo._id, exerciseid, withRefs);
    if (accounts.some(({ number }) => this.hides(number)) && !accounts.some(({ number }) => this.isShared(number))) {
      await this.accounting.createAccounts(this.condo._id, exerciseid, [this.parent._id]);
      accounts = await this.accounting.getAllAccounts(this.condo._id, exerciseid, withRefs);
    }
    return this.getAccounts(accounts, exerciseid);
  }

  addBalances(account, others) {
    const added = Object.fromEntries(['initial', 'current', 'forecast'].map((field) => [field, sum([account, ...others].map(({ balance }) => balance[field]))]));
    return { ...account, balance: { ...account.balance, ...added } };
  }

  async getAccount(account, filters) {
    if (!account || this.hides(account.number)) {
      return null;
    }
    const [result] = await this.getAccounts([account], account.exercise);
    if (filters) {
      const history = await this.getEntries(account.exercise, account.number, { ...filters, state: filters.state || { $in: ['confirmed', 'draft'] } });
      const splits = history.flatMap((entry) => entry.splits.filter(({ accountnumber }) => isSame(accountnumber, account.number)));
      result.refs = { ...result.refs, history };
      Object.assign(result.balance, { sumdebit: sum(splits.map(({ debit }) => debit)), sumcredit: sum(splits.map(({ credit }) => credit)) });
    }
    return result;
  }

  /** The annexes of a closed year have to list the debt of each owner: only the ones of the current year change. */
  getSituation(situation, exercise) {
    if (exercise.state === 'closed') {
      return situation;
    }
    const merge = (lines) => {
      const others = lines.filter(({ code }) => this.codes.has(code));
      const line = others.length > 0 && { code: this.parent.code, label: this.parent.label, amount: sum(others.map(({ amount }) => amount)), previous: sum(others.map(({ previous }) => previous)) };
      return [...(line ? [line] : []), ...lines.filter((item) => !others.includes(item))];
    };
    return { ...situation, claims: merge(situation.claims), debts: merge(situation.debts) };
  }
}

/** The managers choose if each co-owner sees what the others owe. */
export default class BalancePrivacyService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async setPrivate(condo, value) {
    this.logger.info('Changing who sees the balances of condominium #' + condo._id);
    await condominiums.setPrivateBalances(condo._id, value === true);
    return { privatebalances: value === true };
  }

  /** Undefined for those who see everything: the managers, the accountants, and everybody without this option. */
  async getReader({ condo, permissions, user }) {
    if (!condo.privatebalances || condo.type === 'sci' || permissions.includes('write') || permissions.includes('audit')) {
      return undefined;
    }
    const accounting = this.container.get('accounting');
    const userid = id(user._id.toString());
    const [numbers, parent, all, owned] = await Promise.all([
      accounting.getAllAccountingNumbers(condo.region, 'thirdparty', undefined, condo._id), accounting.findAccountingNumber(condo.region, 'thirdparty', '450'),
      estates.getAllByCondo(condo._id), estates.getCurrentlyOwnedEstates(userid, condo._id)
    ]);
    // An owner who sold one of their estates still sees their own account of this one
    const sold = all.flatMap(({ owners = [] }) => owners).filter((owner) => owner.account && isSame(owner.user, userid)).map(({ account }) => String(account));
    const isMine = ({ _id, estate }) => owned.some((item) => isSame(item._id, estate)) || sold.includes(String(_id));
    const list = numbers.filter(isOwnerAccount);
    const others = list.filter((number) => !isMine(number));
    const reader = new OwnBalances(accounting, condo, parent, new Set(others.map(({ _id }) => String(_id))));
    reader.own = new Set(list.filter(isMine).map(({ _id }) => String(_id)));
    reader.codes = new Set(others.map(({ code }) => code));
    return reader;
  }
}
