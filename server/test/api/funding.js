import { expect } from 'chai';
import { expectCode, getBooks } from '../books.js';
import { api, config, createCondominium, createUser, localDay } from '../helpers.js';

const once = { type: 'once', factor: 1 };
const fraction = { type: 'fraction' };
const today = () => new Date().toISOString();
const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString();

/** A condominium with what the tests write in its books. */
async function prepare() {
  const c = await createCondominium();
  const books = getBooks(c);
  const category = await books.getCategory();
  const ok = async (method, path, body) => {
    const { status, data } = await books.call(method, path, body);
    expect(status, method + ' ' + path + ' ' + JSON.stringify(data)).to.equal(200);
    return data;
  };
  return {
    c, books, ok,
    createBudget: (label, type, amount) => ok('POST', '/budget', { label, type, amount, division: fraction }),
    spend: (amount, values) => ok('POST', '/expense', { category, label: 'Expense', fromdate: today(), amount, frequency: once, division: fraction, ...values }),
    async call(...budgets) {
      const { _id } = await ok('POST', '/fundraising', { label: 'Call', budgets: budgets.map((budget) => budget._id), splits: 1 });
      await ok('PUT', '/fundraising/' + _id + '/state', { state: 'published' });
      for (const { _id: entry } of (await books.getEntries()).filter(({ type, state }) => type === 'fundraising' && state === 'draft')) {
        await ok('PUT', '/accounting/entry/' + entry + '/state', { state: 'confirmed' });
      }
    }
  };
}

