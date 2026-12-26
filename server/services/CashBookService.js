import { id } from '../db/connection.js';
import * as condominiums from '../db/condominiums.js';
import * as votedbudgets from '../db/votedbudgets.js';
import { roundAmount } from './AccountingService.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { getTexts } from './texts.js';

const isSame = (a, b) => String(a) === String(b);
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));
const LOTS = 5;
const BUDGET = 15000;
// Accounts of what is received from somebody else than an owner
const INCOMES = { insurance: '713', interests: '715', other: '714' };

/**
 * Accounts of the small condominiums: they do not have to use the double entry, and can record what they owe at the end of the year only
 * (articles 41-8 and 41-10 of the law of July 10th, 1965). They get a list of what was received and paid. The entries still exist behind it, so
 * nothing is lost if the condominium stops to be a small one.
 */
export default class CashBookService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** At most five main lots, or an average voted budget under the limit during three years in a row. */
  async getEligibility(condo) {
    // An appartment is any main estate: dwelling, office or shop
    const lots = (await this.container.get('condominium').getAllEstates(condo._id)).filter(({ type }) => !type || type === 'appartment').length;
    const totals = new Map((await votedbudgets.getAll(condo._id)).filter(({ lines }) => lines.length > 0).map(({ year, lines }) => [year, sum(lines.map(({ amount }) => amount))]));
    const last = Math.max(...[...totals.keys()].filter((year) => totals.has(year - 1) && totals.has(year - 2)));
    const average = Number.isFinite(last) ? roundAmount((totals.get(last) + totals.get(last - 1) + totals.get(last - 2)) / 3) : undefined;
    return { lots, maxlots: LOTS, average, maxbudget: BUDGET, eligible: (lots > 0 && lots <= LOTS) || (average !== undefined && average < BUDGET), simplified: !!condo.simplified };
  }

  async setSimplified(condo, simplified) {
    if (simplified && !(await this.getEligibility(condo)).eligible) {
      throw new RuleError('simplified_refused', 'The condominium is too large for the simplified accounts.');
    }
    return condominiums.setSimplified(condo._id, simplified === true);
  }

  /** Money received, without choosing any account. */
  async receive(condo, { from, estate, amount, date, label }) {
    const accounting = this.container.get('accounting');
    const value = roundAmount(Number(amount));
    if (!(value > 0) || !(from === 'owner' ? estate : INCOMES[from]) || !String(label ?? '').trim()) {
      throw new InvalidRequestError('The amount, the label and the origin are required.');
    }
    const exercise = await this.container.get('funding').findExercise(condo._id, date);
    if (from === 'owner' && !await this.container.get('estate').getById(condo._id, estate)) {
      throw new InvalidRequestError('Unknown estate.');
    }
    const source = from === 'owner'
      ? await accounting.findAccountingNumberCondoChild(condo.region, 'thirdparty', '450', condo._id, id(estate.toString()))
      : await accounting.findAccountingNumber(condo.region, 'income', INCOMES[from]);
    const bank = await accounting.findAccountingNumberCondoChild(condo.region, 'financial', '512', condo._id);
    return accounting.createEntry(condo._id, exercise._id, {
      label: String(label).trim(), date, type: 'payment', splits: [{ accountnumber: bank._id, debit: value }, { accountnumber: source._id, credit: value }]
    });
  }

  /** What was received and paid during a year, then what is still due at its end. */
  async getBook(condo, exerciseid, reader = undefined) {
    const closing = this.container.get('closing');
    const data = await closing.load(condo);
    const exercise = data.exercises.find(({ _id }) => isSame(_id, exerciseid));
    if (!exercise) {
      return null;
    }
    const isMoney = ({ accountnumber }) => data.number(accountnumber).nclass === 'financial';
    const natures = new Map(data.entries.filter(({ expense }) => expense).flatMap(({ expense, splits }) => splits.filter(({ accountnumber }) => data.number(accountnumber).nclass === 'expense').map(({ accountnumber }) => [expense.toString(), accountnumber])));
    const groups = new Map();
    const lines = [];
    let initial = 0;
    for (const entry of closing.getExerciseEntries(data, exercise)) {
      const { date, type, splits, expense } = entry;
      const label = reader ? reader.getLabel(entry) : entry.label;
      const amount = sum(splits.filter(isMoney).map(({ debit = 0, credit = 0 }) => debit - credit));
      if (type === 'opening') {
        initial = roundAmount(initial + amount);
      } else if (amount !== 0) {
        lines.push({ date, label, in: Math.max(0, amount), out: Math.max(0, -amount) });
        // By nature: the kind of expense rather than the supplier, and all the owners together
        for (const { accountnumber, debit = 0, credit = 0 } of splits.filter((split) => !isMoney(split))) {
          const number = data.number(natures.get(String(expense)) || accountnumber);
          const [key, name] = number.estate ? ['450', undefined] : [number.code, number.label];
          const group = groups.get(key) || { code: key, label: name, in: 0, out: 0 };
          groups.set(key, { ...group, in: roundAmount(group.in + credit), out: roundAmount(group.out + debit) });
        }
      }
    }
    lines.sort((a, b) => a.date - b.date);
    let balance = initial;
    lines.forEach((line) => {
      balance = roundAmount(balance + line.in - line.out);
      line.balance = balance;
    });
    const situation = closing.getSituation(data, exercise);
    const { claims, debts, funds, loans } = reader ? reader.getSituation(situation, exercise) : situation;
    return {
      exercise, initial, balance, lines, groups: [...groups.values()].sort((a, b) => a.code.localeCompare(b.code)),
      totals: { in: sum(lines.map((line) => line.in)), out: sum(lines.map((line) => line.out)) }, claims, debts, funds, loans
    };
  }

  async generateDocument(condo, exerciseid) {
    const exercise = await this.container.get('accounting').getExercise(condo._id, exerciseid);
    if (!exercise) {
      return null;
    }
    const documents = this.container.get('document');
    const user = await this.container.get('fundraising').getManagerUser(condo);
    const doc = await documents.generatePDF(condo._id, 'cashbook', { condoid: condo._id, exerciseid: exercise._id }, user, '#cashbook');
    await documents.create(condo._id, doc._id, { name: getTexts(user).cashbook + ' ' + exercise.label, filetype: doc.filetype, category: 'general_assemblies' });
    return { document: doc._id };
  }
}
