import { expect } from 'chai';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';
import { createSCI } from '../sci.js';

describe('Accountants and share keys', () => {
  let c, token;
  beforeEach(async () => {
    c = await createCondominium();
    token = c.admin.token;
  });

  it('Should let an accountant see everything and change nothing', async () => {
    const accountant = await createUser();
    const hoa = '/hoa/' + c.hoa._id;
    const sci = await createSCI({ admin: c.admin, hoa: c.hoa });
    const { data: managers, status } = await api('POST', hoa + '/manager', { token, body: { email: accountant.email, role: 'accountant' } });
    expect(status, JSON.stringify(managers)).to.equal(200);
    expect(managers.map(({ accountant }) => !!accountant)).to.deep.equal([false, true]);
    const a = (method, path, body) => api(method, path, { token: accountant.token, body });
    expect((await a('GET', c.base + '/properties?withRefs=true')).data.refs.permissions).to.deep.equal(['read', 'audit']);
    expect((await a('GET', hoa + '/overview')).data.map(({ type }) => type)).to.deep.equal(['condominium', 'sci']);
    expect((await a('GET', sci.base + '/sci/operations')).data).to.have.length(2);
    for (const [method, path, body] of [
      ['POST', c.base + '/budget', { label: 'B', type: 'regular', amount: 1, division: { type: 'equal' } }], ['POST', c.base + '/properties', { name: 'X' }], ['DELETE', c.base],
      ['POST', sci.base + '/sci/property', { label: 'X', type: 'other' }], ['POST', hoa + '/properties', { name: 'X' }], ['POST', hoa + '/manager', { email: accountant.email }]
    ]) {
      expect((await a(method, path, body)).status, path).to.equal(401);
    }
    // A single role by person
    const again = await api('POST', hoa + '/manager', { token, body: { email: accountant.email } });
    expect(again.data.code).to.equal('manager_exists');
    expect((await api('POST', hoa + '/manager', { token, body: { email: accountant.email, role: 'other' } })).status).to.equal(400);
    expect((await api('DELETE', hoa + '/manager/' + accountant._id, { token })).data).to.have.length(1);
    expect((await a('GET', c.base + '/properties')).status).to.equal(401);
  });

  describe('Share keys', () => {
    let category, key;
    beforeEach(async () => {
      await api('POST', '/expense/category/defaults', { token });
      category = (await waitFor(async () => {
        const { data } = await api('GET', '/expense/categories?region=fr', { token });
        return data.length >= 4 && data;
      })).find(({ code }) => code === 'water')._id;
      await waitFor(async () => (await api('GET', c.base + '/accounting/exercise/current', { token })).data?._id);
      const res = await api('POST', c.base + '/sharekey', { token, body: { label: 'Lift', shares: [{ item: c.estates[0]._id, value: 0 }, { item: c.estates[1]._id, value: '30' }] } });
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
      key = res.data;
    });

    const getEntries = async (type) => {
      const { data: exercise } = await api('GET', c.base + '/accounting/exercise/current', { token });
      return (await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token })).data.filter((entry) => entry.type === type);
    };

    it('Should only charge the estates of the key', async () => {
      const body = { category, label: 'Lift', fromdate: new Date(Date.now() + 86400000).toISOString(), amount: 100, frequency: { type: 'once', factor: 1 }, division: { type: 'key', key: key._id } };
      const { status, data: expense } = await api('POST', c.base + '/expense', { token, body });
      expect(status, JSON.stringify(expense)).to.equal(200);
      expect((await getEntries('detail')).map(({ splits }) => splits[0].debit)).to.deep.equal([100]);
      expect((await api('DELETE', c.base + '/sharekey/' + key._id, { token })).data.code).to.equal('key_used');
      await api('PUT', c.base + '/sharekey/' + key._id, { token, body: { label: 'Lift', shares: [{ item: c.estates[0]._id, value: 10 }, { item: c.estates[1]._id, value: 30 }] } });
      expect((await api('PUT', c.base + '/expense/' + expense._id, { token, body })).status).to.equal(200);
      expect((await getEntries('detail')).map(({ splits }) => splits[0].debit).sort()).to.deep.equal([25, 75]);
    });

    it('Should call for each budget with its own division', async () => {
      const budgets = [];
      for (const [amount, division] of [[1000, { type: 'fraction' }], [90, { type: 'key', key: key._id }]]) {
        budgets.push((await api('POST', c.base + '/budget', { token, body: { label: 'B' + amount, type: 'regular', amount, division } })).data._id);
      }
      const { data: call } = await api('POST', c.base + '/fundraising', { token, body: { label: 'Q1', budgets, splits: 1 } });
      expect((await api('PUT', c.base + '/fundraising/' + call._id + '/state', { token, body: { state: 'published' } })).status).to.equal(200);
      expect((await getEntries('fundraising')).map(({ splits }) => splits[0].debit).sort()).to.deep.equal([490, 600]);
    });

    it('Should refuse the keys which are not valid', async () => {
      const other = await createCondominium();
      const create = (body) => api('POST', c.base + '/sharekey', { token, body });
      expect((await create({ label: 'X', shares: [{ item: other.estates[0]._id, value: 1 }] })).status).to.equal(400);
      expect((await create({ label: 'X', shares: [{ item: c.estates[0]._id, value: -1 }] })).status).to.equal(400);
      expect((await create({ label: 'X', shares: [] })).data.code).to.equal('key_empty');
      expect((await api('GET', other.base + '/sharekeys', { token })).status).to.equal(401);
      expect((await api('DELETE', c.base + '/sharekey/' + key._id, { token })).status).to.equal(200);
    });
  });
});
