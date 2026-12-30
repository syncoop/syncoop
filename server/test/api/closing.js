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

  if (process.env.TEST_ANNEX_PDF === '1') {
    it('Should render all five annexes from the closed accounts', async function () {
      this.timeout(150000);
      const { renderAnnexes } = await import('../annexes.js');
      const [position, management, keys, annual, ongoing] = await renderAnnexes(c, year._id);
      expect(position).to.include('854,00€').and.include('1 236,00€');
      expect(position.match(/Total 0,00€ 3 100,00€/g)).to.have.length(2);
      expect(management).to.include('1 210,00€').and.include('210,00€');
      expect(keys).to.include('990,00€').and.include('210,00€').and.match(/[-−] ?10,00€/);
      expect(management + keys).not.to.include('Approuvé');
      expect(annual).to.include('Roof 2 000,00€ 500,00€ 2 000,00€ 1 500,00€');
      expect(ongoing).to.include('Total 2 000,00€ 0,00€ 500,00€ 2 000,00€ 1 500,00€ 0,00€');
      expect(ongoing).to.include('Non renseignée');
    });
  }

  it('Should never change the closed year', async () => {
    const [entry] = await books.getEntries(year._id);
    expectCode(await books.write('601', '401', 5, { exercise: year._id, body: { date: year.todate } }), 'exercise_closed');
    expectCode(await books.call('DELETE', '/accounting/entry/' + entry._id), 'exercise_closed');
    expectCode(await books.call('DELETE', '/accounting/exercise/' + year._id), 'exercise_used');
    expectCode(await books.call('PUT', '/accounting/exercise/' + year._id, { label: 'X', fromdate: year.fromdate, todate: year.todate }), 'exercise_closed');
    expectCode(await close(), 'exercise_closed');
  });

  it('Should carry unfinished works through a second closing without distributing the surplus', async () => {
    const revision = await books.call('PUT', '/budget/' + works._id, {
      label: 'Roof revised', amount: 2300, type: 'exceptional', division: fraction, votedate: '2021-03-15'
    });
    expect(revision.status, JSON.stringify(revision.data)).to.equal(200);
    const original = await getStatements();
    for (const statement of [original.works, original.openworks]) {
      expect(statement.lines[0]).to.include({ label: 'Roof', voted: 2000, votedate: null, done: 500, balance: 1500 });
    }
    await confirmCalls();
    expect((await spend(400, { budget: works._id })).status).to.equal(200);
    await books.age();
    year = await books.getExercise();
    const before = await getStatements();
    expect(before.works.total).to.include({ voted: 2300, called: 0, done: 400, balance: -400 });
    expect(before.openworks.lines[0].votedate).to.equal('2021-03-15');
    expect(before.openworks.total).to.include({ voted: 2300, called: 2000, done: 900, balance: 1100 });
    expect(before.situation.funds.find(line => line.code === '12')).to.include({ previous: 1500, amount: 1100 });
    expect(before.management.works.balance.actual).to.equal(before.works.total.balance);
    expect(before.management.current.balance.previous).to.equal(before.keysplit.balance.previous);
    expect(before.keysplit.balance.previous).to.equal(210);
    const closed = await close();
    expect(closed.status, JSON.stringify(closed.data)).to.equal(200);
    const expected = { ...EXPECTED, '12': 1100, '401': 1900 };
    expect(await books.getBalances(year._id)).to.deep.equal(expected);
    expect(await books.getBalances()).to.deep.equal(expected);
    const next = await books.getExercise();
    const file = await books.get('/accounting/exercise/' + next._id + '/fec?validate=true');
    expect(file.validation, JSON.stringify(file.validation)).to.include({ valid: true, openingChecked: true });
  });

  if (process.env.TEST_ANNEX_PDF === '1') {
    it('Should distinguish annual and cumulative works on the second PDF', async function () {
      this.timeout(150000);
      const { renderAnnexes } = await import('../annexes.js');
      const [position, , , annual, ongoing] = await renderAnnexes(c, year._id);
      expect(position).to.include('1 500,00€ 1 100,00€');
      expect(annual).to.match(/Roof revised 2 300,00€ 400,00€ [-−] ?400,00€/);
      expect(ongoing).to.include('Roof revised 2 300,00€ 900,00€ 2 000,00€ 1 100,00€');
      expect(ongoing).to.include('15/03/2021');
    });
  }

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