describe('Loans and subsidies', () => {
  let t;
  let works;
  let subsidy;
  let loan;
  let year;
  const receive = (funding, amount) => t.books.call('POST', '/funding/' + funding._id + '/receipt', { date: today(), amount });
  const find = async ({ _id }) => (await t.books.get('/fundings')).find((funding) => funding._id === _id);

  before(async () => {
    t = await prepare();
    works = await t.createBudget('Facade', 'exceptional', 10000);
    await t.call({ ...works }); // 10000 is called, then reduced by what follows
  });

  it('Should refuse what is not possible', async () => {
    const regular = await t.createBudget('Year', 'regular', 1);
    const values = { type: 'subsidy', label: 'Region', amount: 100, date: today(), source: 'local', division: fraction };
    expectCode(await t.books.call('POST', '/funding', values), 'funding_works');
    expectCode(await t.books.call('POST', '/funding', { ...values, budget: regular._id }), 'funding_works');
    expectCode(await t.books.call('POST', '/funding', { ...values, budget: works._id, date: inDays(3) }), 'date_future');
    expectCode(await t.books.call('POST', '/funding', { ...values, budget: works._id, date: inDays(-800) }), 'entry_date');
    expect((await t.books.call('POST', '/funding', { ...values, budget: works._id, amount: 0 })).status).to.equal(400);
    expect((await t.books.call('POST', '/funding', { ...values, type: 'loan', budget: works._id })).status).to.equal(400);
    expect(await t.books.get('/fundings')).to.deep.equal([]);
  });

  it('Should cancel the entries of a mistake', async () => {
    const before = await t.books.getBalances();
    const wrong = await t.ok('POST', '/funding', { type: 'subsidy', label: 'Wrong', amount: 100, date: today(), source: 'state', budget: works._id });
    expect(await t.books.getBalances()).to.include({ '131': 100, '441': -100 });
    const entry = (await t.books.getEntries()).find(({ funding }) => funding === wrong._id);
    expectCode(await t.books.call('DELETE', '/accounting/entry/' + entry._id), 'entry_linked');
    expect((await receive(wrong, 40)).status).to.equal(200);
    expectCode(await t.books.call('DELETE', '/budget/' + works._id), 'budget_used');
    await t.ok('DELETE', '/funding/' + wrong._id);
    expect(await t.books.getBalances()).to.deep.equal(before);
    expect(await t.books.get('/fundings')).to.deep.equal([]);
  });

  it('Should record the money of a loan and of a subsidy', async () => {
    // From here on another condominium, with the figures which are calculated by hand below
    t = await prepare();
    const first = await t.createBudget('Facade', 'exceptional', 2000);
    await t.call(first);
    works = await t.ok('PUT', '/budget/' + first._id, { label: 'Facade', type: 'exceptional', amount: 10000, division: fraction }).then(() => first);
    subsidy = await t.ok('POST', '/funding', { type: 'subsidy', label: 'Region', amount: 2000, date: today(), source: 'local', budget: works._id });
    loan = await t.ok('POST', '/funding', { type: 'loan', label: 'Bank', amount: 6000, date: today(), rate: 0, count: 3, every: 12, firstdate: inDays(30), budget: works._id });
    expectCode(await receive(loan, 6001), 'funding_amount');
    expectCode(await t.books.call('PUT', '/budget/' + works._id + '/finish'), 'works_loan');
    expect((await receive(loan, 6000)).status).to.equal(200);
    expect((await receive(subsidy, 500)).status).to.equal(200);
    await t.spend(4000, { budget: works._id });
    expect(await find(loan)).to.include({ received: 6000, expected: 0, remaining: 6000, done: 0 });
    expect(await find(subsidy)).to.include({ received: 500, expected: 1500 });
    await t.books.age();
    year = await t.books.getExercise();
  });

  // Year 1: 2000 called, 2000 repaid to the bank by the owners, 4000 of works out of 10000, so 40% of the subsidy is an income
  const EXPECTED = { '12': 4800, '131': 1200, '401': 4000, '443': -1500, '450-1': -2400, '450-2': -1600, '512-01': -4500 };

  it('Should close the year with the works waiting', async () => {
    await t.ok('PUT', '/accounting/exercise/' + year._id + '/state', { state: 'closed' });
    expect(await t.books.getBalances(year._id)).to.deep.equal(EXPECTED);
    expect(await t.books.getBalances()).to.deep.equal(EXPECTED);
    const { situation, management, works: yearly, openworks } = await t.books.get('/accounting/exercise/' + year._id + '/statements');
    expect(situation.loans).to.deep.equal([{ label: 'Bank', amount: 4000, previous: 0 }]);
    expect(situation.totals.treasury.amount + situation.totals.claims.amount).to.equal(situation.totals.funds.amount + situation.totals.debts.amount);
    expect(management.works.income.lines.map(({ code, actual }) => [code, actual])).to.deep.equal([['702', 2000], ['704', 2000], ['711', 800], ['712', 6000]]);
    expect(management.works.expenses.total.actual).to.equal(6000);
    expect(management.works.balance.actual).to.equal(4800);
    expect(yearly.total).to.include({ done: 6000, called: 10800, balance: 4800 });
    expect(openworks.total).to.include({ voted: 10000, done: 4000, called: 8800, balance: 4800, expected: 1500 });
    const { details } = openworks.lines[0];
    expect(details.filter(row => row.field === 'called').map(row => [row.code, row.amount]).sort())
      .to.deep.equal([['702', 2000], ['711', 800], ['712', 6000]]);
    expect(details.find(row => row.field === 'expected')).to.include({ label: 'Region', amount: 1500 });
    for (const row of details.filter(row => row.field !== 'voted')) expect(row.date).to.match(/^\d{4}-\d{2}-\d{2}$/);
    expectCode(await t.books.call('DELETE', '/funding/' + loan._id), 'funding_used');
  });

  it('Should give the same statements before and after the closing', async () => {
    const other = await prepare();
    const budget = await other.createBudget('Roof', 'exceptional', 1000);
    await other.ok('POST', '/funding', { type: 'subsidy', label: 'State', amount: 300, date: today(), source: 'state', budget: budget._id });
    await other.spend(333, { budget: budget._id });
    await other.books.age();
    const { _id } = await other.books.getExercise();
    const path = '/accounting/exercise/' + _id;
    const before = await other.books.get(path + '/statements');
    await other.ok('PUT', path + '/state', { state: 'closed' });
    const after = await other.books.get(path + '/statements');
    ['situation', 'management', 'keysplit', 'works', 'openworks'].forEach((name) => expect(after[name], name).to.deep.equal(before[name]));
    expect((await other.books.getBalances())['131']).to.equal(200.1); // 300 - 33.3%
  });

  it('Should divide what the works really cost to the owners', async () => {
    await t.spend(5000, { budget: works._id });
    await t.ok('PUT', '/budget/' + works._id + '/finish');
    // 9000 of works, less 6000 of loan and 2000 of subsidy, plus 2000 already repaid: 3000, by 60% and 40%
    expect(await t.books.getBalances()).to.deep.equal({ '401': 9000, '443': -1500, '450-1': -1800, '450-2': -1200, '512-01': -4500 });
    // The rest of the subsidy is never paid: the owners pay it
    await t.ok('PUT', '/funding/' + subsidy._id + '/settle');
    expect(await t.books.getBalances()).to.deep.equal({ '401': 9000, '450-1': -2700, '450-2': -1800, '512-01': -4500 });
    expectCode(await t.books.call('PUT', '/funding/' + subsidy._id + '/settle'), 'funding_settled');
  });

  it('Should write the next payments on their date, only once', async () => {
    const { default: container } = await import('../../container.js');
    await t.books.age(40); // The second payment was in 29 days
    await container.get('funding').recordAllPayments();
    await container.get('funding').recordAllPayments();
    expect(await t.books.getBalances()).to.deep.equal({ '401': 9000, '450-1': -3900, '450-2': -2600, '512-01': -2500, '661': -2000, '704': 2000 });
    expect(await find(loan)).to.include({ remaining: 2000, done: 2 });
  });

  it('Should reduce a subsidy during the works, and continue an old loan', async () => {
    const other = await prepare();
    const budget = await other.createBudget('Roof', 'exceptional', 1000);
    const { _id } = await other.ok('POST', '/funding', { type: 'subsidy', label: 'State', amount: 300, date: today(), source: 'state', budget: budget._id });
    await other.ok('POST', '/funding/' + _id + '/receipt', { date: today(), amount: 100 });
    await other.ok('PUT', '/funding/' + _id + '/settle');
    expect(await other.books.getBalances()).to.deep.equal({ '131': 100, '512-01': -100 });
    // Two payments before this year, one today and one next year
    await other.ok('POST', '/funding', { type: 'loan', label: 'Old', amount: 400, date: inDays(-800), rate: 0, count: 4, every: 12, firstdate: new Date(new Date().setUTCFullYear(new Date().getUTCFullYear() - 2)).toISOString() });
    expect(await other.books.getBalances()).to.deep.equal({ '131': 100, '450-1': -60, '450-2': -40, '661': -100, '704': 100 });
    const old = (await other.books.get('/fundings')).find(({ label }) => label === 'Old');
    expect(old).to.include({ done: 3, remaining: 100 });
  });
});

