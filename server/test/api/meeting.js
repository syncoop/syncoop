import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';

describe('Assemblies', () => {
  let c;
  let token;
  let owner;
  let other;
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
    // Without the rules of a specific law
    await context.db.collection('condominiums').updateOne({ _id: new ObjectId(c.condo._id) }, { $set: { region: 'en' } });
    owner = await createUser();
    other = await createUser();
    for (const [index, user] of [owner, other].entries()) {
      await api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token, body: { type: 'user', user: { email: user.email } } });
    }
  });

  const url = (assembly) => c.base + '/meeting/assembly/' + assembly._id;
  const post = (values = {}, query = '') => api('POST', c.base + '/meeting/assembly' + query, {
    token, body: { label: 'Yearly', type: 'ordinary', date: new Date().toISOString(), ...values }
  });
  const create = async (values, query) => {
    const res = await post(values, query);
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    return res.data;
  };
  const addItem = async (assembly, label, majority = 'simple') => (await api('POST', url(assembly) + '/agenda/create', {
    token, body: { level: 0, label, description: 'Description', majority, state: 'opened' }
  })).data._id;
  const getOwn = (assembly, user) => assembly.participants.find((participant) => participant.owner === user._id);

  it('Should copy the agenda of the latest assembly of the same type', async () => {
    expect((await post({ type: 'extraordinary' }, '?createfrom=previous')).status).to.equal(400);
    const latest = await create({ date: '2026-06-01T12:00:00Z' });
    await addItem(latest, 'Latest');
    const older = await create({ date: '2025-06-01T12:00:00Z' });
    await addItem(older, 'Older');
    const extraordinary = await create({ type: 'extraordinary', date: '2026-09-01T12:00:00Z' });
    await addItem(extraordinary, 'Extraordinary');

    const copy = await create({ date: '2027-06-01T12:00:00Z' }, '?createfrom=previous');
    expect(copy.agenda.map((item) => item.label)).to.deep.equal(['Latest']);
    const item = copy.agenda[0];
    expect(item._id).to.match(/^[0-9a-f]{24}$/);
    await api('PUT', url(copy) + '/agenda/' + item._id, { token, body: { ...item, label: 'Changed' } });
    expect((await api('GET', url(copy), { token })).data.agenda[0].label).to.equal('Changed');
    expect((await api('GET', url(latest), { token })).data.agenda[0].label).to.equal('Latest');
  });

  it('Should refuse an unknown state of an agenda item', async () => {
    const assembly = await create();
    const res = await api('POST', url(assembly) + '/agenda/create', {
      token, body: { level: 0, label: 'Item', description: 'Description', majority: 'simple', state: 'unknown' }
    });
    expect(res.status).to.equal(400);
  });

  const setState = (assembly, state) => api('PUT', url(assembly) + '/state', { token, body: { state } });
  const get = async (assembly, user = c.admin) => (await api('GET', url(assembly), { token: user.token })).data;
  const participate = (assembly, user, path, body, as = user) => api('POST', url(assembly) + '/participant/' + getOwn(assembly, user).code + path, { token: as.token, body });
  const createOpened = async (majorities = ['simple']) => {
    const assembly = await create();
    const items = [];
    for (const majority of majorities) {
      items.push(await addItem(assembly, 'Item ' + majority, majority));
    }
    expect((await setState(assembly, 'published')).status).to.equal(200);
    expect((await setState(assembly, 'opened')).status).to.equal(200);
    return { assembly, items };
  };

  it('Streams the guided ballot and locks its confirmed votes', async () => {
    const a = await create({ guided: true, conference: 'https://example.org/room' });
    const item = await addItem(a, 'Accounts');
    const otherItem = await addItem(a, 'Budget');
    await setState(a, 'published');
    await participate(a, owner, '/attendance', { type: 'self', remote: true });
    expect((await setState(a, 'opened')).status).to.equal(200);
    expect(getOwn(await get(a), owner).remoteRequested).to.be.a('string');
    const control = (action, revision, as = token) => api('POST', url(a) + '/live', { token: as, body: { action, revision, item } });
    const cast = (id = item) => participate(a, owner, '/vote/' + id, { vote: 'voted' });
    const stream = await fetch(context.baseUrl + url(a) + '/live/events', { headers: { Authorization: 'Bearer ' + owner.token }, signal: AbortSignal.timeout(6000) });
    expect(stream.headers.get('content-type')).to.include('text/event-stream');
    const reader = stream.body.getReader();
    const read = async () => new TextDecoder().decode((await reader.read()).value);
    try {
      expect(await read()).to.include('session.connected');
      expect((await control('present', 0, owner.token)).status).not.to.equal(200);
      expect((await control('present', 0)).status).to.equal(200);
      expect(await read()).to.include('agenda.presented');
      expect((await cast()).data.code).to.equal('vote_closed');
      expect((await control('open', 0)).data.code).to.equal('assembly_changed');
      expect((await control('open', 1)).status).to.equal(200);
      expect(await read()).to.include('vote.opened');
      expect((await cast()).data.code).to.equal('vote_closed');
      expect((await api('POST', url(a) + '/live', { token, body: { action: 'presence', code: getOwn(a, owner).code, remote: true } })).status).to.equal(200);
      expect(getOwn(await get(a), owner).remote).to.equal(true);
      expect((await cast(otherItem)).data.code).to.equal('vote_closed');
      await control('suspend', 2);
      expect((await cast()).data.code).to.equal('vote_closed');
      await control('resume', 3);
      expect((await cast()).status).to.equal(200);
      expect((await cast()).data.code).to.equal('vote_closed');
      expect((await control('close', 4)).status).to.equal(200);
      expect((await get(a, owner)).agenda[0].ballot.result.for.count).to.equal(1);
      expect((await participate(a, other, '/vote/' + item, { vote: 'refused' })).data.code).to.equal('vote_closed');
      expect((await setState(a, 'closed')).status).not.to.equal(200);
    } finally {
      await reader.cancel();
    }
  });

  it('Should accept to change a vote until all of them are confirmed', async () => {
    const { assembly, items } = await createOpened(['simple', 'simple', 'none']);
    const vote = (path, value) => participate(assembly, owner, '/vote' + path, { vote: value });
    expect((await vote('/' + items[0], 'refused')).status).to.equal(200);
    expect((await vote('/' + items[0], 'voted')).status).to.equal(200);
    expect((await vote('/' + items[2], 'voted')).data.code).to.equal('vote_closed');
    expect((await vote('/' + items[1], 'unknown')).status).to.equal(400);
    expect((await vote('', true)).data.code).to.equal('vote_missing');
    expect((await vote('/' + items[1], 'skipped')).status).to.equal(200);
    expect((await vote('', true)).status).to.equal(200);
    expect((await vote('/' + items[1], 'voted')).data.code).to.equal('vote_closed');
    expect((await participate(assembly, owner, '/attendance', { type: 'absent' })).data.code).to.equal('attendance_closed');
    const data = await get(assembly);
    expect(getOwn(data, owner)).to.include({ attend: true, voted: true });
    expect(getOwn(data, owner).votes).to.deep.equal({ [items[0]]: 'voted', [items[1]]: 'skipped' });
    expect(getOwn(data, other).votes).to.deep.equal({});
  });

  it('Should weight the votes with the fractions, according to the majority', async () => {
    // The first owner has 600 of the 1000 votes
    const { assembly, items } = await createOpened(['simple', 'absolute', 'double', 'simple']);
    const votes = { [owner._id]: ['voted', 'voted', 'voted', 'skipped'], [other._id]: ['refused', 'refused', 'refused', 'refused'] };
    for (const user of [owner, other]) {
      for (const [index, item] of items.entries()) {
        await participate(assembly, user, '/vote/' + item, { vote: votes[user._id][index] });
      }
    }
    expect(await get(assembly, owner)).to.not.have.property('results');
    expect(getOwn(await get(assembly, owner), other)).to.not.have.property('votes');
    expect((await get(assembly)).results.items.map(({ adopted }) => adopted)).to.deep.equal([true, true, false, false]);

    expect((await setState(assembly, 'closed')).status).to.equal(200);
    const { results } = await get(assembly, owner);
    expect(results.total).to.deep.equal({ weight: 1000, count: 2 });
    expect(results.attendance.present).to.deep.equal({ weight: 1000, count: 2 });
    expect(results.items[0]).to.deep.equal({
      agendaitem: items[0], for: { weight: 600, count: 1 }, against: { weight: 400, count: 1 }, abstention: { weight: 0, count: 0 }, adopted: true
    });
    expect((await participate(assembly, owner, '/vote/' + items[0], { vote: 'refused' })).data.code).to.equal('vote_closed');
    expect((await api('DELETE', url(assembly), { token })).status).to.equal(422);
  });

  it('Should ignore the abstentions for a simple majority, but not for the other ones', async () => {
    const { assembly, items } = await createOpened(['simple', 'absolute']);
    for (const item of items) {
      await participate(assembly, owner, '/vote/' + item, { vote: 'skipped' });
      await participate(assembly, other, '/vote/' + item, { vote: 'voted' });
    }
    expect((await get(assembly)).results.items.map(({ adopted }) => adopted)).to.deep.equal([true, false]);
  });

  it('Should let a manager record the votes, except the confirmed ones', async () => {
    const { assembly, items: [item] } = await createOpened();
    const record = (votes, user = c.admin) => api('PUT', url(assembly) + '/agenda/' + item + '/votes', { token: user.token, body: { votes } });
    expect((await record({ [owner._id]: 'voted' }, owner)).status).to.equal(401);
    const res = await record({ [owner._id]: 'voted', [other._id]: 'refused' });
    expect(res.data.results.items[0].for.weight).to.equal(600);
    expect((await record({ [other._id]: null })).data.results.items[0].against.count).to.equal(0);
    expect((await record({ [c.admin._id]: 'voted' })).status).to.equal(400);
    expect((await participate(assembly, owner, '/vote', {})).status).to.equal(200);
    expect((await record({ [owner._id]: 'refused' })).data.code).to.equal('vote_closed');
    expect((await record({ [owner._id]: 'voted', [other._id]: 'voted' })).status).to.equal(200);
    // An item can be withdrawn during the assembly: it has no result anymore
    expect((await api('PUT', url(assembly) + '/agenda/' + item, { token, body: { state: 'notapplicable', mention: 'Withdrawn' } })).status).to.equal(200);
    expect((await get(assembly)).results.items).to.deep.equal([]);
  });

  it('Should only let the representative vote with a procuration', async () => {
    const { assembly, items: [item] } = await createOpened();
    const attend = (body, as = owner) => participate(assembly, owner, '/attendance', body, as);
    const vote = (as) => participate(assembly, owner, '/vote/' + item, { vote: 'voted' }, as);
    expect((await vote(other)).status).to.equal(404);
    expect((await attend({ type: 'user', user: { email: 'nobody@test.com' } })).data.code).to.equal('user_unknown');
    expect((await attend({ type: 'user', user: { email: { $ne: null } } })).data.code).to.equal('user_unknown');
    expect((await attend({ type: 'user', user: { email: owner.email } })).data.code).to.equal('procuration_self');
    expect((await attend({ type: 'user', user: { email: other.email } })).status).to.equal(200);
    expect((await vote(owner)).status).to.equal(404);
    expect((await vote(other)).status).to.equal(200);
    expect((await attend({ type: 'self' }, other)).status).to.equal(404);
    expect((await get(assembly)).results.attendance.represented).to.deep.equal({ weight: 600, count: 1 });
    // The owner finally comes: the votes of the representative are forgotten
    expect((await attend({ type: 'self' })).status).to.equal(200);
    expect(getOwn(await get(assembly), owner).votes).to.deep.equal({});
    expect((await vote(other)).status).to.equal(404);
    expect((await vote(owner)).status).to.equal(200);
  });

  it('Should follow the steps of an assembly', async () => {
    const assembly = await create();
    expect((await setState(assembly, 'opened')).data.code).to.equal('assembly_state');
    expect((await setState(assembly, 'published')).data.code).to.equal('assembly_agenda');
    const item = await addItem(assembly, 'Item');
    expect((await participate(assembly, owner, '/attendance', { type: 'self' })).status).to.equal(422);
    expect((await setState(assembly, 'published')).status).to.equal(200);
    expect((await participate(assembly, owner, '/attendance', { type: 'self' })).status).to.equal(200);
    expect((await participate(assembly, owner, '/vote/' + item, { vote: 'voted' })).data.code).to.equal('vote_closed');
    expect((await api('DELETE', url(assembly) + '/agenda/' + item, { token })).status).to.equal(422);
    await api('PUT', url(assembly) + '/agenda/' + item, { token, body: { label: 'Changed', majority: 'none', mention: 'Note' } });
    expect((await get(assembly)).agenda[0]).to.include({ label: 'Item', majority: 'simple', mention: 'Note' });
    expect((await setState(assembly, 'closed')).status).to.equal(422);
    expect((await setState(assembly, 'opened')).status).to.equal(200);
    expect(getOwn(await get(assembly), owner).attend).to.equal(true);
    expect((await setState(assembly, 'canceled')).status).to.equal(422);
  });

  it('Should use the owners and fractions at the opening, with one participant by owner', async () => {
    const d = await createCondominium();
    await context.db.collection('condominiums').updateOne({ _id: new ObjectId(d.condo._id) }, { $set: { region: 'en' } });
    const first = await createUser();
    const second = await createUser();
    const setOwner = (index, user) => api('POST', d.base + '/estate/' + d.estates[index]._id + '/owner', { token: d.admin.token, body: { type: 'user', user: { email: user.email } } });
    await setOwner(0, first);
    await setOwner(1, first);
    const base = d.base + '/meeting/assembly';
    const { data: { _id, participants: [participant] } } = await api('POST', base, { token: d.admin.token, body: { label: 'A', type: 'ordinary', date: new Date().toISOString() } });
    expect(participant).to.include({ owner: first._id, weight: 1000 });
    expect(participant.estates).to.have.length(2);
    await api('POST', base + '/' + _id + '/agenda/create', { token: d.admin.token, body: { level: 0, label: 'I', description: 'D', majority: 'simple', state: 'opened' } });
    const state = (value) => api('PUT', base + '/' + _id + '/state', { token: d.admin.token, body: { state: value } });
    await state('published');
    await setOwner(1, second);
    const setShare = (fraction) => api('PUT', d.base + '/estates/shares', { token: d.admin.token, body: { estates: [{ _id: d.estates[1]._id, fraction }] } });
    await setShare(0);
    expect((await state('opened')).data.code).to.equal('estate_shares_missing');
    await setShare(300);
    expect((await state('opened')).status).to.equal(200);
    const { data } = await api('GET', base + '/' + _id, { token: d.admin.token });
    expect(data.participants.map(({ owner, weight }) => [owner, weight])).to.deep.equal([[first._id, 600], [second._id, 300]]);
    expect(data.participants[0].code).to.equal(participant.code);
    const notifications = await context.db.collection('notifications').find({ label: 'A', title: 'notif.voteopened' }).toArray();
    expect(notifications.map(({ user }) => user.toString()).sort()).to.deep.equal([first._id, second._id].sort());
  });

  it('Should only give to the co-owners their own voting code', async () => {
    const assembly = await create();
    await addItem(assembly, 'Item');
    await setState(assembly, 'published');
    const { code } = getOwn(assembly, owner);
    const path = '/participant/' + encodeURIComponent(code);
    const read = async (user) => [
      (await api('GET', c.base + '/meeting/assemblies', { token: user.token })).data.find(({ _id }) => _id === assembly._id),
      (await api('GET', url(assembly) + '?withRefs=true', { token: user.token })).data,
      (await api('GET', url(assembly) + path + '?withRefs=true', { token: user.token })).data
    ];
    for (const data of await read(owner)) {
      expect(getOwn(data, owner).code).to.equal(code);
      expect(getOwn(data, other)).to.not.have.property('code');
    }
    for (const data of await read(c.admin)) {
      expect(data.participants.every((participant) => participant.code)).to.equal(true);
    }
    // With a procuration, the other owner votes instead of this one
    await api('POST', url(assembly) + path + '/attendance', { token: owner.token, body: { type: 'user', user: { email: other.email } } });
    for (const data of await read(other)) {
      expect(data.participants.every((participant) => participant.code)).to.equal(true);
    }
  });
});