describe('Works annexes by date, account and allocation key', () => {
  it('distinguishes a vote, an invoice and its payment, including unstarted projects', async function () {
    this.timeout(180000);
    const c = await createCondominium(new Date(Date.now() - 7 * 86400000));
    const books = getBooks(c);
    const category = await books.getCategory();
    const current = await books.getExercise();
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const post = async (path, body) => {
      const { status, data } = await books.call('POST', path, body);
      expect(status, JSON.stringify(data)).to.equal(200);
      return data;
    };
    const key = await post('/sharekey', { label: 'Ascenseur', shares: c.estates.map(({ _id }, index) => ({ item: _id, value: index + 1 })) });
    const create = label => post('/budget', { label, type: 'exceptional', amount: 5000, votedate: yesterday, division: fraction });
    expect((await books.call('POST', '/budget', {
      label: 'Invalid date', type: 'exceptional', amount: 5000, votedate: '2025-02-29', division: fraction
    })).status).to.equal(400);
    const works = await create('Ascenseur A');
    await create('Chantier sans facture');
    const invoice = (budget, amount, division) => post('/expense', {
      label: 'Travaux', budget, category, amount, division, fromdate: today, frequency: once
    });
    await invoice(works._id, 1234.56, { type: 'key', key: key._id });
    const entries = await books.getEntries();
    const payment = entries.find(entry => entry.type === 'payment' && entry.state === 'draft');
    expect(payment, JSON.stringify(entries)).to.exist;
    expect((await books.call('PUT', '/accounting/entry/' + payment._id + '/state', { state: 'confirmed' })).status).to.equal(200);
    await invoice(works._id, 75, { type: 'equal' });
    const path = '/accounting/exercise/' + current._id + '/statements';
    const { openworks, works: annual } = await books.get(path);
    expect(openworks.lines).to.have.length(2);
    expect(annual.lines).to.have.length(1);
    const line = openworks.lines.find(row => row.budget === works._id);
    expect(line).to.include({ voted: 5000, paid: 1234.56, done: 1309.56, balance: -1309.56 });
    expect(line.details.find(row => row.field === 'voted')).to.include({ date: yesterday, amount: 5000 });
    expect(line.details.find(row => row.field === 'paid')).to.include({ date: today, amount: 1234.56, group: key._id });
    expect(line.details.find(row => row.field === 'done' && row.group === key._id)).to.include({ date: today, code: '601', amount: 1234.56 });
    expect(line.details.find(row => row.field === 'done' && row.type === 'equal').amount).to.equal(75);
    if (process.env.TEST_ANNEX_PDF !== '1') return;
    for (let i = 1; i <= 20; i++) {
      const extra = await create('Lot-' + String(i).padStart(2, '0') + ' Réfection des façades et menuiseries extérieures');
      await invoice(extra._id, i * 10, fraction);
    }
    const { renderAnnexes } = await import('../annexes.js');
    const pages = await renderAnnexes(c, current._id, true);
    const text = pages.join(' ');
    const printedVote = yesterday.split('-').reverse().join('/');
    expect(text.split(printedVote).length - 1).to.be.at.least(43);
    expect(text).not.to.match(/\d{2}\/\d{2}\/\d{2} \d{2}/);
    expect(text).to.include('Ascenseur').and.include('1 234,56€').and.include('3 409,56€');
    for (let i = 1; i <= 20; i++) {
      const label = 'Lot-' + String(i).padStart(2, '0');
      expect(text.split(label).length - 1, label).to.equal(6);
    }
  });
});
