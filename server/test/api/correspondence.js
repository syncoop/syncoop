import { expect } from 'chai';
import { api, createCondominium, createUser, localDay } from '../helpers.js';

describe('Votes by correspondence', () => {
  let c, token, users;
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
    users = [await createUser(), await createUser()];
    for (const [index, user] of users.entries()) {
      await api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token, body: { type: 'user', user: { email: user.email } } });
    }
  });

  const RECEIVED = { type: 'correspondence', date: '2026-01-05' };
  const day = (days) => new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();

  const create = async ({ guided = false, majorities = ['simple'], states = ['published'], date = '2030-06-10T22:30:00Z' } = {}) => {
    const { data: assembly } = await api('POST', c.base + '/meeting/assembly', { token, body: { guided, label: 'Yearly', type: 'ordinary', date } });
    const url = c.base + '/meeting/assembly/' + assembly._id;
    const items = [];
    for (const majority of majorities) {
      items.push((await api('POST', url + '/agenda/create', { token, body: { level: 0, label: 'Item', description: 'D', majority, state: 'opened' } })).data._id);
    }
    const setState = (state) => api('PUT', url + '/state', { token, body: { state } });
    for (const state of states) {
      expect((await setState(state)).status).to.equal(200);
    }
    const codes = users.map(({ _id }) => assembly.participants.find(({ owner }) => owner === _id).code);
    const send = (index, path, body, as = c.admin) => api('POST', url + '/participant/' + codes[index] + path, { token: as.token, body });
    const get = async (as = c.admin) => (await api('GET', url, { token: as.token })).data;
    const own = async (index, as) => (await get(as)).participants.find(({ owner }) => owner === users[index]._id);
    return { url, items, setState, send, get, own };
  };

  it('Preserves a closed guided result when a postal voter arrives before the next item', async () => {
    const a = await create({ guided: true, majorities: ['simple', 'simple'] });
    const [first, next] = a.items;
    await a.send(0, '/attendance', RECEIVED);
    for (const item of a.items) await a.send(0, '/vote/' + item, { vote: 'refused' });
    expect((await a.send(0, '/vote', {})).status).to.equal(200);
    await a.setState('opened');
    let revision = 0;
    async function command(action, item) {
      const response = await api('POST', a.url + '/live', { token, body: { action, item, revision: revision++, note: 'Microphone' } });
      expect(response.status, JSON.stringify(response.data)).to.equal(200);
    }
    await command('present', first);
    await command('open', first);
    await command('incident', first);
    await command('close', first);
    expect((await a.send(0, '/attendance', { type: 'self' })).status).to.equal(200);
    await command('present', next);
    await command('open', next);
    await a.send(0, '/vote/' + next, { vote: 'voted' }, users[0]);
    await command('close', next);
    const data = await a.get();
    expect(data.results.items.map(i => [i.for.count, i.against.count])).to.deep.equal([[0, 1], [1, 0]]);
    expect(data.history.find(e => e.action === 'incident')).to.include({ item: first, note: 'Microphone' });
    expect(await a.get(users[0])).not.to.have.property('history');
  });

  it('Should record the votes before the assembly, and count them apart', async () => {
    const a = await create();
    expect((await a.send(0, '/vote/' + a.items[0], { vote: 'voted' })).data.code).to.equal('vote_closed');
    await a.send(0, '/attendance', { type: 'absent' });
    expect((await a.send(0, '/attendance', RECEIVED)).status).to.equal(200);
    expect((await a.send(0, '/vote', {})).data.code).to.equal('vote_missing');
    expect((await a.send(0, '/vote/' + a.items[0], { vote: 'refused' })).status).to.equal(200);
    expect((await a.send(0, '/vote', {})).status).to.equal(200);
    expect(await a.own(0)).to.include({ correspondence: '2026-01-05', attend: false, voted: true });
    expect((await a.setState('opened')).status).to.equal(200);
    const { results } = await a.get();
    expect(results.attendance.correspondence.count).to.equal(1);
    expect(results.attendance.present.count).to.equal(0);
    expect(results.items[0].against.count).to.equal(1);
  });

  it('Should check the reception date', async () => {
    // Already June 11th in Paris
    const a = await create();
    expect((await a.get()).correspondencedeadline).to.equal('2030-06-07');
    for (const date of [undefined, 'yesterday', { $ne: null }, '2026-13-45', day(3).slice(0, 10)]) {
      expect((await a.send(0, '/attendance', { type: 'correspondence', date })).data.code).to.equal('correspondence_date');
    }
    const soon = await create({ date: day(2) });
    expect((await soon.send(0, '/attendance', { type: 'correspondence', date: localDay(-1) })).data.code).to.equal('correspondence_late');
    expect((await soon.send(0, '/attendance', { type: 'correspondence', date: localDay(-4) })).status).to.equal(200);
  });

  it('Should only be managed by the managers', async () => {
    const a = await create({ states: ['published', 'opened'] });
    expect((await a.send(0, '/attendance', RECEIVED, users[0])).data.code).to.equal('correspondence_manager');
    expect((await a.send(0, '/attendance', RECEIVED)).status).to.equal(200);
    expect((await a.send(0, '/attendance', { type: 'self' }, users[0])).data.code).to.equal('correspondence_manager');
    expect((await a.send(0, '/vote/' + a.items[0], { vote: 'voted' }, users[0])).status).to.equal(404);
    expect((await a.own(0, users[0])).canvote).to.equal(false);
    const targets = async (user) => (await api('GET', c.base + '/tasks', { token: user.token })).data.suggestions.map(({ target }) => target);
    const target = a.url.split('/').pop();
    expect(await targets(users[1])).to.include(target);
    expect(await targets(users[0])).to.not.include(target);
  });

  it('Should ignore the form of a co-owner who finally attends, even confirmed', async () => {
    const a = await create({ states: ['published', 'opened'] });
    await a.send(0, '/attendance', RECEIVED);
    await a.send(0, '/vote/' + a.items[0], { vote: 'voted' });
    // Only the date is corrected
    await a.send(0, '/attendance', { ...RECEIVED, date: '2026-01-06' });
    expect((await a.own(0)).votes).to.deep.equal({ [a.items[0]]: 'voted' });
    await a.send(0, '/vote', {});
    expect((await a.send(0, '/attendance', { type: 'self' })).status).to.equal(200);
    const participant = await a.own(0);
    expect(participant).to.include({ attend: true, voted: false }).and.not.have.property('correspondence');
    expect(participant.votes).to.deep.equal({});
    // The votes given during the assembly are not replaced
    await a.send(0, '/vote/' + a.items[0], { vote: 'refused' }, users[0]);
    expect((await a.send(0, '/attendance', RECEIVED)).data.code).to.equal('correspondence_voted');
  });

  it('Should not count a vote for an amended item', async () => {
    const a = await create({ states: ['published', 'opened'] });
    for (const index of [0, 1]) {
      await a.send(index, '/attendance', index ? { type: 'self' } : RECEIVED);
      await a.send(index, '/vote/' + a.items[0], { vote: 'voted' });
    }
    const amend = (amended) => api('PUT', a.url + '/agenda/' + a.items[0], { token, body: { amended } });
    expect((await a.get()).results.items[0].for.count).to.equal(2);
    expect((await amend(true)).status).to.equal(200);
    expect((await a.get()).results.items[0].for.count).to.equal(1);
    await amend(false);
    expect((await a.get()).results.items[0].for.count).to.equal(2);
  });

  it('Should keep the votes of an ended item when the attendance changes', async () => {
    const a = await create({ majorities: ['absolute'], states: ['published', 'opened'] });
    const { participants } = await a.get();
    // The first vote is rejected with more than one third of the votes
    const [low, high] = [0, 1].sort((x, y) => participants.find(({ owner }) => owner === users[x]._id).weight - participants.find(({ owner }) => owner === users[y]._id).weight);
    await a.send(low, '/attendance', RECEIVED);
    await a.send(low, '/vote/' + a.items[0], { vote: 'voted' });
    await a.send(high, '/vote/' + a.items[0], { vote: 'refused' });
    const { status, data } = await api('POST', a.url + '/agenda/' + a.items[0] + '/secondvote', { token });
    expect(status).to.equal(200);
    const again = data.agenda[1]._id;
    await a.send(low, '/vote/' + again, { vote: 'voted' });
    await a.send(low, '/attendance', { type: 'self' });
    expect((await a.own(low)).votes).to.deep.equal({ [a.items[0]]: 'voted' });
  });
});
