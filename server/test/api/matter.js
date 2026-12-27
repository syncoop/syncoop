import { expect } from 'chai';
import { expectCode } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { drawInvoice } from '../invoicefile.js';
import { createSCI } from '../sci.js';

describe('Incidents, works and claims', () => {
  let c, owner, neighbour, matter;
  const call = (method, path, body, token = c.admin.token) => api(method, c.base + '/matters' + path, { token, body });
  const file = (content, fields = {}) => {
    const body = new FormData();
    Object.entries(fields).forEach(([key, value]) => body.append(key, value));
    body.append('file', new Blob([content]), 'x');
    return body;
  };
  before(async () => {
    c = await createCondominium();
    [owner, neighbour] = [await createUser(), await createUser()];
    for (const [index, user] of [owner, neighbour].entries()) {
      await api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: user.email } } });
    }
  });

  it('Should let a co-owner report a problem, only seen by them and the managers', async () => {
    const { status, data } = await call('POST', '', { title: 'Leak', description: 'In the cellar', urgent: true, shared: true, cost: 5000, state: 'done', type: 'claim' }, owner.token);
    expect(status, JSON.stringify(data)).to.equal(200);
    matter = data;
    expect(matter).to.include({ num: 1, type: 'incident', state: 'new', shared: false, urgent: true, mine: true }).and.not.have.any.keys('cost', 'author', 'quotes');
    expect((await call('GET', '', undefined, neighbour.token)).data).to.eql([]);
    expect((await call('GET', '/' + matter._id, undefined, neighbour.token)).status).to.equal(404);
    expect((await call('GET', '')).data[0]).to.include({ authorname: 'John Doe' });
    expect((await api('GET', c.base + '/tasks', { token: c.admin.token })).data.suggestions).to.deep.include({ type: 'matters', count: 1 });
    expect((await call('PUT', '/' + matter._id, { state: 'done' }, owner.token)).status).to.equal(401);
  });

  it('Should keep the photos without what the phone wrote in them', async () => {
    const photo = drawInvoice([['Leak', 80, 120]], 'image/png');
    const added = await call('POST', '/' + matter._id + '/file', file(photo, { name: 'Leak' }), owner.token);
    expect(added.status, JSON.stringify(added.data)).to.equal(200);
    const read = (token) => call('GET', '/' + matter._id + '/file/' + added.data._id, undefined, token);
    expect((await read(owner.token)).headers.get('content-type')).to.contain('image/jpeg');
    expect((await read(neighbour.token)).status).to.equal(404);
    expectCode(await call('POST', '/' + matter._id + '/file', file('<script>'), owner.token), 'file_type');
    const hidden = await call('POST', '/' + matter._id + '/file', file('%PDF-1.4 x', { name: 'Quote', managers: 'true' }));
    expect((await call('GET', '/' + matter._id + '/file/' + hidden.data._id, undefined, owner.token)).status).to.equal(404);
    expect((await call('GET', '/' + matter._id, undefined, owner.token)).data.files).to.have.length(1);
    expect((await call('DELETE', '/' + matter._id + '/file/' + hidden.data._id, undefined, owner.token)).status).to.equal(404);
  });

  it('Should hide the notes of the managers, and refuse those of the neighbours', async () => {
    await call('POST', '/' + matter._id + '/comment', { text: 'Secret', managers: true });
    await call('POST', '/' + matter._id + '/comment', { text: 'Any news?', managers: true }, owner.token);
    await call('PUT', '/' + matter._id, { shared: true });
    const { data } = await call('GET', '/' + matter._id, undefined, neighbour.token);
    expect(data.events.map(({ text }) => text).filter(Boolean)).to.eql(['Any news?']);
    expect(JSON.stringify(data)).to.not.include(owner._id);
    expectCode(await call('POST', '/' + matter._id + '/comment', { text: 'Hello' }, neighbour.token), 'matter_reader');
  });

  it('Should follow the quotes until the maintenance log', async () => {
    const { data: supplier } = await api('POST', c.base + '/suppliers', { token: c.admin.token, body: { name: 'Plumber' } });
    await call('POST', '/' + matter._id + '/quote', { label: 'Cheap', amount: 90 });
    const { data } = await call('POST', '/' + matter._id + '/quote', { label: 'Good', amount: 120, supplier: supplier._id });
    expect(data.state).to.equal('quotes');
    const chosen = await call('PUT', '/' + matter._id + '/quote/' + data.quotes[1]._id);
    expect(chosen.data).to.include({ state: 'ordered', cost: 120, supplier: supplier._id });
    expect(chosen.data.quotes.map((quote) => !!quote.chosen)).to.eql([false, true]);
    expectCode(await api('DELETE', c.base + '/suppliers/' + supplier._id, { token: c.admin.token }), 'supplier_used');
    for (const state of ['done', 'ordered', 'done']) {
      expect((await call('PUT', '/' + matter._id, { state, log: true })).status).to.equal(200);
    }
    const { data: book } = await api('GET', c.base + '/logbook', { token: neighbour.token });
    expect(book.entries.map(({ title, company, cost }) => [title, company, cost])).to.eql([['Leak (n° 1)', 'Plumber', 120]]);
  });

  it('Should give and forget what somebody reported', async () => {
    const { data } = await api('GET', '/user/current/data', { token: owner.token });
    if (data.reports) {
      expect(data.reports[0]).to.include({ title: 'Leak' });
    }
    const container = (await import('../../container.js')).default;
    expect((await container.get('privacy').export(owner._id)).reports[0].messages.map(({ text }) => text)).to.eql(['Any news?']);
    await container.get('privacy').erase(owner._id, { password: 'long-secret-1' });
    const { data: kept } = await call('GET', '/' + matter._id);
    expect(JSON.stringify(kept)).to.not.include(owner._id);
    expect(kept.title).to.equal('Leak');
  });

  it('Should be the same for an SCI, and never mix the entities', async () => {
    const s = await createSCI();
    const created = await api('POST', s.base + '/matters', { token: s.associate.token, body: { title: 'Boiler', target: s.property._id } });
    expect(created.status, JSON.stringify(created.data)).to.equal(200);
    expect((await call('GET', '/' + created.data._id)).status).to.equal(404);
    expect((await call('POST', '', { title: 'x', target: s.property._id })).status).to.equal(400);
  });
});
