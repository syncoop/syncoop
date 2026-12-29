import { expect } from 'chai';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';

describe('Condominium API', () => {
  let c;
  let token;
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
  });

  it('Should list the HOA and its condominium', async () => {
    const hoas = await api('GET', '/hoa/list', { token });
    expect(hoas.data.map((hoa) => hoa._id)).to.deep.equal([c.hoa._id]);
    const condos = await api('GET', '/hoa/' + c.hoa._id + '/condominiums', { token });
    expect(condos.data.map((condo) => condo._id)).to.deep.equal([c.condo._id]);
  });

  it('Should return the condominium with the user permissions', async () => {
    const res = await api('GET', c.base + '/properties?withRefs=true', { token });
    expect(res.data.name).to.equal('My condominium');
    expect(res.data.refs.permissions).to.deep.equal(['read', 'write', 'participate']);
  });

  it('Should refuse access to other users', async () => {
    const other = await createUser();
    expect((await api('GET', c.base + '/properties', { token: other.token })).status).to.equal(401);
  });

  it('Should update an estate', async () => {
    const [estate] = c.estates;
    const res = await api('POST', c.base + '/estate/' + estate._id, {
      token,
      body: { _id: estate._id, estateset: c.estateset._id, type: 'appartment', num: 1, area: 75, fraction: 600, resident: 2 }
    });
    expect(res.status).to.equal(200);
    const updated = await api('GET', c.base + '/estate/' + estate._id, { token });
    expect(updated.data).to.include({ area: 75, resident: 2 });
  });

  it('Should reject an invalid estate', async () => {
    const res = await api('POST', c.base + '/estate', { token, body: { type: 'castle', num: 3 } });
    expect(res.status).to.equal(400);
  });

  it('Should refuse an incomplete owner without stopping the server', async () => {
    const url = c.base + '/estate/' + c.estates[0]._id + '/owner';
    for (const body of [{}, { type: 'user' }, { type: 'guest' }, { type: 'guest', guest: {} }]) {
      expect((await api('POST', url, { token, body })).status).to.be.oneOf([400, 422]);
    }
    expect((await api('GET', c.base + '/estate/' + c.estates[0]._id, { token })).data.owners).to.deep.equal([]);
  });

  it('Should give read-only access to an estate owner', async () => {
    const owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    const res = await waitFor(async () => {
      const condo = await api('GET', c.base + '/properties?withRefs=true', { token: owner.token });
      return condo.status === 200 && condo;
    });
    expect(res.data.refs.permissions).to.deep.equal(['read', 'participate']);
    expect((await api('DELETE', c.base, { token: owner.token })).status).to.equal(401);
    const condos = await api('GET', '/condominium/list', { token: owner.token });
    expect(condos.data.map((condo) => condo._id)).to.deep.equal([c.condo._id]);
  });

  it('Should send a message and notify the owners', async () => {
    const owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[1]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    await waitFor(async () => (await api('GET', c.base + '/properties', { token: owner.token })).status === 200);
    const sent = await api('POST', c.base + '/message', { token, body: { subject: 'Hello', text: 'World' } });
    expect(sent.status).to.equal(200);
    const messages = await api('GET', c.base + '/message?withRefs=true', { token: owner.token });
    expect(messages.data[0]).to.include({ subject: 'Hello', text: 'World' });
    const notifs = await waitFor(async () => {
      const res = await api('GET', '/notification/user?limit=10', { token: owner.token });
      return res.data.length > 0 && res.data;
    });
    expect(notifs[0]).to.include({ label: 'Hello', read: false });
    await api('PUT', '/notification/' + notifs[0]._id + '/read', { token: owner.token });
    expect((await api('GET', '/notification/user?limit=10', { token: owner.token })).data).to.have.length(0);
    // All at once: only their own ones, and only the ones of a condominium when it is given
    const count = async (user) => (await api('GET', '/notification/user?limit=10', { token: user.token })).data.length;
    const other = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: other.email } } });
    await waitFor(async () => (await api('GET', c.base + '/properties', { token: other.token })).status === 200);
    for (const subject of ['One', 'Two']) {
      await api('POST', c.base + '/message', { token, body: { subject, text: 'World' } });
    }
    await waitFor(async () => await count(owner) === 2 && await count(other) === 2);
    expect((await api('PUT', '/notification/read', { token: owner.token, body: { condo: c.estates[0]._id } })).data.modified).to.equal(0);
    expect((await api('PUT', '/notification/read', { token: owner.token, body: { condo: c.condo._id } })).data.modified).to.equal(2);
    expect([await count(owner), await count(other)]).to.deep.equal([0, 2]);
    expect((await api('PUT', '/notification/read', { token: other.token })).data.modified).to.equal(2);
    expect((await api('PUT', '/notification/read')).status).to.equal(401);
  });

  it('Should create the estates with the condominium', async () => {
    const address = { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
    const res = await api('POST', '/hoa/' + c.hoa._id + '/condominium', {
      token,
      body: {
        condo: { name: 'With estates', region: 'fr', unit_surface: 'meter', unit_money: 'euro' },
        estatesets: [{ type: 'building', address }, { type: 'building', address }],
        nbestates: 5,
        estates: [{ area: 62.5, fraction: 450, resident: 2 }, {}, {}, { type: 'cellar', fraction: 50 }, {}],
        exercise: { fromdate: new Date().toISOString() }
      }
    });
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    const { data: estates } = await api('GET', '/condominium/' + res.data._id + '/estates', { token });
    expect(estates.map((estate) => estate.num)).to.deep.equal([1, 2, 3, 4, 5]);
    expect(estates[0]).to.include({ type: 'appartment', area: 62.5, fraction: 450, resident: 2 });
    expect(estates[3]).to.include({ type: 'cellar', area: 0, fraction: 50, resident: 0 });
    expect(new Set(estates.map((estate) => estate.estateset)).size).to.equal(2);
  });

  it('Should run an assembly vote', async () => {
    const assembly = await api('POST', c.base + '/meeting/assembly', { token, body: { label: 'Yearly', type: 'ordinary', date: new Date().toISOString() } });
    expect(assembly.status).to.equal(200);
    const url = c.base + '/meeting/assembly/' + assembly.data._id;
    const item = await api('POST', url + '/agenda/create', { token, body: { level: 1, label: 'Roof', description: 'Fix the roof', majority: 'simple', state: 'opened' } });
    expect(item.data._id).to.match(/^[0-9a-f]{24}$/);
    await api('PUT', url + '/agenda/' + item.data._id, { token, body: { level: 1, label: 'New roof', description: 'Fix the roof', majority: 'simple', state: 'opened' } });
    const removed = await api('POST', url + '/agenda/create', { token, body: { level: 0, label: 'Other', description: 'Other', majority: 'none', state: 'opened' } });
    await api('DELETE', url + '/agenda/' + removed.data._id, { token });
    for (const state of ['published', 'opened']) {
      expect((await api('PUT', url + '/state', { token, body: { state } })).status, state).to.equal(200);
    }
    const code = encodeURIComponent(assembly.data.participants[0].code);
    await api('POST', url + '/participant/' + code + '/attendance', { token, body: { type: 'self' } });
    await api('POST', url + '/participant/' + code + '/vote/' + item.data._id, { token, body: { vote: 'voted' } });
    await api('POST', url + '/participant/' + code + '/vote', { token, body: { vote: true } });
    const res = await api('GET', url + '/participant/' + code + '?withRefs=true', { token });
    expect(res.data.agenda[0].label).to.equal('New roof');
    const participant = res.data.participants[res.data.refs.participant];
    expect(participant).to.include({ attend: true, voted: true });
    expect(participant.votes).to.deep.equal({ [item.data._id]: 'voted' });
    // The agenda cannot change anymore
    expect((await api('DELETE', url + '/agenda/' + item.data._id, { token })).status).to.equal(422);
    expect((await api('GET', url, { token })).data.agenda).to.have.length(1);
  });

  it('Should delete an estate set', async () => {
    const created = await api('POST', c.base + '/estateset', { token, body: { type: 'parking' } });
    expect(created.status).to.equal(200);
    await api('DELETE', c.base + '/estateset/' + created.data._id, { token });
    expect((await api('GET', c.base + '/estatesets', { token })).data).to.have.length(1);
  });
});
