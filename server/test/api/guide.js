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

  it('Should show the first steps', async () => {
    const get = async (base, token) => Object.fromEntries((await api('GET', base + '/guide', { token })).data.map(({ key, done }) => [key, done]));
    expect(await get(c.base, c.admin.token)).to.include({ estates: true, shares: true, owners: true, budget: false, bank: false });
    const s = await createSCI();
    expect(await get(s.base, s.admin.token)).to.include({ associates: true, properties: true, leases: false });
    const steps = (await api('GET', s.base + '/guide', { token: s.admin.token })).data;
    expect(steps.filter(({ optional }) => optional).map(({ key }) => key)).to.deep.equal(['contracts']);
    expect((await api('GET', s.base + '/tasks', { token: s.admin.token })).data.waiting).to.equal(true);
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