describe('Sale of an estate', () => {
  let t;
  let seller;
  let path;

  before(async () => {
    t = await prepare();
    path = '/estate/' + t.c.estates[0]._id;
    seller = await createUser();
    await t.ok('POST', path + '/owner', { type: 'user', user: { email: seller.email } });
    await t.call(await t.createBudget('Year', 'regular', 1200), await t.createBudget('Roof', 'exceptional', 2000), await t.createBudget('Fund', 'worksfund', 100));
    await t.spend(1000);
    expect((await t.books.write('450-1', '103', 100)).status).to.equal(200);
    await t.ok('POST', '/accounting/receipt', { from: 'owner', estate: t.c.estates[0]._id, amount: 500, date: today(), label: 'Payment' });
  });

  it('Should give what the seller owes', async () => {
    const sale = await t.ok('POST', path + '/sale', { date: today(), litigation: 'None', guarantee: 12 });
    // Called for the estate: 720 for the year, 1200 of works, 60 for the fund and 100 of advance. The payment goes to the year first
    expect(sale.figures.due).to.deep.equal({ regular: 220, works: 1200, worksfund: 60, loan: 0, advance: 100, previous: 0, other: 0 });
    expect(sale.figures).to.deep.include({ overpaid: 0, advances: 100, worksfund: 60, loans: [], years: [] });
    expect(sale.sellers).to.deep.equal([{ user: seller._id, name: 'John Doe' }]);
    expect(await t.ok('GET', '/sale/' + sale._id)).to.include({ guarantee: 12, litigation: 'None' });
    expect((await t.ok('GET', path + '/sales')).map(({ _id }) => _id)).to.deep.equal([sale._id]);
    // The other owners do not see it
    expect((await api('GET', t.c.base + '/sale/' + sale._id, { token: seller.token })).status).to.equal(401);
  });

  it('Should give the figures before the promise of sale', async () => {
    const { kind, figures } = await t.ok('POST', path + '/sale', { kind: 'before', date: today() });
    expect(kind).to.equal('before');
    expect(figures.lastfund).to.equal(60);
    // No year is closed: the unpaid amounts are the ones of today
    expect(figures.condominium.closed).to.equal(false);
    expect(figures.condominium.unpaid).to.be.greaterThan(0);
    expect(figures.condominium.suppliers).to.be.a('number');
  });

  it('Should charge the statement to the seller, only once', async () => {
    const { _id } = await t.ok('POST', path + '/sale', { date: today() });
    expectCode(await t.books.call('POST', '/sale/' + _id + '/fee', { amount: 381 }), 'sale_fee_amount');
    const before = (await t.books.getBalances())['450-1'];
    expect((await t.ok('POST', '/sale/' + _id + '/fee', { amount: 380 })).fee.amount).to.equal(380);
    expect((await t.books.getBalances())['450-1']).to.equal(before - 380);
    expectCode(await t.books.call('POST', '/sale/' + _id + '/fee', { amount: 10 }), 'sale_fee_twice');
    expectCode(await t.books.call('DELETE', '/sale/' + _id), 'sale_fee_remove');
    expect(await t.ok('DELETE', '/sale/' + _id + '/fee')).to.not.have.property('fee');
    expect((await t.books.getBalances())['450-1']).to.equal(before);
    await t.ok('DELETE', '/sale/' + _id);
  });

  it('Should separate the accounts of the seller and of the buyer', async () => {
    const guest = { contact: { firstname: 'New', lastname: 'Owner' } };
    expectCode(await t.books.call('POST', path + '/owner', { type: 'guest', guest, date: inDays(2), settle: true }), 'date_future');
    const { settled } = await t.ok('POST', path + '/owner', { type: 'guest', guest, date: today(), settle: true });
    expect(settled).to.deep.equal({ account: '450-1-A1', amount: 1480 });
    // The buyer only has the actual expenses of the year until its closing, 600, and the advance to pay again
    const balances = await t.books.getBalances();
    expect(balances).to.include({ '450-1-A1': -1480, '450-1': -700 });
    const { owners } = await t.ok('GET', path);
    expect(owners).to.have.length(2);
    expect(owners[0].toDate).to.equal(owners[1].fromDate);
    // Nothing is due by the new owner, except the advance
    const { figures } = await t.ok('POST', path + '/sale', { date: today() });
    expect(Object.values(figures.due).reduce((sum, value) => sum + value, 0)).to.equal(100);
    // The notice of the notary comes after the sale: the claim is the one of the seller
    const claims = await t.ok('GET', path + '/sale/claims');
    expect(claims).to.include({ amount: 1480, separated: true });
    expect(claims.sellers).to.deep.equal([{ user: seller._id, name: 'John Doe' }]);
    const values = { kind: 'opposition', received: today(), claims: { recent: 1480 }, reason: 'Unpaid charges', domicile: 'At the syndic' };
    expectCode(await t.books.call('POST', path + '/sale', { ...values, received: inDays(2) }), 'date_future');
    expectCode(await t.books.call('POST', path + '/sale', { ...values, claims: {} }), 'opposition_empty');
    const opposition = await t.ok('POST', path + '/sale', values);
    expect(opposition.figures).to.include({ amount: 1480, deadline: inDays(15).slice(0, 10) + 'T00:00:00.000Z' });
    const isSuggested = async () => (await t.ok('GET', '/tasks')).suggestions.some(({ type }) => type === 'sale_opposition');
    expect(await isSuggested()).to.equal(true);
    expect((await t.ok('PUT', '/sale/' + opposition._id + '/sent', {})).sent).to.include(localDay());
    expect(await isSuggested()).to.equal(false);
    // What is called afterwards is for the buyer, and the seller pays their own account
    await t.call(await t.createBudget('More', 'regular', 100));
    expect((await t.books.write('512-01', '450-1-A1', 1480)).status).to.equal(200);
    const after = await t.books.getBalances();
    expect(after).to.not.have.property('450-1-A1');
    expect(after['450-1']).to.equal(-760);
  });

  it('Should close the year with the account of the seller', async () => {
    await t.books.age();
    const year = await t.books.getExercise();
    await t.ok('PUT', '/accounting/exercise/' + year._id + '/state', { state: 'closed' });
    // The provisions 1200 + 100 of the year are 300 more than the expenses: 180 for the buyer, less their call of 60 and their advance of 100
    expect((await t.books.getBalances())['450-1']).to.equal(20);
    const { figures } = await t.ok('POST', path + '/sale', { date: today() });
    expect(figures.years).to.deep.equal([{ label: year.label, budget: 780, current: 600, works: 0 }]);
    expect(figures.overpaid).to.equal(20);
  });
});

