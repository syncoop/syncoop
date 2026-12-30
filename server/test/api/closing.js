import { expect } from 'chai';
import { expectCode, getBooks } from '../books.js';
import { createCondominium } from '../helpers.js';

const once = { type: 'once', factor: 1 };
const fraction = { type: 'fraction' };

describe('Closing of a condominium', () => {
  let c;
  let books;
  let works;
  let year;
  let category;

  const createBudget = async (label, type, amount) => (await books.call('POST', '/budget', { label, type, amount, division: fraction })).data;
  const spend = (amount, values = {}) => books.call('POST', '/expense', { category, label: 'Expense', fromdate: new Date().toISOString(), amount, frequency: once, division: fraction, ...values });
  const publish = async (budgets) => {
    const { data } = await books.call('POST', '/fundraising', { label: 'Call', budgets: budgets.map(({ _id }) => _id), splits: 1 });
    const published = await books.call('PUT', '/fundraising/' + data._id + '/state', { state: 'published' });
    expect(published.status, JSON.stringify(published.data)).to.equal(200);
    return data;
  };
  /** What the job does on the day of the call. */
  const confirmCalls = async () => {
    for (const { _id, type, state } of await books.getEntries()) {
      if (type === 'fundraising' && state === 'draft') {
        await books.call('PUT', '/accounting/entry/' + _id + '/state', { state: 'confirmed' });
      }
    }
  };
  const close = () => books.call('PUT', '/accounting/exercise/' + year._id + '/state', { state: 'closed' });
  const getStatements = (exerciseid = year._id) => books.get('/accounting/exercise/' + exerciseid + '/statements');
  const total = (balances) => Math.round(Object.values(balances).reduce((sum, amount) => sum + amount, 0) * 100) / 100;

  before(async () => {
    c = await createCondominium();
    books = getBooks(c);
    category = await books.getCategory();
    const regular = await createBudget('Year', 'regular', 1200);
    works = await createBudget('Roof', 'exceptional', 2000);
    const fund = await createBudget('Works fund', 'worksfund', 100);
    await publish([regular, works, fund]);
    await confirmCalls();
    expect((await spend(1000)).status).to.equal(200);
    expect((await spend(500, { budget: works._id })).status).to.equal(200);
    expect((await books.write('512-01', '715', 10)).status).to.equal(200);
    expect((await books.write('512-01', '450-1', 1000)).status).to.equal(200);
    await books.age();
    year = await books.getExercise();
  });

  // Estates 1 and 2 have 60% and 40%: the water 600 / 400, the calls of the works 1200 / 800 and of the fund 60 / 40, the interests 6 / 4
  const EXPECTED = { '105': 100, '12': 1500, '401': 1500, '450-1': -854, '450-2': -1236, '512-01': -1010 };

  it('Should give the five statements before the closing', async () => {
    const { data: numbers } = await books.call('GET', '/accounting/numbers');
    const water = numbers.find(({ code }) => code === '601')._id;
    const label = new Date(year.todate).getUTCFullYear();
    expect((await books.call('PUT', '/accounting/voted/' + label, { lines: [{ number: water, amount: 1200 }] })).status).to.equal(200);
    expect((await books.call('PUT', '/accounting/voted/' + label, { lines: [{ number: water, amount: -1 }] })).status).to.equal(400);

    const data = await getStatements();
    const { situation, management, keysplit, works: yearly, openworks } = data;
    expect(situation.totals.treasury.amount + situation.totals.claims.amount).to.equal(3100);
    expect(situation.totals.funds.amount + situation.totals.debts.amount).to.equal(3100);
    expect(situation.claims.map(({ code, amount }) => [code, amount])).to.deep.equal([['450-1', 854], ['450-2', 1236]]);
    expect(management.current.expenses.lines.map(({ code, voted, actual }) => [code, voted, actual])).to.deep.equal([['601', 1200, 1000]]);
    expect(management.current.income.lines.map(({ code, voted, actual }) => [code, voted, actual])).to.deep.equal([['701', 1200, 1200], ['715', 0, 10]]);
    expect(management.current.balance.actual).to.equal(210);
    expect(management.works.expenses.total.actual).to.equal(500);
    // The totals of the annexes are the same, as the decree asks
    expect(keysplit.net.actual).to.equal(990);
    expect(keysplit.balance.actual).to.equal(210);
    expect(yearly.total).to.include({ done: 500, called: 2000, balance: 1500 });
    expect(openworks.lines).to.have.length(1);
    expect(openworks.total).to.include({ voted: 2000, paid: 0, done: 500, called: 2000, balance: situation.funds.find(({ code }) => code === '12').amount });
  });

  it('Should refuse to close with waiting entries', async () => {
    const { data: draft } = await books.write('601', '401', 5, { exercise: year._id, body: { state: 'draft', date: year.todate } });
    expectCode(await close(), 'close_drafts');
    expect((await books.get('/accounting/exercises')).length).to.equal(1); // Nothing is left from the attempt
    await books.call('DELETE', '/accounting/entry/' + draft._id);
  });

  it('Should call the funds of the new year before the closing of the previous one', async () => {
    const budget = await createBudget('New year', 'regular', 100);
    const { exercise } = await publish([budget]);
    expect(exercise).to.not.equal(year._id);
    expect((await books.getExercise())._id).to.equal(year._id);
  });

  it('Should divide the current result, keep the works waiting, and give the balances to the next year', async () => {
    const before = await getStatements();
    const closed = await close();
    expect(closed.status, JSON.stringify(closed.data)).to.equal(200);
    expect(await books.getBalances(year._id)).to.deep.equal(EXPECTED);
    expect(total(EXPECTED)).to.equal(0);
    const next = await books.getExercise();
    expect(next._id).to.not.equal(year._id);
    expect(await books.getBalances(next._id)).to.deep.equal(EXPECTED);
    const file = await books.get('/accounting/exercise/' + next._id + '/fec?validate=true');
    expect(file.validation, JSON.stringify(file.validation)).to.include({ valid: true, openingChecked: true });
    // The two invoices still have to be paid
    const drafts = (await books.getEntries(next._id)).filter(({ state, type }) => state === 'draft' && type === 'payment');
    expect(drafts.map(({ splits }) => splits[0].debit).sort()).to.deep.equal([1000, 500]);
    // The statements are the ones which were announced
    const after = await getStatements();
    ['situation', 'management', 'keysplit', 'works', 'openworks'].forEach((name) => expect(after[name], name).to.deep.equal(before[name]));
  });

  it('Should never change the closed year', async () => {
    const [entry] = await books.getEntries(year._id);
    expectCode(await books.write('601', '401', 5, { exercise: year._id, body: { date: year.todate } }), 'exercise_closed');
    expectCode(await books.call('DELETE', '/accounting/entry/' + entry._id), 'exercise_closed');
    expectCode(await books.call('DELETE', '/accounting/exercise/' + year._id), 'exercise_used');
    expectCode(await books.call('PUT', '/accounting/exercise/' + year._id, { label: 'X', fromdate: year.fromdate, todate: year.todate }), 'exercise_closed');
    expectCode(await close(), 'exercise_closed');
  });

  it('Should carry unfinished works through a second closing without distributing the surplus', async () => {
    await confirmCalls();
    expect((await spend(400, { budget: works._id })).status).to.equal(200);
    await books.age();
    year = await books.getExercise();
    const before = await getStatements();
    expect(before.openworks.total).to.include({ called: 2000, done: 900, balance: 1100 });
    const closed = await close();
    expect(closed.status, JSON.stringify(closed.data)).to.equal(200);
    const expected = { ...EXPECTED, '12': 1100, '401': 1900 };
    expect(await books.getBalances(year._id)).to.deep.equal(expected);
    expect(await books.getBalances()).to.deep.equal(expected);
    const next = await books.getExercise();
    const file = await books.get('/accounting/exercise/' + next._id + '/fec?validate=true');
    expect(file.validation, JSON.stringify(file.validation)).to.include({ valid: true, openingChecked: true });
  });

  it('Should divide the actual cost of the works once they are finished', async () => {
    expect((await spend(600, { budget: works._id })).status).to.equal(200);
    const finished = await books.call('PUT', '/budget/' + works._id + '/finish');
    expect(finished.status, JSON.stringify(finished.data)).to.equal(200);
    // The works cost 1500 instead of 2000: the owners get 500 back
    expect(await books.getBalances()).to.deep.equal({ '105': 100, '401': 2500, '450-1': -554, '450-2': -1036, '512-01': -1010 });
    expectCode(await books.call('PUT', '/budget/' + works._id + '/finish'), 'works_finished');
    expectCode(await spend(10, { budget: works._id }), 'works_finished');
    expectCode(await books.call('DELETE', '/budget/' + works._id), 'budget_used');
    const { openworks, works: yearly, situation } = await getStatements((await books.getExercise())._id);
    expect(openworks.lines).to.deep.equal([]);
    expect(yearly.total).to.include({ done: 600, called: 0 });
    expect(situation.funds.map(({ code }) => code)).to.deep.equal(['105', '12']); // The 12 only for the previous year
  });

  it('Should confirm the expected expenses on their date', async () => {
    const { default: container } = await import('../../container.js');
    const other = await createCondominium();
    const mine = getBooks(other);
    await mine.call('POST', '/expense', { category, label: 'Later', fromdate: new Date(Date.now() + 5 * 86400000).toISOString(), amount: 100, frequency: once, division: fraction });
    expect((await mine.getEntries()).every(({ state }) => state === 'draft')).to.equal(true);
    await mine.age(10);
    await container.get('accounting').confirmDueEntries();
    expect(await mine.getBalances()).to.deep.equal({ '401': 100, '450-1': -60, '450-2': -40 });
  });
});
