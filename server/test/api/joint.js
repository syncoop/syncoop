import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

const tenants = [{ firstname: 'Tom', lastname: 'Tenant', email: 'tom@example.com' }];

describe('Joint ownership in their own name', () => {
  let documents, first, generatePDF, s, second;
  const getAccounts = async () => (await s.f('GET', '/owneraccounts')).data;
  const getExercise = async (year = YEAR) => (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data.find(({ label }) => label === String(year));
  const pay = async (...values) => {
    const { status, data } = await s.operate(...values);
    expect(status, JSON.stringify(data)).to.equal(200);
    return data;
  };
  const getLines = async () => {
    const { data } = await s.getStatements((await getExercise())._id);
    return Object.fromEntries([...data.assets, ...data.liabilities, ...data.expenses, ...data.income].map(({ code, amount }) => [code, amount]));
  };

  after(() => {
    documents.generatePDF = generatePDF;
  });
  before(async () => {
    documents = (await import('../../container.js')).default.get('document');
    ({ generatePDF } = documents);
    documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
    s = await createSCI({ regime: 'bic' });
    [first, second] = s.associates.map(({ _id }) => _id);
  });

  it('Should follow what each owner advanced', async () => {
    await pay('owner_in', 1000);
    expect((await getAccounts()).accounts.map(({ given, balance }) => [given, balance])).to.deep.equal([[600, 0], [400, 0]]);
    await pay('owner_in', 1000, { associate: second });
    const { accounts, transfers } = await getAccounts();
    expect(accounts.map(({ balance }) => balance)).to.deep.equal([-600, 600]);
    expect(transfers).to.deep.equal([{ from: first, to: second, amount: 600 }]);
  });

  it('Should record what an owner paid themselves, out of the bank account', async () => {
    const tax = await pay('property_tax', 500, { property: s.property._id, paidby: first });
    expect((await getAccounts()).accounts.map(({ balance }) => balance)).to.deep.equal([-400, 400]);
    expect(await getLines()).to.include({ '512-01': 2000, 635: 500, '108-1': 500, '108-2': 1000 });
    expectCode(await s.operate('owner_in', 10, { associate: first, paidby: first }), undefined);
    expect((await s.f('DELETE', '/associate/' + first)).data.code).to.equal('associate_used');
    // Back on the bank account
    expect((await s.f('PUT', '/operation/' + tax._id, { paidby: null })).status).to.equal(200);
    expect((await getAccounts()).accounts.map(({ balance }) => balance)).to.deep.equal([-600, 600]);
    expect(await getLines()).to.include({ '512-01': 1500 });
  });

  it('Should be even once the owners paid each other', async () => {
    await pay('owner_in', 600, { associate: first, paidby: second });
    const { accounts, transfers } = await getAccounts();
    expect(accounts.map(({ balance }) => balance)).to.deep.equal([0, 0]);
    expect(transfers).to.deep.equal([]);
    expect(await getLines()).to.include({ '512-01': 1500 });
  });

  it('Should use the shares of the day of each payment', async () => {
    await s.f('POST', '/move', { date: YEAR + '-07-01', from: first, to: second, count: 60, right: 'full' });
    await pay('owner_out', 100, { associate: first, date: YEAR + '-08-01' });
    expect((await getAccounts()).accounts.map(({ balance }) => balance)).to.deep.equal([-100, 100]);
  });

  it('Should keep the deficits of each owner, unless they are professional', async () => {
    s = await createSCI({ regime: 'bic', company: { previouslosses: 100 } });
    [first, second] = s.associates.map(({ _id }) => _id);
    await s.f('PUT', '/associate/' + second, { firstname: 'Gus', lastname: 'Guest', email: '', professional: true });
    const { data: lease } = await s.f('POST', '/lease', { property: s.property._id, kind: 'furnished', tenants, startdate: YEAR + '-01-01', rent: 100, charges: 0, deposit: 0 });
    await pay('repairs', 1000, { property: s.property._id });
    const { data } = await s.f('GET', '/furnished/' + YEAR);
    expect(data.joint).to.equal(true);
    expect(data.real).to.include({ profit: 200, usedlosses: 60, taxable: 140, losses: 40 });
    await pay('repairs', 1000, { property: s.property._id });
    const { owners } = (await s.f('GET', '/furnished/' + YEAR)).data;
    expect(owners.map(({ taxable, losses, state }) => [taxable, losses, state])).to.deep.equal([[-480, 540, 'none'], [-320, 40, 'due']]);
    for (const { _id } of (await s.f('GET', '/operations?state=draft')).data) {
      await s.f('DELETE', '/operation/' + _id);
    }
    const closed = await s.f('PUT', '/statements/' + (await getExercise())._id + '/close', {});
    expect(closed.status, JSON.stringify(closed.data)).to.equal(200);
    const next = (await s.f('GET', '/furnished/' + NEXT)).data;
    expect(next.owners.map(({ losses }) => losses).reduce((a, b) => a + b, 0)).to.be.at.most(580);
    // All of them are in the contract
    const { data: letter } = await s.f('POST', '/lease/' + lease._id + '/letter', { kind: 'lease', values: { owners: 'Nobody' } });
    expect(letter.values.owners.map(({ name, quota }) => [name, quota])).to.deep.equal([[s.associates[0].name, 0.6], ['Gus Guest', 0.4]]);
  });
});

describe('Mobile phone of a contact', () => {
  it('Should accept the French numbers without prefix', async () => {
    const { contact } = await import('../../db/models.js');
    const validate = (mobile) => contact.validate({ firstname: 'Gus', lastname: 'Guest', mobile }).error;
    expect(validate('06 12 34 56 78')).to.equal(undefined);
    expect(validate('+32 470 12 34 56')).to.equal(undefined);
    expect(validate('abc')).to.be.an('error');
  });
});

describe('Estate in joint ownership', () => {
  let c, estate, users, url;
  const token = () => c.admin.token;
  const save = (people, mandated) => api('PUT', url + '/joint', { token: token(), body: { people, mandated } });
  const getOwner = async () => (await api('GET', url, { token: token() })).data.owners.at(-1);
  const getTasks = async () => (await api('GET', c.base + '/tasks', { token: token() })).data.suggestions.map(({ type }) => type);

  before(async () => {
    c = await createCondominium();
    [estate] = c.estates;
    url = c.base + '/estate/' + estate._id;
    users = [await createUser(), await createUser()];
  });

  it('Should give access to all the owners, with one representative', async () => {
    expect((await save([{ email: users[0].email }])).data.code).to.equal('joint_owner');
    await api('POST', url + '/owner', { token: token(), body: { type: 'user', user: { email: users[0].email } } });
    expect((await api('GET', c.base + '/estates', { token: users[1].token })).status).to.equal(401);
    const people = [{ key: 'user:' + users[0]._id }, { email: users[1].email }, { firstname: 'Gus', lastname: 'Guest' }];
    const { status, data } = await save(people);
    expect(status, JSON.stringify(data)).to.equal(200);
    expect((await api('GET', c.base + '/estates', { token: users[1].token })).status).to.equal(200);
    expect((await save([...people, { email: users[1].email }])).data.code).to.equal('joint_twice');
    expect((await api('PUT', url + '/joint', { token: users[1].token, body: { people } })).status).to.equal(401);
    expect(await getTasks()).to.include('estate_mandate');
  });

  it('Should call each owner to the assembly, or only their representative', async () => {
    const { data: { _id } } = await api('POST', c.base + '/meeting/assembly', { token: token(), body: { label: 'Yearly', type: 'ordinary', date: '2030-06-01T12:00:00Z', place: 'Town hall' } });
    const { default: container } = await import('../../container.js');
    const getCalled = async () => {
      const condo = await container.get('condominium').getById(c.condo._id);
      const assembly = await container.get('assembly').getById(c.condo._id, _id);
      expect(assembly.participants.map(({ owner }) => String(owner))).to.include(users[0]._id).and.not.include(users[1]._id);
      const people = await container.get('mail').getPeople(condo, assembly);
      return people.filter(({ with: others }) => others).length;
    };
    expect(await getCalled()).to.equal(2);
    const { joint } = await getOwner();
    const people = [{ key: 'user:' + users[0]._id }, { key: 'user:' + users[1]._id }, { key: 'guest:' + joint[1].guest, firstname: 'Gustave' }];
    expect((await save(people, true)).status).to.equal(200);
    expect(await getCalled()).to.equal(0);
    expect((await api('GET', url + '?withRefs=true', { token: token() })).data.owners[0].joint[1].refs.guest.contact).to.include({ firstname: 'Gustave', lastname: 'Guest' });
    expect(await getTasks()).to.not.include('estate_mandate');
    // Another representative keeps the lot since the same day
    const before = await getOwner();
    expect((await save([people[1], people[0]], true)).status).to.equal(200);
    const after = await getOwner();
    expect(after).to.include({ user: users[1]._id, fromDate: before.fromDate });
    expect(after.joint).to.have.length(1);
  });

  it('Should keep the name of an owner who deletes their account', async () => {
    const privacy = (await import('../../container.js')).default.get('privacy');
    expect((await privacy.export(users[0]._id)).estates).to.have.length(1);
    expect((await api('POST', '/user/erase', { token: users[0].token, body: { password: 'long-secret-1' } })).status).to.equal(200);
    const { user, joint } = await getOwner();
    expect(user).to.equal(users[1]._id);
    expect(joint[0]).to.have.property('guest').and.not.equal(users[0]._id);
  });
});
