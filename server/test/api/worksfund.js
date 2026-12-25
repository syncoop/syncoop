import { expect } from 'chai';
import { expectCode, getBooks } from '../books.js';
import { createCondominium } from '../helpers.js';

const fraction = { type: 'fraction' };
const today = () => new Date().toISOString();

describe('Works fund and approval of the accounts', () => {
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
});
