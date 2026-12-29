import { expect } from 'chai';
import { api, createCondominium, createUser } from '../helpers.js';
import { YEAR, createSCI } from '../sci.js';

const pdf = '%PDF-1.4 private';
function upload(category, content = pdf) {
  const body = new FormData();
  body.append('category', category);
  body.append('name', 'Confidential');
  body.append('file', new Blob([content], { type: 'application/pdf' }), 'test.pdf');
  return body;
}

describe('Private property and loan files', () => {
  it('Recognizes an existing property and loan once the sole owner links their account', async () => {
    const c = await createCondominium();
    const token = c.admin.token;
    const created = await api('POST', '/hoa/' + c.hoa._id + '/sci', { token, body: {
      name: 'Rental', company: { regime: 'bic' }, exercise: { fromdate: YEAR + '-01-01' },
      associates: [{ firstname: 'Sam', lastname: 'Owner', shares: 100 }]
    } });
    const call = (method, path, body) => api(method, '/condominium/' + created.data._id + '/sci' + path, { token, body });
    const property = (await call('POST', '/property', { label: 'Existing house', type: 'dwelling' })).data._id;
    const loan = (await call('POST', '/loan', { label: 'Existing loan', amount: 9000, rate: 3, months: 96, firstdate: YEAR + '-01-01', property })).data._id;
    expect((await call('GET', '/private-files')).data).to.eql({ property: [], loan: [], items: [] });
    const [person] = (await call('GET', '/associates')).data;
    const path = '/associate/' + person._id;
    expect((await call('PUT', path, { self: true })).status).to.equal(200);
    const [linked] = (await call('GET', '/associates')).data;
    expect(linked).to.include({ _id: person._id, num: person.num, bare: person.bare, user: c.admin._id });
    expect(linked).not.to.have.property('guest');
    expect((await call('PUT', path, { self: true })).status).to.equal(422);
    expect((await call('GET', '/private-files')).data).to.eql({ property: [property], loan: [loan], items: [] });
    expect((await call('POST', '/private-files/property/' + property, upload('energy'))).status).to.equal(200);
    expect((await call('POST', '/private-files/loan/' + loan, upload('contract'))).status).to.equal(200);
  });

  it('Limits access to the owner, the right record and the right activity', async () => {
    const c = await createCondominium();
    const owner = await createUser();
    const token = c.admin.token;
    const created = await api('POST', '/hoa/' + c.hoa._id + '/sci', { token, body: {
      name: 'Owner', company: { regime: 'bic' }, exercise: { fromdate: YEAR + '-01-01' },
      associates: [{ email: owner.email, shares: 100 }]
    } });
    expect(created.status, JSON.stringify(created.data)).to.equal(200);
    const base = '/condominium/' + created.data._id;
    const call = (method, path, body, who = owner) => api(method, base + '/sci' + path, { token: who.token, body });
    const make = async (path, body) => {
      const result = await call('POST', path, body, c.admin);
      expect(result.status, JSON.stringify(result.data)).to.equal(200);
      return result.data._id;
    };
    const property = await make('/property', { label: 'House', type: 'dwelling' });
    const other = await make('/property', { label: 'Apartment', type: 'dwelling' });
    const loan = await make('/loan', { label: 'Bank', amount: 10000, rate: 3, months: 120, firstdate: YEAR + '-01-01', property });
    const root = '/private-files';
    const target = root + '/property/' + property;
    expect((await call('POST', target, upload('energy', 'wrong'))).status).to.equal(422);
    expect((await call('POST', target, upload('contract'))).status).to.equal(400);
    for (const [path, category] of [[target, 'deed'], [target, 'energy'], [root + '/loan/' + loan, 'contract']]) {
      const added = await call('POST', path, upload(category));
      expect(added.status, JSON.stringify(added.data)).to.equal(200);
      expect(added.data).not.to.have.property('file');
      const url = path + '/' + added.data._id;
      const read = await call('GET', url);
      expect(read.data).to.equal(pdf);
      expect(read.headers.get('cache-control')).to.include('no-store');
      expect((await call('GET', root + '/property/' + other + '/' + added.data._id)).status).to.equal(404);
      for (const method of ['GET', 'DELETE']) expect((await call(method, url, undefined, c.admin)).status).to.equal(404);
      expect((await call('POST', path, upload(category), c.admin)).status).to.equal(404);
      expect((await api('GET', base + '/document/' + added.data._id + '/download', { token })).status).to.equal(404);
    }
    const items = (await call('GET', root)).data.items;
    expect(items).to.have.length(3);
    expect(items.map(item => item.targetLabel).sort()).to.eql(['Bank', 'House', 'House']);
    expect((await call('GET', root, undefined, c.admin)).data.items).to.eql([]);
    expect(JSON.stringify((await api('GET', base + '/document', { token })).data)).not.to.include('Confidential');
    expect((await call('DELETE', '/property/' + property, undefined, c.admin)).status).to.equal(422);
    expect((await call('GET', root)).data.items).to.have.length(3);
    const url = target + '/' + items.find(item => item.category === 'energy')._id;
    expect((await call('DELETE', url)).status).to.equal(200);
    expect((await call('GET', url)).status).to.equal(404);
    await call('DELETE', '/loan/' + loan, undefined, c.admin);
    expect((await call('GET', root)).data.items).to.have.length(1);
    await call('DELETE', '/property/' + property, undefined, c.admin);
    expect((await call('GET', root)).data.items).to.eql([]);
  });

  it('Checks the linked lot and revokes access after a transfer', async () => {
    const c = await createCondominium();
    const s = await createSCI({ admin: c.admin, hoa: c.hoa });
    const estate = c.estates[0]._id;
    const assign = person => api('POST', c.base + '/estate/' + estate + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: person.email } } });
    await assign(s.associate);
    const path = '/private-files/property/' + s.property._id;
    const owner = s.call(s.associate.token);
    expect((await owner('POST', path, upload('energy'))).status).to.equal(404);
    const link = { condo: c.condo._id, estate };
    expect((await s.f('PUT', '/property/' + s.property._id, { ...s.property, link })).status).to.equal(200);
    // A key covering a second lot cannot give the first owner access to a shared loan.
    const other = (await s.f('POST', '/property', { label: 'Other', type: 'parking', link: { condo: c.condo._id, estate: c.estates[1]._id } })).data;
    const shares = [s.property, other].map(row => ({ item: row._id, value: 1 }));
    const key = await api('POST', s.base + '/sharekey', { token: c.admin.token, body: { label: 'Both', shares } });
    expect(key.status).to.equal(200);
    const loan = await s.f('POST', '/loan', { label: 'Shared', amount: 10000, rate: 3, months: 120, firstdate: YEAR + '-01-01', key: key.data._id });
    expect(loan.status).to.equal(200);
    const contract = '/private-files/loan/' + loan.data._id;
    expect((await owner('POST', contract, upload('contract'))).status).to.equal(404);
    await api('POST', c.base + '/estate/' + c.estates[1]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: s.associate.email } } });
    const agreement = await owner('POST', contract, upload('contract'));
    expect(agreement.status).to.equal(200);
    const added = await owner('POST', path, upload('energy'));
    expect(added.status, JSON.stringify(added.data)).to.equal(200);
    await assign(c.admin);
    expect((await owner('GET', contract + '/' + agreement.data._id)).status).to.equal(404);
    const url = path + '/' + added.data._id;
    expect((await owner('GET', url)).status).to.equal(404);
    expect((await s.f('GET', url)).status).to.equal(404);
    expect((await s.f('GET', '/private-files')).data.items).to.eql([]);
  });
});
