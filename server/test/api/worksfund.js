import { expect } from 'chai';
import { expectCode, getBooks } from '../books.js';
import { api, createUser, createCondominium } from '../helpers.js';

const fraction = { type: 'fraction' };
const today = () => new Date().toISOString();

describe('Works fund and approval of the accounts', () => {
  it('Tracks draft, scheduled and confirmed calls without mixing their budgets or counting receipts twice', async () => {
    const target = await createCondominium();
    const b = getBooks(target);
    const path = '/worksfund/ledger';
    const budgets = [];
    for (const [type, amount] of [['regular', 500], ['exceptional', 200], ['worksfund', 100]]) {
      budgets.push((await b.call('POST', '/budget', { type, label: type, amount, division: fraction })).data._id);
    }
    const create = async ids => (await b.call('POST', '/fundraising', { label: 'Call', budgets: ids, splits: 1 })).data._id;
    const mixed = await create(budgets);
    const regular = await create(budgets.slice(0, 1));
    const detail = ref => b.get(path + '?call=' + ref);
    expect((await b.get(path)).calls).to.have.length(1);
    const draftFund = await b.get(path);
    const pending = { planned: 100, called: 0, received: 0, remaining: 0, balance: 0 };
    expect(draftFund).to.include(pending);
    expect(draftFund.calls[0]).to.include({ _id: mixed, fundPlanned: 100, fundCalled: 0 });
    expect(await detail(regular)).to.include({ planned: 500, called: 0, state: 'draft' });
    expect((await detail(mixed)).lots.map(row => row.planned)).to.eql([480, 320]);
    expect((await getBooks(await createCondominium()).call('GET', path + '?call=' + mixed)).status).to.equal(404);
    const draft = await b.get('/fundraising/' + mixed);
    draft.splits[0].requestdate = new Date(Date.now() + 86400000);
    await b.call('PUT', '/fundraising/' + mixed, draft);
    await b.call('PUT', '/fundraising/' + mixed + '/state', { state: 'published' });
    expect(await detail(mixed)).to.include({ planned: 800, called: 0, state: 'published' });
    expect(await b.get(path)).to.include(pending);
    const { default: container } = await import('../../container.js');
    const { ObjectId } = await import('mongodb');
    const documents = container.get('document');
    const original = documents.generatePDF;
    try {
      documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
      await b.call('POST', '/fundraising/' + mixed + '/send', { index: 0 });
    } finally {
      documents.generatePDF = original;
    }
    const issued = await b.get(path);
    expect(issued).to.include({ planned: 0, called: 100, remaining: 100, balance: 0, unallocated: 0 });
    expect(issued.calls[0]).to.include({ fundPlanned: 0, fundCalled: 100 });
    expect(issued.lots.map(row => row.called)).to.eql([60, 40]);
    expect(await detail(mixed)).to.include({ planned: 0, called: 800, remaining: 800 });
    for (const entry of (await b.getEntries()).filter(row => row.type === 'fundraising')) {
      await b.call('PUT', '/accounting/entry/' + entry._id + '/state', { state: 'confirmed' });
    }
    await b.write('512-01', '450-1', 150);
    const result = await detail(mixed);
    expect(result.called).to.equal(800);
    expect(result.dates.map(row => row.called)).to.eql([500, 200, 100]);
    const put = (index, amount) => b.call('PUT', path, { type: 'receipt', call: mixed, key: result.receipts[index].key, amount });
    expect((await put(0, 100)).status).to.equal(200);
    expect((await put(2, 60)).status).to.equal(400);
    expect((await put(2, 50)).status).to.equal(200);
    expect(await detail(mixed)).to.include({ received: 150, remaining: 650 });
    const fund = await b.get(path);
    expect(fund).to.include({ planned: 0, received: 50, called: 100, remaining: 50, balance: 100 });
    expect((await b.call('PUT', path, { type: 'receipt', key: fund.receipts[0].key, amount: 1 })).status).to.equal(400);
  });
  let c;
  let books;
  let works;
  let year;
  const ok = async (method, path, body) => {
    const { status, data } = await books.call(method, path, body);
    expect(status, method + ' ' + path + ' ' + JSON.stringify(data)).to.equal(200);
    return data;
  };
  const use = (amount, values) => books.call('POST', '/funding', { type: 'worksfund', label: 'Fund', amount, date: today(), budget: works._id, division: fraction, ...values });

  before(async () => {
    c = await createCondominium();
    books = getBooks(c);
    year = await books.getExercise();
    works = await ok('POST', '/budget', { label: 'Roof', type: 'exceptional', amount: 1000, division: fraction });
  });

  it('Should only use what is in the fund, for works', async () => {
    expectCode(await use(100), 'fund_amount');
    await books.write('512-01', '105', 500);
    expect(await books.get('/worksfund')).to.deep.equal({ amount: 500 });
    expectCode(await use(500.01), 'fund_amount');
    expectCode(await use(100, { budget: undefined }), 'funding_works');
    expect((await use(0)).status).to.equal(400);
  });

  it('Should pay a part of the works instead of the owners', async () => {
    const fund = await ok('POST', '/funding', { type: 'worksfund', label: 'Fund', amount: 300, date: today(), budget: works._id, division: fraction });
    expect(await books.getBalances()).to.include({ 105: 200, 705: 300, '512-01': -500 });
    await ok('DELETE', '/funding/' + fund._id);
    expect(await books.getBalances()).to.deep.equal({ 105: 500, '512-01': -500 });
    await use(300);
    const ledger = await books.get('/worksfund/ledger');
    expect(ledger).to.include({ balance: 200, used: 300, unallocated: 500 });
    expect(ledger.lots.map(item => item.used)).to.eql([180, 120]);
    expect(ledger.movements.filter(item => !item.canceled)).to.have.length(2);
    const category = await books.getCategory();
    await ok('POST', '/expense', { category, label: 'Roof', fromdate: today(), amount: 1000, budget: works._id, frequency: { type: 'once', factor: 1 }, division: fraction });
    const { works: { lines: [line] } } = await books.get('/accounting/exercise/' + year._id + '/statements');
    expect(line).to.include({ done: 1000, called: 300, balance: -700 });
  });

  it('Should close the year, then record what the assembly decided', async () => {
    const approve = (body) => books.call('PUT', '/accounting/exercise/' + year._id + '/approval', body);
    expectCode(await approve({ state: 'approved', date: today() }), 'approval_open');
    for (const { _id } of (await books.getEntries()).filter(({ state }) => state === 'draft')) {
      await ok('PUT', '/accounting/entry/' + _id + '/state', { state: 'confirmed' });
    }
    await books.age();
    await ok('PUT', '/accounting/exercise/' + year._id + '/state', { state: 'closed' });
    const types = async () => (await books.get('/tasks')).suggestions.map(({ type }) => type);
    expect(await types()).to.include('exercise_approve');
    const balances = await books.getBalances(year._id);
    expect(balances).to.include({ 105: 200 });
    expectCode(await approve({ state: 'approved', date: new Date(Date.now() + 9 * 86400000).toISOString() }), 'approval_date');
    expect((await approve({ state: 'maybe', date: today() })).status).to.equal(400);
    expect((await approve({ state: 'approved', date: today(), assembly: c.condo._id })).status).to.equal(400);
    expect((await approve({ state: 'approved', date: today(), note: 'Unanimous' })).status).to.equal(200);
    expect((await books.get('/accounting/exercise/' + year._id)).approval).to.include({ state: 'approved', note: 'Unanimous' });
    expect(await types()).to.not.include('exercise_approve');
    expect(await books.getBalances(year._id)).to.deep.equal(balances);
    expect((await approve({})).status).to.equal(200);
    expect(await types()).to.include('exercise_approve');
  });

  it('Separates contributions from allocated receipts and interest, scoped to the condominium', async () => {
    const target = await createCondominium();
    const b = getBooks(target);
    const path = '/worksfund/ledger';
    const put = body => b.call('PUT', path, body);
    const owner = await createUser();
    await b.call('POST', '/estate/' + target.estates[0]._id + '/owner', { type: 'user', user: { email: owner.email } });
    expect((await api('GET', target.base + path, owner)).status).to.equal(404);
    const [bank] = await b.get('/bank');
    expect((await put({ type: 'account', account: bank._id })).status).to.equal(200);
    expect((await books.call('PUT', path, { type: 'account', account: bank._id })).status).to.equal(400);
    await b.write('450-1', '105', 60, { body: { type: 'fundraising' } });
    await b.write('512-01', '450-1', 100);
    await b.write('512-01', '105', 2);
    const { receipts: [receipt], interest: [gain] } = await b.get(path);
    expect(receipt.received).to.equal(0);
    expect((await put({ type: 'receipt', key: receipt.key, amount: 101 })).status).to.equal(400);
    expect((await put({ type: 'receipt', key: receipt.key, amount: 40 })).status).to.equal(200);
    expect((await put({ type: 'interest', key: gain.key, selected: true })).status).to.equal(200);
    const result = await b.get(path);
    expect(result).to.include({ balance: 62, earnings: 2, called: 60, received: 40 });
    expect(result.lots[0]).to.include({ net: 60, remaining: 20 });
    expect(result.reconciliation.books).to.equal(102);
  });
});
