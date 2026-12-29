import { id } from '../db/connection.js';
import * as accountingentries from '../db/accountingentries.js';
import * as estates from '../db/estates.js';
import { sales } from '../db/fundings.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { isCurrentOwner } from './owners.js';
import { getRemaining, getSchedule } from './FundingService.js';
import { change } from './lock.js';
import { addDays, getToday, toDay } from './scirules.js';
import { getTexts } from './texts.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
// What an owner can owe, by nature
const KINDS = ['regular', 'works', 'worksfund', 'loan', 'advance', 'previous', 'other'];
const BUDGET_KINDS = { regular: 'regular', exceptional: 'works', worksfund: 'worksfund' };


// Decree of February 21st, 2020, with the VAT and for each sale
const MAX_FEE = 380;
// Law of July 10th, 1965, article 20: from the reception of the notice of the transfer
const OPPOSITION_DAYS = 15;
// The notice comes in the two weeks after the sale: later, the last owner is not the seller of a new sale
const RECENT_DAYS = 90;
const DOCUMENTS = { before: 'estatesale_before', statement: 'estatesale', opposition: 'estatesale_opposition' };

const getKey = ({ user, guest }) => (user ? 'user:' + user : 'guest:' + guest);

/**
 * Sale of an estate: what the seller and the buyer owe, as in the statement of the article 5 of the decree of March 17th, 1967, and the
 * separation of their accounts. The article 6-2 says who pays: each call belongs to the owner of its date, and what the approval of the
 * accounts reveals to the owner of that day.
 */
