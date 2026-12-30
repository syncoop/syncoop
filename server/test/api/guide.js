import { expect } from 'chai';
import { expectCode } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { createSCI } from '../sci.js';

const DAY = 86400000;

describe('Guides', () => {
  let c, assembly;
  const call = (method, path, body) => api(method, c.base + path, { token: c.admin.token, body });
  const create = async (days) => {
    const { data } = await call('POST', '/meeting/assembly', { label: 'AG', type: 'ordinary', date: new Date(Date.now() + days * DAY).toISOString(), place: 'Hall', consultation: 'Mondays' });
    await call('POST', '/meeting/assembly/' + data._id + '/agenda/create', { level: 1, label: 'Budget', description: 'Vote', majority: 'simple', state: 'opened' });
    return data;
  };
  const getSteps = async (id = assembly._id) => Object.fromEntries((await call('GET', '/guide/assembly/' + id)).data.steps.map((step) => [step.key, step]));
  const setState = (state) => call('PUT', '/meeting/assembly/' + assembly._id + '/state', { state });
  before(async () => {
    c = await createCondominium();
    for (const estate of c.estates) {
      await call('POST', '/estate/' + estate._id + '/owner', { type: 'user', user: { email: (await createUser()).email } });
    }
    assembly = await create(30);
  });

  it('Opens each tour once per user, including simultaneous visits', async () => {
    const visit = (tour, token = c.admin.token) => api('POST', '/user/tour/' + tour, { token });
    for (const tour of ['user', 'condo', 'sci', 'rental']) {
      const results = await Promise.all([visit(tour), visit(tour)]);
      expect(results.map(result => result.data.first)).to.have.members([true, false]);
      expect((await visit(tour)).data.first).to.equal(false);
    }
    expect((await visit('user', (await createUser()).token)).data.first).to.equal(true);
    expect((await visit('unknown')).status).to.equal(400);
  });

  it('Should show the first steps', async () => {
    const get = async (base, token) => Object.fromEntries((await api('GET', base + '/guide', { token })).data.map(({ key, done }) => [key, done]));
    expect(await get(c.base, c.admin.token)).to.include({ estates: true, shares: true, owners: true, budget: false, bank: false });
    const s = await createSCI();
    expect(await get(s.base, s.admin.token)).to.include({ associates: true, properties: true, leases: false });
    const steps = (await api('GET', s.base + '/guide', { token: s.admin.token })).data;
    expect(steps.filter(({ optional }) => optional).map(({ key }) => key)).to.deep.equal(['kbis', 'shareholders_agreement', 'contracts']);
    expect((await api('GET', s.base + '/tasks', { token: s.admin.token })).data.waiting).to.equal(true);
  });

  it('Tracks reference uploads and removals, including legacy rules', async () => {
    const company = await createSCI();
    for (const [entity, key, extra] of [[c, 'condominium_rules', 'division_statement'], [company, 'articles_of_association', 'kbis']]) {
      const request = (method, path, body) => api(method, entity.base + path, { token: entity.admin.token, body });
      const steps = async () => Object.fromEntries((await request('GET', '/guide')).data.map(step => [step.key, step]));
      const before = await steps();
      expect(before[key]).to.include({ done: false, optional: false, link: 'dashboard?reference=' + key });
      expect(before[extra]).to.include({ done: false, optional: true });
      const body = new FormData();
      body.append('name', 'Reference');
      body.append('category', entity === c ? key : 'misc');
      if (entity === company) body.append('tags', JSON.stringify([key, extra]));
      body.append('file', new Blob(['%PDF-1.4 test']), 'reference.pdf');
      const doc = (await request('POST', '/document/upload', body)).data;
      const after = await steps();
      expect(after[key]).to.include({ done: true, link: 'document' });
      expect(after[extra].done).to.equal(entity === company);
      await request('DELETE', '/document/' + doc._id);
      expect((await steps())[key].done).to.equal(false);
    }
  });

  it('Tracks a restricted shareholders’ agreement independently of the articles', async () => {
    const company = await createSCI();
    const token = company.admin.token;
    const body = new FormData();
    body.append('name', 'Agreement');
    body.append('category', 'misc');
    body.append('tags', JSON.stringify(['shareholders_agreement']));
    body.append('readers', '[]');
    body.append('file', new Blob(['%PDF-1.4 test']), 'agreement.pdf');
    const uploaded = await api('POST', company.base + '/document/upload', { token, body });
    expect(uploaded.status).to.equal(200);
    const steps = (await api('GET', company.base + '/guide', { token })).data;
    expect(steps.find(step => step.key === 'shareholders_agreement')).to.include({ optional: true, done: true });
    expect(steps.find(step => step.key === 'articles_of_association')).to.include({ optional: false, done: false });
    const files = await api('GET', company.base + '/document', { token: company.associate.token });
    expect(files.status).to.equal(200);
    expect(files.data.map(file => file._id)).not.to.include(uploaded.data._id);
  });

  it('Should give the dates of the French law', async () => {
    const steps = await getSteps();
    expect(steps.details.done && steps.agenda.done).to.equal(true);
    expect(steps.publish).to.include({ done: false, late: false });
    const day = new Date(steps.votes.date);
    expect((day - new Date(steps.send.date)) / DAY).to.equal(21);
    const { data } = await call('PUT', '/guide/assembly/' + assembly._id, { key: 'doc_accounts', done: true });
    expect(data.steps.find(({ key }) => key === 'doc_accounts').done).to.equal(true);
    expect((await call('PUT', '/guide/assembly/' + assembly._id, { key: 'minutes', done: true })).status).to.equal(400);
    expect((await getSteps((await create(10))._id)).send.late).to.equal(true);
  });

  it('Should record who arrives and who leaves', async () => {
    const { status, data } = await setState('published');
    expect(status, JSON.stringify(data)).to.equal(200);
    const get = async () => (await call('GET', '/meeting/assembly/' + assembly._id)).data;
    const { participants: [first, second], agenda: [item] } = await get();
    const move = ({ code }, type) => call('POST', '/meeting/assembly/' + assembly._id + '/participant/' + encodeURIComponent(code) + '/movement', { type, agendaitem: item._id });
    expectCode(await move(first, 'arrival'), 'movement');
    await setState('opened');
    expect((await move(first, 'arrival')).status).to.equal(200);
    expectCode(await move(first, 'arrival'), 'movement');
    expectCode(await move(second, 'departure'), 'movement');
    const vote = (votes) => call('PUT', '/meeting/assembly/' + assembly._id + '/agenda/' + item._id + '/votes', { votes });
    expect((await vote({ [first.owner]: 'voted' })).status).to.equal(200);
    expect((await move(first, 'departure')).status).to.equal(200);
    expectCode(await vote({ [first.owner]: 'refused' }), 'participant_left');
    const after = await get();
    expect(after.movements.map(({ type }) => type)).to.eql(['arrival', 'departure']);
    expect(after.participants[0]).to.include({ attend: true, left: true });
    expect(after.participants[0].votes[item._id]).to.equal('voted');
    await setState('closed');
    const steps = await getSteps();
    expect(steps.close.done).to.equal(true);
    expect(steps.challenge).to.include({ done: false, late: false });
  });
});
