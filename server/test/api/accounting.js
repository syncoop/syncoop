import { expect } from 'chai';
import { api, createCondominium, waitFor } from '../helpers.js';

describe('Accounting API', () => {
  let c;
  let token;
  let exercise;
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
  });

  it('Should filter accounting numbers by class and parent', async () => {
    const all = await api('GET', '/accounting/numbers?region=fr', { token });
    const financial = await api('GET', '/accounting/numbers/financial?region=fr', { token });
    expect(financial.data.length).to.be.within(1, all.data.length - 1);
    const parent = financial.data.find((number) => number.code === '51');
    const children = await api('GET', '/accounting/numbers/financial/' + parent._id + '?region=fr', { token });
    expect(children.data.map((number) => number.code).sort()).to.deep.equal(['512', '514']);
  });

  it('Should have the same default accounts and expense categories in English', async () => {
    const getCodes = async (region) => (await api('GET', '/accounting/numbers?region=' + region, { token })).data.filter(({ condo }) => !condo).map(({ code, nclass, parent }) => [code, nclass, !!parent].join()).sort();
    expect((await api('POST', '/expense/category/defaults?region=xx', { token })).status).to.equal(400);
    await api('POST', '/expense/category/defaults?region=en', { token });
    const { data: list } = await api('GET', '/expense/categories?region=en', { token });
    expect(list.map(({ code, label }) => [code, label])).to.have.deep.members([['water', 'Water'], ['electricity', 'Electricity'], ['heating', 'Heating'], ['services', 'Management services and software'], ['agios', 'Bank charges']]);
    const codes = await getCodes('en');
    expect(codes).to.have.length(93).and.to.deep.equal(await getCodes('fr'));
    // Only what is missing is added
    await api('DELETE', '/expense/category/' + list[0]._id, { token });
    expect((await api('POST', '/expense/category/defaults?region=en', { token })).data.map(({ code }) => code)).to.deep.equal([list[0].code]);
    expect(await getCodes('en')).to.deep.equal(codes);
  });

  it('Should open an exercise when creating a condominium', async () => {
    exercise = await waitFor(async () => {
      const res = await api('GET', c.base + '/accounting/exercise/current', { token });
      return res.data && res.data._id && res.data;
    }, 'No opened exercise');
    expect(exercise.state).to.equal('opened');
  });

  it('Should create, update, confirm and delete an entry', async () => {
    const numbers = (await api('GET', c.base + '/accounting/numbers', { token })).data;
    const entry = await api('POST', c.base + '/accounting/exercise/' + exercise._id + '/entry', {
      token,
      body: {
        label: 'Water', date: new Date().toISOString(), type: 'invoice', state: 'draft',
        splits: [
          { accountnumber: numbers.find((number) => number.code === '601')._id, debit: '10.5' },
          { accountnumber: numbers.find((number) => number.code === '401')._id, credit: '10.5' }
        ]
      }
    });
    expect(entry.status).to.equal(200);
    expect(entry.data.splits[0].debit).to.equal(10.5);
    const url = c.base + '/accounting/entry/' + entry.data._id;
    await api('PUT', url + '/state', { token, body: { state: 'confirmed' } });
    expect((await api('GET', url, { token })).data.state).to.equal('confirmed');
    const list = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token });
    expect(list.data).to.have.length(1);
    // Once confirmed, it stays in the books with another one which cancels it
    expect((await api('DELETE', url, { token })).data).to.include({ deleted: 0, reversed: 1 });
    const { data: both } = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token });
    expect(both.map(({ num }) => num)).to.deep.equal([1, 2]);
    expect(both[1]).to.include({ reversal: both[0]._id });
    expect(both[1].splits.map(({ credit, debit }) => [debit, credit])).to.deep.equal([[undefined, 10.5], [10.5, undefined]]);
  });

  it('Should create an expense and its accounting entries', async () => {
    await api('POST', '/expense/category/defaults', { token });
    const categories = await waitFor(async () => {
      const res = await api('GET', '/expense/categories?region=fr', { token });
      return res.data.length >= 4 && res.data;
    }, 'No expense category');
    const expense = await api('POST', c.base + '/expense', {
      token,
      body: {
        category: categories.find((category) => category.code === 'water')._id,
        label: 'Water', fromdate: new Date(Date.now() + 86400000).toISOString(), amount: 100,
        frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' }
      }
    });
    expect(expense.status).to.equal(200);
    // The invoice, its payment and one detail per estate
    const entries = await waitFor(async () => {
      const res = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token });
      const list = res.data.filter(({ expense }) => expense);
      return list.length === 4 && list;
    }, 'Missing expense entries');
    expect(entries.filter((entry) => entry.type === 'detail').map((entry) => entry.splits[0].debit).sort()).to.deep.equal([40, 60]);
  });

  it('Should publish a fundraising', async () => {
    const budget = await api('POST', c.base + '/budget', { token, body: { label: 'Yearly', type: 'regular', amount: 1200, division: { type: 'fraction' } } });
    expect(budget.status).to.equal(200);
    const fundraising = await api('POST', c.base + '/fundraising', { token, body: { label: 'Call', budgets: [budget.data._id], splits: 2 } });
    expect(fundraising.status).to.equal(200);
    const url = c.base + '/fundraising/' + fundraising.data._id;
    await api('PUT', url + '/state', { token, body: { state: 'published' } });
    const res = await api('GET', url, { token });
    expect(res.data.state).to.equal('published');
    expect(res.data.splits).to.have.length(2);
    expect(res.data.splits[0].entries).to.have.length(2);
  });
});
