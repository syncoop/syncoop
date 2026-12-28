import { expect } from 'chai';
import { api, config, createUser } from '../helpers.js';

describe('Personal organisation', () => {
  let settings, previous;
  const address = { street: '1 rue du Test', city: 'Paris', postalcode: '75001', country: 'FR' };
  const values = { address, processing: config.legal.processing };
  const ensure = (token, body = values) => api('PUT', '/hoa/personal', { token, body });
  const list = async token => (await api('GET', '/hoa/list', { token })).data;

  before(async () => {
    settings = (await import('../../config.js')).default;
    previous = settings.personalOrganization;
    settings.personalOrganization = true;
  });
  after(() => { settings.personalOrganization = previous; });

  it('Only provisions on first use and isolates concurrent users, retries and ordinary organisations', async () => {
    const { token, _id } = await createUser();
    const other = await createUser();
    expect((await api('GET', '/hoa/list?options=true', { token })).data).to.eql({ hoas: [], personalEnabled: true });
    expect((await ensure(token, { address })).data.code).to.equal('processing_required');
    expect(await list(token)).to.be.empty;
    const ordinary = await api('POST', '/hoa', { token, body: { ...values, name: 'John Doe', personal: true } });
    expect(ordinary.status).to.equal(200);
    expect(ordinary.data).not.to.have.property('personal');
    const results = await Promise.all(Array.from({ length: 10 }, () => ensure(token, { ...values, owner: other._id })));
    for (const result of results) expect(result.status, JSON.stringify(result.data)).to.equal(200);
    const id = results[0].data._id;
    expect(new Set(results.map(r => r.data._id)).size).to.equal(1);
    expect(id).not.to.equal(ordinary.data._id);
    const organisations = await list(token);
    expect(organisations).to.have.length(2);
    const personal = organisations.find(item => item.personal);
    expect(personal).to.include({ _id: id, owner: _id, name: 'John Doe' });
    expect(personal.processing).to.include({ version: values.processing, user: _id });
    expect((await api('POST', '/hoa/' + id + '/properties', { token, body: { name: 'Renamed', address, personal: false } })).status).to.equal(200);
    expect((await ensure(token)).data._id).to.equal(id);
    expect((await list(token)).find(item => item.personal).name).to.equal('Renamed');
    expect((await ensure(other.token)).data._id).not.to.equal(id);
    expect(await list(other.token)).to.have.length(1);
  });

  it('Keeps the original workflow available with personal organisations disabled', async () => {
    const { token } = await createUser();
    settings.personalOrganization = false;
    try {
      expect((await api('GET', '/hoa/list?options=true', { token })).data.personalEnabled).to.equal(false);
      expect((await ensure(token)).status).to.equal(400);
      expect((await api('POST', '/hoa', { token, body: { name: 'Manual', ...values } })).status).to.equal(200);
      expect(await list(token)).to.have.length(1);
    } finally {
      settings.personalOrganization = true;
    }
  });
});