export default class EstateSaleService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async getEstate(condo, estateid) {
    const estate = await estates.getById(condo._id, id(estateid.toString()));
    if (!estate) {
      throw new InvalidRequestError('Unknown estate.');
    }
    return estate;
  }

  /** The expenses which are directly due, as in LateService: until the first year with calls for funds, or already settled with a sale. */
  getDirectDetails(data, estate, day, drafts) {
    const account = data.owner(estate._id)._id;
    const isConcerned = ({ splits }) => splits.some(({ accountnumber }) => isSame(accountnumber, account));
    const years = data.exercises.filter(({ state, fromdate }) => state !== 'closed' && toDay(fromdate) <= day);
    const calls = [...data.entries, ...drafts].filter((entry) => entry.type === 'fundraising' && isConcerned(entry));
    const first = years.findIndex(({ _id }) => calls.some(({ exercise }) => isSame(exercise, _id)));
    const direct = new Set((first === -1 ? years : years.slice(0, first)).map(({ _id }) => _id.toString()));
    return data.entries.filter((entry) => entry.type === 'detail' && toDay(entry.date) <= day && isConcerned(entry) &&
      (direct.has(entry.exercise.toString()) || (entry.settled || []).some((item) => isSame(item, account))));
  }

  /** The calls which are planned, by entry. */
  async getDrafts(condo) {
    const drafts = await this.container.get('accounting').getAllEntries(undefined, undefined, 'draft', 'fundraising');
    return new Map(drafts.filter((entry) => isSame(entry.condo, condo._id)).map((entry) => [entry._id.toString(), entry]));
  }

  /**
   * What was charged to the estate and paid until a day: [{ date, kind, amount }], positive when it is due. `drafts` are its next calls.
   */
  getMovements(data, estate, day, drafts = []) {
    const account = data.owner(estate._id)._id;
    const open = data.exercises.filter(({ state, fromdate }) => state !== 'closed' && toDay(fromdate) <= day).map(({ _id }) => _id.toString());
    const direct = new Set(this.getDirectDetails(data, estate, day, drafts));
    const calls = new Map(data.fundraisings.flatMap((fundraising) => fundraising.splits.flatMap(({ entries }) => entries.map(({ accountingentries: [call] }) => [String(call), fundraising]))));
    const isFinished = (budgetid) => {
      const { finished } = data.budgets.find(({ _id }) => isSame(_id, budgetid)) || {};
      return !!finished && toDay(finished) <= day;
    };
    return data.entries.filter((entry) => open.includes(entry.exercise.toString()) && toDay(entry.date) <= day).flatMap((entry) => {
      const amount = sum(entry.splits.filter(({ accountnumber }) => isSame(accountnumber, account)).map(({ debit = 0, credit = 0 }) => debit - credit));
      const budget = data.expenses.get(String(entry.expense))?.budget;
      // The actual expenses replace the calls with the approval of the accounts, or once the works are finished
      if (amount === 0 || (entry.type === 'detail' && !direct.has(entry) && !(budget && isFinished(budget)))) {
        return [];
      }
      const fundraising = calls.get(entry._id.toString());
      if (fundraising) {
        return fundraising.budgets.map((budgetid, index) => ({
          date: entry.date, kind: BUDGET_KINDS[data.budgets.find(({ _id }) => isSame(_id, budgetid))?.type] || 'other', amount: entry.splits[index + 1]?.credit || 0
        })).filter((item) => item.amount !== 0);
      }
      const isAdvance = entry.splits.some(({ accountnumber }) => data.number(accountnumber).code.startsWith('103'));
      const isAnnuity = entry.splits.some(({ accountnumber }) => data.number(accountnumber).code === '704');
      const isWorks = data.budgets.some(({ _id, type }) => type === 'exceptional' && isSame(_id, budget));
      const kind = { opening: 'previous', detail: isWorks ? 'works' : 'regular', closing: 'works' }[entry.type] || (isAdvance && 'advance') || (isAnnuity && 'loan') || 'other';
      return [{ date: entry.date, kind, amount }];
    });
  }

  /** The payments go to the oldest debts first, as in the article 9 of the order of March 14th, 2005. */
  getDues(movements) {
    const due = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
    let paid = -sum(movements.filter(({ amount }) => amount < 0).map(({ amount }) => amount));
    const debts = movements.filter(({ amount }) => amount > 0).sort((a, b) => (b.kind === 'previous') - (a.kind === 'previous') || a.date - b.date);
    for (const { kind, amount } of debts) {
      const used = Math.min(paid, amount);
      paid = roundAmount(paid - used);
      due[kind] = roundAmount(due[kind] + amount - used);
    }
    return { due, overpaid: paid };
  }

  /** Advances of the estate which can be given back, unlike the works fund: only from the entries between its account and an account 103. */
  getAdvances(data, estate) {
    const account = data.owner(estate._id)._id;
    return sum(data.entries.filter(({ type, splits }) => {
      const codes = splits.map(({ accountnumber }) => data.number(accountnumber).code);
      return type !== 'opening' && codes.some((code) => code.startsWith('103')) && codes.every((code) => code.startsWith('103') || code.startsWith('450'));
    }).flatMap(({ splits }) => splits).filter(({ accountnumber }) => isSame(accountnumber, account)).map(({ debit = 0, credit = 0 }) => debit - credit));
  }

  async saleSnapshot(condo) {
    return { data: await this.container.get('closing').load(condo), drafts: await this.getDrafts(condo) };
  }

  /** Every figure of the statement which comes from the books. */
  async getFigures(condo, estate, date, snapshot) {
    const { data, drafts } = snapshot || await this.saleSnapshot(condo);
    const closing = this.container.get('closing');
    const day = toDay(date);
    if (!data.exercises.some(({ state, fromdate, todate }) => state !== 'closed' && toDay(fromdate) <= day && toDay(todate) >= day)) {
      throw new RuleError('entry_date', 'There is no open accounting year for this date.');
    }
    const { due, overpaid } = this.getDues(this.getMovements(data, estate, day, [...drafts.values()]));
    const known = new Map([...data.entries.map((entry) => [entry._id.toString(), entry]), ...drafts]);
    const future = { regular: 0, works: 0, worksfund: 0 };
    const fund = [];
    for (const { budgets, splits } of data.fundraisings) {
      for (const { estate: concerned, accountingentries: [call] } of splits.flatMap(({ entries }) => entries)) {
        const entry = known.get(String(call));
        if (entry && isSame(concerned, estate._id)) {
          budgets.forEach((budgetid, index) => {
            const kind = BUDGET_KINDS[data.budgets.find(({ _id }) => isSame(_id, budgetid))?.type];
            const amount = entry.splits[index + 1]?.credit || 0;
            if (kind && toDay(entry.date) > day) {
              future[kind] = roundAmount(future[kind] + amount);
            } else if (kind === 'worksfund' && !entry.reversedby) {
              fund.push({ date: entry.date, amount });
            }
          });
        }
      }
    }

    const loans = data.fundings.filter(({ type }) => type === 'loan').map((loan) => {
      const find = (amount) => closing.divideFunding(loan, amount).find((part) => isSame(part.estate, estate._id))?.amount || 0;
      return { label: loan.label, amount: find(getRemaining(loan, date)), next: find(getSchedule(loan)[loan.done]?.total || 0) };
    }).filter(({ amount }) => amount !== 0);

    // Quota of the estate in the two last years
    const account = data.owner(estate._id)._id;
    const years = data.exercises.filter(({ todate }) => toDay(todate) < day).slice(-2).map((exercise) => {
      const total = (test) => sum(closing.getExerciseEntries(data, exercise).filter((entry) => entry.type === 'detail' && test(data.expenses.get(String(entry.expense))))
        .flatMap(({ splits }) => splits).filter(({ accountnumber }) => isSame(accountnumber, account)).map(({ debit = 0, credit = 0 }) => debit - credit));
      const isWorks = (expense) => data.budgets.some(({ _id, type }) => type === 'exceptional' && isSame(_id, expense?.budget));
      const called = closing.getAllCalls(data).filter((call) => isSame(call.exercise, exercise._id) && isSame(call.estate, estate._id) && data.budgets.find(({ _id }) => isSame(_id, call.budget))?.type === 'regular');
      return { label: exercise.label, budget: sum(called.map(({ amount }) => amount)), current: total((expense) => !isWorks(expense)), works: total(isWorks) };
    });
    const last = fund.sort((a, b) => a.date - b.date).at(-1);
    return { due, overpaid, advances: Math.max(0, this.getAdvances(data, estate)), future, loans, worksfund: sum(fund.map(({ amount }) => amount)), lastfund: last?.amount || 0, years };
  }

  /** What the whole condominium misses and owes, with the last closed accounts: article L721-2 of the code of construction. */
  async getSituation(condo, date) {
    const accounting = this.container.get('accounting');
    const closed = (await accounting.getAllExercises(condo._id, ['closed'])).filter(({ todate }) => toDay(todate) <= toDay(date)).sort((a, b) => a.todate - b.todate);
    const exercise = closed.findLast(({ approval }) => approval?.state === 'approved') || closed.at(-1) || await accounting.getCurrentExercise(condo._id);
    const { situation } = await this.container.get('closing').getStatements(condo, exercise._id);
    const total = (lines, code) => sum(lines.filter((line) => line.code.startsWith(code)).map(({ amount }) => amount));
    return { label: exercise.label, date: exercise.todate, closed: exercise.state === 'closed', unpaid: total(situation.claims, '45'), suppliers: total(situation.debts, '40') };
  }

  /** The notary sends the notice after the transfer: the estate can already have its new owner, and the seller their own account. */
  async getClaims(condo, estateid) {
    const estate = await this.getEstate(condo, estateid);
    const limit = addDays(getToday(), -RECENT_DAYS);
    const left = (estate.owners || []).filter(({ toDate }) => toDate && toDay(toDate) >= limit).sort((a, b) => a.toDate - b.toDate);
    const last = left.filter(({ toDate }) => toDay(toDate).getTime() === toDay(left.at(-1).toDate).getTime());
    const date = last.length > 0 ? toDay(last[0].toDate) : getToday();
    const sellers = await this.getSellers(estate, last.length > 0 ? last : undefined);
    if (last.some(({ separated }) => separated)) {
      const account = last.find((owner) => owner.account)?.account;
      return { date, sellers, separated: true, amount: account ? await this.getBalance(condo, account) : 0, previous: 0 };
    }
    const { due, overpaid } = await this.getFigures(condo, estate, date);
    return { date, sellers, amount: Math.max(0, roundAmount(sum(Object.values(due)) - overpaid)), previous: due.previous };
  }

  /** What is still due on the own account of a seller. */
  async getBalance(condo, account) {
    const data = await this.container.get('closing').load(condo);
    const open = data.exercises.filter(({ state }) => state !== 'closed').map(({ _id }) => _id.toString());
    return Math.max(0, sum(data.entries.filter(({ exercise }) => open.includes(exercise.toString())).flatMap(({ splits }) => splits)
      .filter(({ accountnumber }) => isSame(accountnumber, account)).map(({ debit = 0, credit = 0 }) => debit - credit)));
  }

  async getSellers(estate, owners = (estate.owners || []).filter((owner) => isCurrentOwner(owner))) {
    return Promise.all(owners.map(async ({ user, guest }) => {
      const person = await this.container.get(user ? 'user' : 'guest').getById(user || guest);
      return { ...(user ? { user } : { guest }), name: person ? person.contact.firstname + ' ' + person.contact.lastname : '' };
    }));
  }

  async create(condo, estateid, { kind = 'statement', estateids, date, deferred, guarantee, accelerated, litigation, ...opposition }) {
    const estate = await this.getEstate(condo, estateid);
    if (kind === 'opposition') {
      return this.createOpposition(condo, estate, opposition);
    }
    const values = sales.validate({ condo: condo._id, estate: estate._id, kind, date, deferred, guarantee, accelerated, litigation, sellers: await this.getSellers(estate), figures: {} });
    this.logger.info('Creating the statement of the sale of estate #' + estateid);
    const rows = estateids ? await this.container.get('estate').sameHolding(condo._id, estateids, estateid) : [estate];
    const snapshot = await this.saleSnapshot(condo);
    const parts = await Promise.all(rows.map(row => this.getFigures(condo, row, values.date, snapshot)));
    const figures = rows.length === 1 ? parts[0] : this.combineFigures(rows, parts);
    return sales.create({ ...values, figures: { ...figures, ...(kind === 'before' && { condominium: await this.getSituation(condo, values.date) }) } });
  }

  combineFigures(rows, parts) {
    const total = field => sum(parts.map(part => part[field]));
    const columns = items => Object.fromEntries(Object.keys(items[0]).filter(key => key !== 'label').map(key => [key, sum(items.map(item => item[key]))]));
    return {
      lots: rows.map(row => ({ estate: row._id, num: row.num })),
      due: columns(parts.map(part => part.due)),
      future: columns(parts.map(part => part.future)),
      overpaid: total('overpaid'), advances: total('advances'), worksfund: total('worksfund'), lastfund: total('lastfund'),
      loans: parts.flatMap((part, i) => part.loans.map(loan => ({ ...loan, label: loan.label + ' (#' + rows[i].num + ')' }))),
      years: parts[0].years.map(({ label }, i) => ({ label, ...columns(parts.map(part => part.years[i])) }))
    };
  }

  /** The amounts are checked by the manager, as only they know the seniority and the mortgages. */
  async createOpposition(condo, estate, { received, claims, reason, domicile }) {
    const { date, sellers } = await this.getClaims(condo, estate._id);
    const values = sales.validate({ condo: condo._id, estate: estate._id, kind: 'opposition', date, sellers, received, claims: claims || {}, reason, domicile, figures: {} });
    if (!values.received || toDay(values.received) > getToday()) {
      throw new RuleError('date_future', 'The date of the notice is required, and cannot be in the future.');
    }
    const amount = sum(Object.values(values.claims).map((value) => value || 0));
    if (!(amount > 0) || !values.reason) {
      throw new RuleError('opposition_empty', 'The amount and the causes of the claim are required.');
    }
    this.logger.info('Preparing the opposition to the price of estate #' + estate._id);
    return sales.create({ ...values, figures: { amount, deadline: addDays(toDay(values.received), OPPOSITION_DAYS) } });
  }

  /** Once it was given to the seller's notary by a commissaire de justice. */
  async setSent(condo, saleid, date) {
    const sale = await this.getById(condo, saleid);
    if (sale?.kind !== 'opposition') {
      return null;
    }
    const day = date ? toDay(date) : getToday();
    if (!(day <= getToday())) {
      throw new RuleError('date_future', 'The date cannot be in the future.');
    }
    await sales.set(condo._id, sale._id, { sent: day });
    return this.getById(condo, saleid);
  }

  async getSuggestions(condo) {
    const waiting = await sales.getAll(condo._id, { kind: 'opposition', sent: { $exists: false }, 'figures.deadline': { $gte: getToday() } });
    return Promise.all(waiting.map(async ({ estate, figures }) => ({ type: 'sale_opposition', label: (await this.getEstate(condo, estate)).num, date: figures.deadline, target: estate })));
  }

  /** The cost of the statement is only for the seller: article 10-1 of the law. */
  charge(condo, saleid, value) {
    return change(condo._id, async () => {
      const sale = await this.getById(condo, saleid);
      if (!sale || sale.kind !== 'statement') {
        return null;
      }
      const amount = roundAmount(Number(value));
      if (!(amount > 0 && amount <= MAX_FEE)) {
        throw new RuleError('sale_fee_amount', 'The fee must be at most ' + MAX_FEE + '.');
      }
      if (sale.fee) {
        throw new RuleError('sale_fee_twice', 'The fee was already charged for this statement.');
      }
      if (sale.sellers.length === 0) {
        throw new RuleError('sale_fee_seller', 'The estate had no owner.');
      }
      const account = await this.getPayerNumber(condo, sale.estate, getKey(sale.sellers[0]));
      const date = getToday();
      const { entry } = await this.container.get('latefee').write(condo, { target: sale.estate }, { label: 'Honoraires de l\'état daté', amount, date }, { _id: account });
      await sales.set(condo._id, sale._id, { fee: { amount, date, entry, account } });
      return this.getById(condo, saleid);
    });
  }

  removeFee(condo, saleid) {
    return change(condo._id, async () => {
      const sale = await this.getById(condo, saleid);
      if (!sale?.fee) {
        return null;
      }
      // Moved to the account of the seller since then
      if (!isSame(await this.getPayerNumber(condo, sale.estate, getKey(sale.sellers[0])), sale.fee.account)) {
        throw new RuleError('fee_separated', 'The estate was sold, and the account of the seller was separated.');
      }
      await this.container.get('accounting').removeEntries(condo._id, [sale.fee.entry]);
      await sales.unset(condo._id, sale._id, 'fee');
      return this.getById(condo, saleid);
    });
  }

  /** Created by mistake. The documents which were generated stay. */
  async remove(condo, saleid) {
    const sale = await this.getById(condo, saleid);
    if (!sale) {
      return null;
    }
    if (sale.fee) {
      throw new RuleError('sale_fee_remove', 'Cancel the fee first.');
    }
    await sales.remove(condo._id, { _id: sale._id });
    return sale;
  }

  getAll(condo, estateid) {
    const estate = id(estateid.toString());
    return sales.getAll(condo._id, { $or: [{ estate }, { 'figures.lots.estate': estate }] }, { created: -1 });
  }

  getById(condo, saleid) {
    return sales.getById(condo._id, id(saleid.toString()));
  }

  /** Only for the seller and the managers. */
  async generateDocument(condo, saleid) {
    const sale = await this.getById(condo, saleid);
    if (!sale) {
      return null;
    }
    const estate = await this.getEstate(condo, sale.estate);
    const user = await this.container.get('fundraising').getManagerUser(condo);
    const documents = this.container.get('document');
    const doc = await documents.generatePDF(condo._id, 'estatesale', { condoid: condo._id, saleid: sale._id }, user, '#estatesale');
    await documents.create(condo._id, doc._id, {
      name: getTexts(user)[DOCUMENTS[sale.kind]] + ' - ' + getTexts(user).estate + ' ' + (sale.figures.lots?.map(row => row.num).join(', ') || estate.num), filetype: doc.filetype, category: 'fundraisings', // The seller hears of the opposition from the commissaire de justice
      forusers: sale.kind === 'opposition' ? [] : sale.sellers.filter((seller) => seller.user).map((seller) => seller.user)
    });
    return { document: doc._id };
  }

  /**
   * The estate starts again from zero with its new owner: what the seller still owes, or gets back with their advances, moves to an account of
   * their own. It has no estate, so nothing else is charged to it.
   */
  async settle(condo, estate, date) {
    const accounting = this.container.get('accounting');
    const sellers = await this.getSellers(estate);
    if (sellers.length === 0) {
      return undefined;
    }
    const { due, overpaid, advances } = await this.getFigures(condo, estate, date);
    // Later calls for funds must not hide them from the buyer's account, where they are balanced with this sale
    const data = await this.container.get('closing').load(condo);
    const details = this.getDirectDetails(data, estate, toDay(date), [...(await this.getDrafts(condo)).values()]);
    await accountingentries.addSettled(condo._id, details.map(({ _id }) => _id), data.owner(estate._id)._id);
    const amount = roundAmount(sum(Object.values(due)) - overpaid - advances);
    if (amount === 0) {
      return undefined;
    }
    const account = await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condo._id, estate._id);
    const seller = await this.createAccount(condo, account, sellers);
    const exercise = await this.container.get('funding').findExercise(condo._id, date);
    const [debit, credit] = amount > 0 ? [seller._id, account._id] : [account._id, seller._id];
    await accounting.createEntry(condo._id, exercise._id, {
      label: 'Vente du lot ' + estate.num, date: toDay(date), type: 'transfer', splits: [{ accountnumber: debit, debit: Math.abs(amount) }, { accountnumber: credit, credit: Math.abs(amount) }]
    });
    return { number: seller._id, account: seller.code, amount };
  }

  async createAccount(condo, account, sellers) {
    const accounting = this.container.get('accounting');
    const parent = await accounting.findAccountingNumber(condo.region, 'thirdparty', '450');
    const others = (await accounting.getAllAccountingNumbers(condo.region, 'thirdparty', parent._id, condo._id)).filter(({ code }) => code.startsWith(account.code + '-A'));
    return accounting.createAccountingNumber({
      label: 'Ancien copropriétaire - ' + sellers.map(({ name }) => name).join(', '), region: condo.region, nclass: 'thirdparty', code: account.code + '-A' + (others.length + 1), parent: parent._id
    }, condo._id);
  }

  /** Account of an estate for a payment: the one of the seller when the payment was started before the sale. The payer is `user:id` or `guest:id`. */
  async getPayerNumber(condo, estateid, payer) {
    const accounting = this.container.get('accounting');
    const account = await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condo._id, estateid);
    const { _id, owners = [] } = await estates.getById(condo._id, id(estateid.toString())) || {};
    const owner = owners.findLast((item) => payer && payer === getKey(item));
    if (!owner?.toDate || !owner.separated) {
      return account._id;
    }
    if (!owner.account) {
      // Nothing was due on the day of the sale
      const person = await this.container.get(owner.user ? 'user' : 'guest').getById(owner.user || owner.guest);
      owner.account = (await this.createAccount(condo, account, [{ name: person ? person.contact.firstname + ' ' + person.contact.lastname : '' }]))._id;
      await estates.setOwners(condo._id, _id, owners);
    }
    return owner.account;
  }

  /** The new owner, and the separation of the accounts when it is asked. */
  changeOwner(condo, estateid, { date, settle, estateids = [String(estateid)], ...owner }) {
    const wanted = date ? new Date(date) : new Date();
    if (!(wanted <= new Date())) {
      throw new RuleError('date_future', 'The date cannot be in the future.');
    }
    return change(condo._id, async () => {
      const service = this.container.get('estate');
      const rows = await service.sameHolding(condo._id, estateids, estateid);
      const buyer = await service.resolveBuyer(structuredClone(owner));
      await service.partition(condo._id, rows);
      const results = [];
      for (const row of rows) {
        results.push(await this.transfer(condo, row, wanted, settle, buyer));
      }
      if (results.length === 1) return results[0];
      const accounts = results.filter(result => result.settled).map(result => result.settled.account);
      return { updated: rows.length, ...(accounts.length && { settled: { account: accounts.join(', ') } }) };
    });
  }

  async transfer(condo, estate, wanted, settle, buyer) {
    const estateid = estate._id;
    const start = (estate.owners || []).findLast(({ toDate }) => !toDate)?.fromDate;
    if (start && toDay(wanted) < toDay(start)) {
      throw new RuleError('owner_date', 'The date is before the start of the current owner.');
    }
    // Both on the same day
    const day = start && wanted < start ? start : wanted;
    const settled = settle ? await this.settle(condo, estate, day) : undefined;
    await this.container.get('sepa').revokeAll(condo._id, estateid);
    const result = await estates.changeOwner(condo._id, estateid, { ...buyer, fromDate: day });
    if (settle) {
      const sellers = new Set((estate.owners || []).filter(item => isCurrentOwner(item)).map((item) => getKey(item) + new Date(item.fromDate).getTime()));
      const { owners } = await this.getEstate(condo, estateid);
      await estates.setOwners(condo._id, estate._id, owners.map((item) => (item.toDate && sellers.has(getKey(item) + new Date(item.fromDate).getTime()) ? { ...item, separated: true, ...(settled && { account: settled.number }) } : item)));
    }
    return { ...result, ...(settled && { settled: { account: settled.account, amount: settled.amount } }) };
  }
}
