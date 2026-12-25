import { expect } from 'chai';
import { api, createCondominium, waitFor } from '../helpers.js';

describe('Accounting balances', () => {
  let c;
  let token;
  let exercise;
  let numbers;
  const number = (code) => numbers.find((n) => n.code === code)._id;
  const account = async (code, withEntries) => (await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/number/' + number(code) + '/account' +
    (withEntries ? '?withEntries=' + encodeURIComponent(JSON.stringify(withEntries)) : ''), { token })).data;
  const balance = async (code) => (await account(code)).balance;
  const createEntry = async (state, debit, credit, amount) => {
    const res = await api('POST', c.base + '/accounting/exercise/' + exercise._id + '/entry', {
      token,
      body: {
        label: 'Entry', date: new Date().toISOString(), state,
        splits: [{ accountnumber: number(debit), debit: amount }, { accountnumber: number(credit), credit: amount }]
      }
    });
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    return c.base + '/accounting/entry/' + res.data._id;
  };

  beforeEach(async () => {
    c = await createCondominium();
    token = c.admin.token;
    exercise = await waitFor(async () => {
      const res = await api('GET', c.base + '/accounting/exercise/current', { token });
      return res.data && res.data._id && res.data;
    }, 'No opened exercise');
    numbers = (await api('GET', c.base + '/accounting/numbers', { token })).data;
  });

  it('Should start at zero, with an account for each estate', async () => {
    for (const code of ['512-01', '450-1', '450-2']) {
      const data = await account(code);
      expect(data._id, code).to.be.a('string');
      expect(data.balance, code).to.include({ initial: 0, current: 0, forecast: 0 });
    }
  });

  it('Should only list the accounting numbers of the condominium', async () => {
    expect(new Set(numbers.map((n) => n._id)).size).to.equal(numbers.length);
    expect(numbers.filter((n) => n.condo && n.condo !== c.condo._id)).to.deep.equal([]);
    expect(numbers.filter((n) => n.condo).map((n) => n.code).sort()).to.deep.equal(['450-1', '450-2', '512-01']);
  });

  it('Should follow the state of the entries', async () => {
    await createEntry('confirmed', '601', '401', 0.1);
    await createEntry('confirmed', '601', '401', 0.2);
    expect(await balance('601')).to.include({ current: -0.3, forecast: -0.3 });
    expect(await balance('401')).to.include({ current: 0.3, forecast: 0.3 });

    const url = await createEntry('draft', '601', '401', 100);
    expect(await balance('601')).to.include({ current: -0.3, forecast: -100.3 });
    await api('PUT', url + '/state', { token, body: { state: 'confirmed' } });
    expect(await balance('601')).to.include({ current: -100.3, forecast: -100.3 });
    const removal = await api('DELETE', url, { token });
    expect(removal.data, JSON.stringify(removal.data)).to.include({ reversed: 1 });
    expect(await balance('601')).to.include({ current: -0.3, forecast: -0.3 });

    const canceled = await createEntry('draft', '601', '401', 50);
    await api('PUT', canceled + '/state', { token, body: { state: 'canceled' } });
    expect((await account('601', {})).balance).to.include({ current: -0.3, forecast: -0.3, sumdebit: 100.3, sumcredit: 100 });
  });

  it('Should keep the balance right when a draft is modified', async () => {
    const url = await createEntry('draft', '601', '401', 100);
    const { data: entry } = await api('GET', url, { token });
    const res = await api('PUT', url, {
      token,
      body: { ...entry, splits: [{ accountnumber: number('601'), debit: '20', credit: '' }, { accountnumber: number('401'), debit: null, credit: '20' }] }
    });
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    expect(await balance('601')).to.include({ current: 0, forecast: -20 });
    expect((await account('601', { fromdate: new Date(Date.now() - 86400000) })).refs.history).to.have.length(1);
  });

  it('Should update the balance shown on the estates', async () => {
    await createEntry('confirmed', '450-1', '701', 60);
    const { data } = await api('GET', c.base + '/estate/' + c.estates[0]._id + '?withRefs=true', { token });
    expect(data.refs.account._id).to.be.a('string');
    expect(data.refs.account.balance.current).to.equal(-60);
  });

  it('Should split a recurring expense between the estates each month', async () => {
    await api('POST', '/expense/category/defaults', { token });
    const categories = await waitFor(async () => {
      const res = await api('GET', '/expense/categories?region=fr', { token });
      return res.data.length >= 4 && res.data;
    }, 'No expense category');
    const from = new Date();
    from.setUTCDate(1);
    from.setUTCMonth(from.getUTCMonth() + 1);
    const to = new Date(from);
    to.setUTCMonth(to.getUTCMonth() + 2);
    const expense = await api('POST', c.base + '/expense', {
      token,
      body: {
        category: categories.find((category) => category.code === 'water')._id,
        label: 'Water', fromdate: from.toISOString(), todate: to.toISOString(), amount: 100,
        frequency: { type: 'monthly', factor: 1 }, division: { type: 'fraction' }
      }
    });
    expect(expense.status, JSON.stringify(expense.data)).to.equal(200);
    const entries = await waitFor(async () => {
      const res = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token });
      return res.data.length === 12 && res.data;
    }, 'Missing expense entries');
    const months = (type) => entries.filter((e) => e.type === type).map((e) => e.date.slice(0, 7)).sort();
    const invoices = months('invoice');
    expect(new Set(invoices).size).to.equal(3);
    expect(months('detail')).to.deep.equal(invoices.flatMap((m) => [m, m]));
    expect(await balance('450-1')).to.include({ current: 0, forecast: -180 });
    expect(await balance('450-2')).to.include({ current: 0, forecast: -120 });
  });

  it('Should keep running when an expense is modified', async () => {
    const { data: categories } = await api('GET', '/expense/categories?region=fr', { token });
    const { data: expense } = await api('POST', c.base + '/expense', {
      token,
      body: {
        category: categories.find((category) => category.code === 'water')._id,
        label: 'Water', fromdate: new Date().toISOString(), amount: 100, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' }
      }
    });
    await api('PUT', c.base + '/expense/' + expense._id, { token, body: { ...expense, label: 'Cold water' } });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect((await api('GET', '/')).status).to.equal(200);
  });
});
