import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, waitFor } from '../helpers.js';

describe('Estate shares', () => {
  let c;
  let token;
  let category;

  before(async () => {
    c = await createCondominium();
    await api('POST', '/expense/category/defaults', { token: c.admin.token });
    await waitFor(async () => (await api('GET', '/expense/categories?region=fr', { token: c.admin.token })).data.length >= 4);
  });

  beforeEach(async () => {
    c = await createCondominium();
    token = c.admin.token;
    category = (await api('GET', '/expense/categories?region=fr', { token })).data.find((cat) => cat.code === 'water')._id;
    await waitFor(async () => (await api('GET', c.base + '/accounting/exercise/current', { token })).data?._id);
  });

  const setShares = (shares, base = c.base) => api('PUT', base + '/estates/shares', { token, body: { estates: shares } });
  const clearShare = (index, field = 'fraction') => setShares([{ _id: c.estates[index]._id, [field]: 0 }]);
  const createExpense = (division) => api('POST', c.base + '/expense', {
    token,
    body: { category, label: 'Water', fromdate: new Date(Date.now() + 86400000).toISOString(), amount: 100, frequency: { type: 'once', factor: 1 }, division }
  });
  const getDetails = async () => {
    const { data: exercise } = await api('GET', c.base + '/accounting/exercise/current', { token });
    const { data } = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token });
    return data.filter((entry) => entry.type === 'detail').map((entry) => entry.splits[0].debit).sort((a, b) => a - b);
  };
  const expectMissing = (res, field, nums) => {
    expect(res.status, JSON.stringify(res.data)).to.equal(422);
    expect(res.data).to.include({ code: 'estate_shares_missing', field });
    expect(res.data.estates.map((estate) => estate.num)).to.deep.equal(nums);
    expect(res.data.message).to.include(nums.join(', '));
  };

  it('Should share correctly after an estate was saved from the form, which sends texts', async () => {
    for (const [i, fraction] of [[0, '600'], [1, '400']]) {
      const { data: estate } = await api('GET', c.base + '/estate/' + c.estates[i]._id, { token });
      const res = await api('POST', c.base + '/estate/' + estate._id, { token, body: { ...estate, fraction, area: '50', resident: '1' } });
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
    }
    expect((await createExpense({ type: 'fraction' })).status).to.equal(200);
    expect(await getDetails()).to.deep.equal([40, 60]);
  });

  it('Should refuse an expense when the share of an estate is missing', async () => {
    await clearShare(1);
    expectMissing(await createExpense({ type: 'fraction' }), 'fraction', [2]);
    expect((await api('GET', c.base + '/expenses', { token })).data).to.have.length(0);
    expect(await getDetails()).to.deep.equal([]);
    // The other estates, or another division, can still be used
    expect((await createExpense({ type: 'fraction', estates: [c.estates[0]._id] })).status).to.equal(200);
    expect((await createExpense({ type: 'equal' })).status).to.equal(200);
    expect(await getDetails()).to.deep.equal([50, 50, 100]);
  });

  it('Should only require residents when nobody is defined', async () => {
    await clearShare(0, 'resident');
    expect((await createExpense({ type: 'resident' })).status).to.equal(200);
    expect(await getDetails()).to.deep.equal([0, 100]);
    await clearShare(1, 'resident');
    expectMissing(await createExpense({ type: 'resident' }), 'resident', [1, 2]);
  });

  it('Should call for the exact amount of the budgets', async () => {
    await setShares([{ _id: c.estates[0]._id, fraction: 100 }, { _id: c.estates[1]._id, fraction: 200 }]);
    const budgets = [];
    for (const amount of [1000, 100.01]) {
      budgets.push((await api('POST', c.base + '/budget', { token, body: { label: 'B' + amount, type: 'regular', amount, division: { type: 'fraction' } } })).data._id);
    }
    const { data: { _id } } = await api('POST', c.base + '/fundraising', { token, body: { label: 'Call', budgets, splits: 3 } });
    const url = c.base + '/fundraising/' + _id;
    const { data: draft } = await api('GET', url, { token });
    expect(draft.splits.map((split) => split.amounts)).to.deep.equal([[333.34, 33.34], [333.33, 33.34], [333.33, 33.33]]);
    expect((await api('PUT', url + '/state', { token, body: { state: 'published' } })).status).to.equal(200);
    const { data: { splits } } = await api('GET', url, { token });
    let cents = 0;
    for (const entry of splits.flatMap((split) => split.entries)) {
      const { data } = await api('GET', c.base + '/accounting/entry/' + entry.accountingentries[0], { token });
      const [owner, ...lines] = data.splits;
      expect(Math.round(owner.debit * 100)).to.equal(lines.reduce((sum, line) => sum + Math.round(line.credit * 100), 0));
      cents += Math.round(owner.debit * 100);
    }
    expect(cents).to.equal(110001);
  });

  it('Should refuse to publish a fundraising when a share is missing, and accept it once completed', async () => {
    await clearShare(0);
    const { data: budget } = await api('POST', c.base + '/budget', { token, body: { label: 'Yearly', type: 'regular', amount: 1200, division: { type: 'fraction' } } });
    const { data: fundraising } = await api('POST', c.base + '/fundraising', { token, body: { label: 'Call', budgets: [budget._id], splits: 2 } });
    const url = c.base + '/fundraising/' + fundraising._id;
    expectMissing(await api('PUT', url + '/state', { token, body: { state: 'published' } }), 'fraction', [1]);
    expect((await api('GET', url, { token })).data.state).to.equal('draft');
    await setShares([{ _id: c.estates[0]._id, fraction: 600 }]);
    expect((await api('PUT', url + '/state', { token, body: { state: 'published' } })).status).to.equal(200);
    expect((await api('GET', url, { token })).data.splits[0].entries).to.have.length(2);
  });

  it('Should update the shares together, or none of them', async () => {
    const res = await setShares([{ _id: c.estates[0]._id, area: '80', fraction: '700', resident: '3' }, { _id: c.estates[1]._id, fraction: 300 }]);
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    const get = async (i) => (await api('GET', c.base + '/estate/' + c.estates[i]._id, { token })).data;
    expect(await get(0)).to.include({ area: 80, fraction: 700, resident: 3, num: 1 });
    expect(await get(1)).to.include({ area: 50, fraction: 300, resident: 1 });

    const other = await createCondominium();
    for (const invalid of [{ _id: c.estates[1]._id, fraction: -1 }, { _id: c.estates[1]._id, num: 9 }, { _id: other.estates[0]._id, fraction: 1 }]) {
      expect((await setShares([{ _id: c.estates[0]._id, fraction: 1 }, invalid])).status).to.not.equal(200);
      expect(await get(0)).to.include({ fraction: 700 });
    }
    expect((await api('PUT', other.base + '/estates/shares', { token, body: { estates: [] } })).status).to.equal(401);
    expect((await context.db.collection('estates').countDocuments({ fraction: 1, condo: { $in: [new ObjectId(c.condo._id), new ObjectId(other.condo._id)] } }))).to.equal(0);
  });
});