describe('Small condominium', () => {
  let t;
  const setSimplified = (simplified) => t.books.call('PUT', '/simplified', { simplified });

  before(async () => {
    t = await prepare();
  });

  it('Should list what was received and paid', async () => {
    const { _id } = await t.books.getExercise();
    await t.ok('POST', '/accounting/receipt', { from: 'owner', estate: t.c.estates[0]._id, amount: 500, date: today(), label: 'Payment' });
    await t.ok('POST', '/accounting/receipt', { from: 'insurance', amount: 50.5, date: today(), label: 'Water damage' });
    for (const body of [{ from: 'owner', amount: 5, date: today(), label: 'X' }, { from: 'other', amount: 0, date: today(), label: 'X' }, { from: 'bank', amount: 5, date: today(), label: 'X' }, { from: 'other', amount: 5, date: today(), label: ' ' }]) {
      expect((await t.books.call('POST', '/accounting/receipt', body)).status, JSON.stringify(body)).to.equal(400);
    }
    await t.spend(200);
    await t.spend(70);
    const payment = (await t.books.getEntries()).find(({ type, state, splits }) => type === 'payment' && state === 'draft' && splits[0].debit === 200);
    await t.ok('PUT', '/accounting/entry/' + payment._id + '/state', { state: 'confirmed' });
    const book = await t.books.get('/accounting/exercise/' + _id + '/cashbook');
    expect(book).to.include({ initial: 0, balance: 350.5 });
    expect(book.totals).to.deep.equal({ in: 550.5, out: 200 });
    expect(book.groups.map(({ code, in: received, out }) => [code, received, out])).to.deep.equal([['450', 500, 0], ['601', 0, 200], ['713', 50.5, 0]]);
    expect(book.debts.find(({ code }) => code === '401').amount).to.equal(70); // The invoice which is not paid
  });

  it('Should only be possible for a small condominium', async () => {
    expect(await t.books.get('/simplified')).to.include({ lots: 2, eligible: true, simplified: false });
    expect((await setSimplified(true)).status).to.equal(200);
    expect((await t.books.get('/properties')).simplified).to.equal(true);
    // Not with the other properties
    await t.ok('POST', '/properties', { name: 'Small', region: 'fr', simplified: false });
    expect((await t.books.get('/properties')).simplified).to.equal(true);

    for (const num of [3, 4, 5, 6]) {
      await t.ok('POST', '/estate', { type: 'appartment', num, area: 1, fraction: 2, resident: 1, owners: [], estateset: t.c.estateset._id });
    }
    expectCode(await setSimplified(true), 'simplified_refused');
    const number = await t.books.getNumber('601');
    for (const [year, amount] of [[2023, 14000], [2024, 15000], [2025, 15500]]) {
      await t.ok('PUT', '/accounting/voted/' + year, { lines: [{ number, amount }] });
    }
    expect(await t.books.get('/simplified')).to.include({ lots: 6, average: 14833.33, eligible: true });
    expect((await setSimplified(true)).status).to.equal(200);
  });
});

