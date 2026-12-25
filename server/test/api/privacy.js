import { ObjectId } from 'mongodb';
import { expect } from 'chai';
import { expectCode } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { createSCI } from '../sci.js';
import { context } from '../setup.js';

const find = (name, query) => context.db.collection(name).findOne(query);
const ago = (days) => new Date(Date.now() - days * 86400000);

describe('Personal data', () => {
  let c;
  let owner;
  const erase = (user, password) => api('POST', '/user/erase', { token: user.token, body: { password } });

  before(async () => {
    c = await createCondominium();
    owner = await createUser();
    await context.db.collection('estates').updateOne({ _id: new ObjectId(c.estates[0]._id) }, { $set: { owners: [{ user: new ObjectId(owner._id), fromDate: ago(100) }] } });
    await context.db.collection('notifications').insertOne({ user: new ObjectId(owner._id), title: 'a', description: 'b', created: new Date() });
    await context.db.collection('messages').insertOne({ condo: new ObjectId(c.condo._id), subject: 'Hello', text: 'World', fromuser: new ObjectId(owner._id), created: new Date() });
    const payment = { kind: 'charge', condo: new ObjectId(c.condo._id), payer: 'user:' + owner._id, label: 'Estate 1', provider: 'stripe', test: false, amount: 10 };
    await context.db.collection('onlinepayments').insertMany([{ ...payment, state: 'paid', created: ago(500) }, { ...payment, state: 'canceled', created: ago(400) }]);
  });

  it('Should give to a user everything known about them, without any secret', async () => {
    const { data } = await api('GET', '/user/export', { token: owner.token });
    expect(data.profile.contact.email).to.equal(owner.email);
    expect(data.estates.map(({ num }) => num)).to.deep.equal([1]);
    expect([data.messages.length, data.notifications.length]).to.deep.equal([1, 1]);
    expect(data.payments.map(({ state }) => state)).to.deep.equal(['paid', 'canceled']);
    expect(JSON.stringify(data)).to.not.match(/password|salt|confirmcode/);
    expect((await api('GET', '/user/export')).status).to.equal(401);
  });

  it('Should delete an account, and only keep the name of the owner in the records', async () => {
    expectCode(await erase(owner, 'wrong'), 'erase_password');
    expectCode(await erase(c.admin, 'long-secret-1'), 'erase_owner');
    expect((await erase(owner, 'long-secret-1')).data).to.deep.equal({ deleted: 1 });
    const user = new ObjectId(owner._id);
    expect(await find('users', { _id: user })).to.equal(null);
    expect(await find('messages', { fromuser: user })).to.equal(null);
    expect(await find('notifications', { user })).to.equal(null);
    const { owners } = await find('estates', { _id: new ObjectId(c.estates[0]._id) });
    expect(owners[0].user).to.equal(undefined);
    expect((await find('onlinepayments', { state: 'paid', label: 'Estate 1' })).payer).to.equal('guest:' + owners[0].guest);
    expect((await find('guests', { _id: owners[0].guest })).contact).to.deep.equal({ firstname: 'John', lastname: 'Doe' });
    expect((await api('GET', c.base + '/estate/' + c.estates[0]._id + '?withRefs=true', { token: c.admin.token })).status).to.equal(200);
    // The address can be used again
    expect((await api('POST', '/auth/login', { body: { username: owner.username, password: 'long-secret-1' } })).status).to.equal(401);
  });

  it('Should show how to contact the tenants to the managers only, and forget it with time', async () => {
    const { default: container } = await import('../../container.js');
    const sci = await createSCI();
    const lease = await context.db.collection('scileases').insertOne({
      condo: new ObjectId(sci.condo._id), num: 50, property: new ObjectId(sci.property?._id), tenants: [{ firstname: 'Ann', lastname: 'Lee', email: 'ann@test.com', phone: '0600000000' }],
      startdate: ago(3000), enddate: ago(1000), callsfrom: ago(3000), paymentday: 1, deposit: 0, terms: [{ date: ago(3000), rent: 100, charges: 0 }]
    });
    const accountant = await createUser();
    await api('POST', '/hoa/' + sci.condo.hoa + '/manager', { token: sci.admin.token, body: { email: accountant.email, role: 'accountant' } });
    const read = async (token, path) => (await api('GET', sci.base + '/sci' + path, { token })).data;
    for (const path of ['/leases', '/lease/' + lease.insertedId]) {
      expect(JSON.stringify(await read(sci.admin.token, path)), path).to.include('ann@test.com');
      const hidden = JSON.stringify(await read(accountant.token, path));
      expect(hidden, path).to.include('Lee').and.not.include('ann@test.com').and.not.include('0600000000');
    }

    expect((await container.get('privacy').applyRetention()).tenants).to.equal(0);
    expect((await container.get('privacy').applyRetention(new Date(Date.now() + 200 * 86400000))).tenants).to.equal(1);
    expect((await find('scileases', { _id: lease.insertedId })).tenants).to.deep.equal([{ firstname: 'Ann', lastname: 'Lee' }]);
  });

  it('Should remove the accounts never confirmed', async () => {
    const { default: container } = await import('../../container.js');
    const user = await createUser();
    await context.db.collection('users').updateOne({ username: user.username }, { $set: { state: 'unconfirmed', created: ago(31) } });
    await container.get('privacy').applyRetention();
    expect(await find('users', { username: user.username })).to.equal(null);
    // An attempt to pay is forgotten, not a payment
    expect((await context.db.collection('onlinepayments').find({ label: 'Estate 1' }).toArray()).map(({ state }) => state)).to.deep.equal(['paid']);
    expect(await find('users', { username: c.admin.username })).to.not.equal(null);
  });
});
