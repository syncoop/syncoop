import { expect } from 'chai';
import { context } from '../setup.js';
import { api, config, createCondominium, createUser } from '../helpers.js';

describe('Association', () => {
  let c, base, manager;

  const add = (email, token = c.admin.token) => api('POST', base + '/manager', { token, body: { email } });
  const remove = (userid, token = c.admin.token) => api('DELETE', base + '/manager/' + userid, { token });
  const list = async (token = c.admin.token) => (await api('GET', base + '/managers', { token })).data;

  beforeEach(async () => {
    c = await createCondominium();
    base = '/hoa/' + c.hoa._id;
    manager = await createUser();
  });

  it('Should let the owner add and remove a manager', async () => {
    expect((await api('GET', c.base + '/properties', { token: manager.token })).status).to.equal(401);
    const added = await add(' ' + manager.email.toUpperCase());
    expect(added.status, JSON.stringify(added.data)).to.equal(200);
    expect(added.data.map(({ _id, owner }) => ({ _id, owner }))).to.deep.equal([{ _id: c.admin._id, owner: true }, { _id: manager._id, owner: false }]);
    expect(added.data[1].contact).to.deep.equal({ firstname: 'John', lastname: 'Doe', email: manager.email });

    const { data: hoas } = await api('GET', '/hoa/list', { token: manager.token });
    expect(hoas.map((hoa) => hoa._id)).to.deep.equal([c.hoa._id]);
    const { data: condo } = await api('GET', c.base + '/properties', { token: manager.token });
    expect(condo.name).to.equal('My condominium');
    const budget = { label: 'Regular', type: 'regular', amount: 1000, division: { type: 'fraction' } };
    expect((await api('POST', c.base + '/budget', { token: manager.token, body: budget })).status).to.equal(200);

    expect((await remove(manager._id)).data).to.have.length(1);
    expect((await api('GET', c.base + '/properties', { token: manager.token })).status).to.equal(401);
    expect((await api('GET', '/hoa/list', { token: manager.token })).data).to.deep.equal([]);
    expect((await remove(manager._id)).status).to.equal(404);
  });

  it('Should let the owner change the role of a manager', async () => {
    const setRole = (role, userid = manager._id, token = c.admin.token) => api('PUT', base + '/manager/' + userid, { token, body: { role } });
    const canWrite = async () => (await api('POST', c.base + '/budget', { token: manager.token, body: { label: 'B', type: 'regular', amount: 1, division: { type: 'fraction' } } })).status === 200;
    await add(manager.email);
    expect(await canWrite()).to.equal(true);
    expect((await setRole('accountant')).data[1]).to.include({ _id: manager._id, accountant: true });
    // From the next request, with the same session
    expect(await canWrite()).to.equal(false);
    expect((await api('GET', c.base + '/properties', { token: manager.token })).status).to.equal(200);
    expect((await setRole('accountant')).data).to.have.length(2);
    expect((await setRole('manager', manager._id, manager.token)).status).to.equal(401);
    expect((await setRole('manager')).data[1]).not.to.have.any.keys('accountant');
    expect(await canWrite()).to.equal(true);
    for (const role of [undefined, 'owner', 'constructor', ['manager']]) {
      expect((await setRole(role)).status, String(role)).to.equal(400);
    }
    expect((await setRole('accountant', c.admin._id)).status).to.equal(404);
  });

  it('Should only let the owner change the managers', async () => {
    const other = await createUser();
    await add(manager.email);
    for (const { token } of [manager, other]) {
      expect((await add(other.email, token)).status).to.equal(401);
      expect((await remove(manager._id, token)).status).to.equal(401);
    }
    expect(await list(manager.token)).to.have.length(2);
    expect((await api('GET', base + '/managers', { token: other.token })).status).to.equal(401);
    expect((await remove(c.admin._id)).status).to.equal(404);
  });

  it('Should refuse unknown, inactive or already added users', async () => {
    for (const email of [undefined, '', { $ne: null }, manager.username]) {
      expect((await add(email)).status, JSON.stringify(email)).to.equal(400);
    }
    expect((await add('nobody@test.com')).data.code).to.equal('manager_unknown');
    const users = context.db.collection('users');
    await users.updateOne({ username: manager.username }, { $set: { state: 'unconfirmed' } });
    expect((await add(manager.email)).data.code).to.equal('manager_unknown');
    await users.updateOne({ username: manager.username }, { $set: { state: 'active' } });
    expect((await add(manager.email)).status).to.equal(200);
    for (const email of [manager.email, c.admin.email]) {
      const res = await add(email);
      expect(res.status).to.equal(422);
      expect(res.data.code).to.equal('manager_exists');
    }
    expect(await list()).to.have.length(2);
  });

  it('Should update the properties without changing the owner nor the managers', async () => {
    await add(manager.email);
    const { data: hoa } = await api('GET', base + '/properties', { token: c.admin.token });
    const body = { ...hoa, name: 'Renamed', owner: manager._id, users: [] };
    expect((await api('POST', base + '/properties', { token: manager.token, body })).status).to.equal(401);
    const res = await api('POST', base + '/properties', { token: c.admin.token, body });
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    const { data: updated } = await api('GET', base, { token: c.admin.token });
    expect(updated).to.deep.equal({ ...hoa, name: 'Renamed' });
  });

  it('Should limit the number of estates created at once', async () => {
    for (const nbestates of [-1, 1.5, 2001, '1e9']) {
      const { status, data } = await api('POST', base + '/condominium', { token: c.admin.token, body: { condo: { name: 'Too large', region: 'fr', unit_surface: 'meter', unit_money: 'euro' }, estatesets: [{ type: 'building', address: c.hoa.address }], nbestates, exercise: { fromdate: new Date() } } });
      expect([status, data.message], String(nbestates)).to.eql([400, 'The number of estates is between 0 and 2000.']);
    }
  });

  it('Should only be removed by the owner, without any condominium', async () => {
    await add(manager.email);
    expect((await api('DELETE', base, { token: manager.token })).status).to.equal(401);
    const res = await api('DELETE', base, { token: c.admin.token });
    expect(res.status).to.equal(422);
    expect(res.data.code).to.equal('hoa_not_empty');
    const { data: hoa } = await api('POST', '/hoa', { token: c.admin.token, body: { name: 'Empty', address: c.hoa.address, processing: config.legal.processing } });
    expect((await api('DELETE', '/hoa/' + hoa._id, { token: c.admin.token })).status).to.equal(200);
    expect((await api('GET', '/hoa/' + hoa._id, { token: c.admin.token })).status).to.equal(404);
    expect((await api('GET', base, { token: c.admin.token })).status).to.equal(200);
  });
});