describe('Accepted texts', () => {
  it('Should use the same versions as the client', async () => {
    const { versions } = await import('../../../client/src/plugins/legal.js');
    const { default: server } = await import('../../config.js');
    expect(versions).to.deep.equal(server.legal);
    expect(config.legal).to.deep.equal(server.legal);
  });

  it('Should keep the proof of the accepted terms', async () => {
    const contact = { firstname: 'John', lastname: 'Doe', email: 'noterms@test.com' };
    const body = { username: 'noterms', password: 'long-secret-1', contact, language: 'en' };
    expectCode(await api('POST', '/auth/register', { body }), 'terms_required');
    expectCode(await api('POST', '/auth/register', { body: { ...body, terms: '2020-01-01' } }), 'terms_required');
    const user = await createUser();
    const profile = async () => (await api('GET', '/user/profile', { token: user.token })).data;
    const { terms } = await profile();
    expect(terms.version).to.equal(config.legal.terms);
    // The profile never changes it
    await api('POST', '/user/profile', { token: user.token, body: { contact: { ...contact, email: user.email }, terms: { version: 'x', date: today() } } });
    expect((await profile()).terms).to.deep.equal(terms);
    expectCode(await api('PUT', '/user/terms', { token: user.token, body: { version: 'x' } }), 'terms_required');
    expect((await api('PUT', '/user/terms', { token: user.token, body: { version: config.legal.terms } })).status).to.equal(200);
    expect((await profile()).terms.date).to.not.equal(terms.date);
  });

  it('Should require the data processing agreement of an association', async () => {
    const user = await createUser();
    const manager = await createUser();
    const address = { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
    expectCode(await api('POST', '/hoa', { token: user.token, body: { name: 'X', address } }), 'processing_required');
    const { data: hoa } = await api('POST', '/hoa', { token: user.token, body: { name: 'X', address, processing: config.legal.processing } });
    expect(hoa.processing).to.include({ version: config.legal.processing, user: user._id });
    await api('POST', '/hoa/' + hoa._id + '/manager', { token: user.token, body: { email: manager.email } });
    expect((await api('PUT', '/hoa/' + hoa._id + '/processing', { token: manager.token, body: { version: config.legal.processing } })).status).to.equal(401);
    expect((await api('PUT', '/hoa/' + hoa._id + '/processing', { token: user.token, body: { version: config.legal.processing } })).status).to.equal(200);
    const { processing, ...values } = hoa;
    expect((await api('POST', '/hoa/' + hoa._id + '/properties', { token: user.token, body: { ...values, name: 'Y', processing } })).status).to.equal(200);
  });
});
