import { getBooks } from '../books.js';
import { expect } from 'chai';
import { api, createCondominium, createUser } from '../helpers.js';

describe('Groups of estates', () => {
  it('Should link lots sold separately by different sellers to the same account', async () => {
    const c = await createCondominium();
    const token = c.admin.token;
    const ids = c.estates.map(row => row._id);
    const buyer = await createUser();
    for (const estate of ids) {
      const transfer = body => api('POST', c.base + '/estate/' + estate + '/owner', { token, body });
      expect((await transfer({ type: 'guest', guest: { contact: { firstname: 'Old', lastname: estate } } })).status).to.equal(200);
      expect((await transfer({ type: 'user', user: { email: buyer.email } })).status).to.equal(200);
    }
    const group = (confirmGuests, unlink = false) => api('PUT', c.base + '/estates/group', { token, body: { ids, confirmGuests, unlink } });
    expect((await group()).status).to.equal(200);
    await group(undefined, true);
    const joint = (estate, firstname) => api('PUT', c.base + '/estate/' + estate + '/joint', {
      token, body: { people: [{ key: 'user:' + buyer._id }, { firstname, lastname: 'Guest' }] }
    });
    expect((await joint(ids[0], 'Lou')).status).to.equal(200);
    expect((await group()).data.code).to.equal('group_owner');
    expect((await joint(ids[1], 'Alex')).status).to.equal(200);
    expect((await group()).data.code).to.equal('group_owner');
    expect((await joint(ids[1], 'Lou')).status).to.equal(200);
    const { data } = await group();
    expect(data.code).to.equal('group_confirm_guests');
    expect((await group(data.details)).status).to.equal(200);
    const rows = (await api('GET', c.base + '/estates', { token })).data;
    expect(rows[0].group).to.be.a('string').and.equal(rows[1].group);
    expect(rows[0].owners[1].joint[0].guest).to.equal(rows[1].owners[1].joint[0].guest);
    expect(rows[0].owners[0].guest).not.to.equal(rows[1].owners[0].guest);
    const sale = await api('POST', c.base + '/estate/' + ids[0] + '/owner', {
      token, body: { estateids: ids, type: 'user', user: { email: (await createUser()).email } }
    });
    expect(sale.status).to.equal(200);
    const after = (await api('GET', c.base + '/estates', { token })).data;
    expect(after.map(row => row.group)).to.eql([rows[0].group, rows[0].group]);
  });

  it('Should keep the other lots linked on a partial sale and refuse mixed owners', async () => {
    const c = await createCondominium();
    const token = c.admin.token;
    const call = (method, path, body) => api(method, c.base + path, { token, body });
    const third = await call('POST', '/estate', { type: 'parking_space', num: 3, fraction: 50, area: 12 });
    expect(third.data.resident).to.equal(0);
    const first = c.estates[0];
    const path = '/estate/' + first._id;
    expect((await call('POST', path, { ...first, estateset: null, resident: '' })).status).to.equal(200);
    const cleared = (await call('GET', path)).data;
    expect(cleared.resident).to.equal(0);
    expect(cleared).not.to.have.property('estateset');
    const ids = [...c.estates, third.data].map(row => row._id);
    const read = async () => (await call('GET', '/estates')).data.sort((a, b) => a.num - b.num);
    const group = (ids, unlink = false) => call('PUT', '/estates/group', { ids, unlink });
    const transfer = async estateids => call('POST', '/estate/' + estateids[0] + '/owner', {
      estateids, type: 'user', user: { email: (await createUser()).email }, settle: true
    });
    expect((await group(ids)).status).to.equal(200);
    expect((await group([ids[2]], true)).status).to.equal(200);
    expect((await read())[2].group).to.equal(undefined);
    await group(ids);
    expect((await transfer(ids)).status).to.equal(200);
    const rows = await read();
    expect(rows[0].group).to.be.a('string');
    expect(rows.every(row => row.group === rows[0].group && row.owners[0].user === rows[0].owners[0].user)).to.equal(true);
    const books = getBooks(c);
    await books.write('450-1', '701', 300);
    await books.write('450-2', '701', 100);
    const receipt = await call('POST', '/accounting/receipt', { from: 'owner', estate: ids, amount: 200, date: new Date(), label: 'Transfer' });
    expect(receipt.status, JSON.stringify(receipt.data)).to.equal(200);
    expect(await books.getBalances()).to.include({ '450-1': -150, '450-2': -50 });
    const sale = await call('POST', '/estate/' + ids[0] + '/sale', { estateids: ids, date: new Date() });
    expect(sale.status, JSON.stringify(sale.data)).to.equal(200);
    expect(sale.data.figures.lots).to.have.length(3);
    expect((await call('GET', '/estate/' + ids[2] + '/sales')).data[0]._id).to.equal(sale.data._id);
    expect((await transfer([ids[2]])).status).to.equal(200);
    const after = await read();
    expect(after.map(row => row.group)).to.eql([rows[0].group, rows[0].group, undefined]);
    expect(after[2].owners[0].toDate).to.equal(after[2].owners[1].fromDate);
    expect((await group(ids)).status).to.equal(422);
    expect((await transfer(ids)).status).to.equal(422);
    expect((await group([ids[0], ids[0]])).status).to.equal(400);
    expect((await read()).map(row => row.owners.length)).to.eql([1, 1, 2]);
  });

  it('Should round by ownership, and enforce the declared total only on general fractions', async () => {
    const { default: container } = await import('../../container.js');
    const service = container.get('accounting');
    const rows = ['a', 'b', 'b'].map(user => ({ fraction: 1, owners: [{ user }] }));
    expect(service.divideBetweenEstates(100, {}, rows)).to.eql([33.33, 33.34, 33.33]);
    rows[2].owners[0].joint = [{ user: 'a' }];
    expect(service.divideBetweenEstates(100, {}, rows)).to.eql([33.34, 33.33, 33.33]);
    const c = await createCondominium();
    const token = c.admin.token;
    const estates = c.estates.map(({ _id, fraction }) => ({ _id, fraction }));
    expect((await api('PUT', c.base + '/estates/shares', { token, body: { estates, total: 1100 } })).status).to.equal(200);
    const error = await service.resolveDivision(c.condo._id, {}, estates).catch(error => error);
    expect(error.code).to.equal('share_total');
    expect((await service.resolveDivision(c.condo._id, { estates: [estates[0]._id] }, estates)).estates).to.have.length(1);
  });
});
