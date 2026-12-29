import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';

describe('French assemblies', () => {
  let users;
  before(async () => {
    users = [];
    for (let i = 0; i < 7; ++i) {
      users.push(await createUser());
    }
  });

  /** An assembly with one owner by fraction, and the given majorities. */
  const start = async (fractions, majorities = ['simple'], states = ['published', 'opened'], guided = false) => {
    const c = await createCondominium();
    const token = c.admin.token;
    const estates = [...c.estates];
    for (let num = 3; num <= fractions.length; ++num) {
      estates.push((await api('POST', c.base + '/estate', {
        token, body: { type: 'appartment', num, area: 50, fraction: 1, resident: 1, owners: [], estateset: c.estateset._id }
      })).data);
    }
    await api('PUT', c.base + '/estates/shares', { token, body: { estates: fractions.map((fraction, index) => ({ _id: estates[index]._id, fraction })) } });
    for (const index of fractions.keys()) {
      await api('POST', c.base + '/estate/' + estates[index]._id + '/owner', { token, body: { type: 'user', user: { email: users[index].email } } });
    }
    const { data: created } = await api('POST', c.base + '/meeting/assembly', { token, body: { guided, label: 'Yearly', type: 'ordinary', date: new Date().toISOString() } });
    const url = c.base + '/meeting/assembly/' + created._id;
    const items = [];
    for (const majority of majorities) {
      items.push((await api('POST', url + '/agenda/create', { token, body: { level: 0, label: 'Item', description: 'D', majority, state: 'opened' } })).data._id);
    }
    const setState = (state) => api('PUT', url + '/state', { token, body: { state } });
    for (const state of states) {
      expect((await setState(state)).status, state).to.equal(200);
    }
    const get = async (user = c.admin) => (await api('GET', url, { token: user.token })).data;
    const codes = new Map(created.participants.map(({ owner, code }) => [owner, code]));
    const send = (user, path, body, as = user) => api('POST', url + '/participant/' + codes.get(user._id) + path, { token: as.token, body });
    const vote = (item, votes) => api('PUT', url + '/agenda/' + item + '/votes', { token, body: { votes: Object.fromEntries(votes.map((value, index) => [users[index]._id, value]).filter(([, value]) => value)) } });
    const second = (item, as = c.admin) => api('POST', url + '/agenda/' + item + '/secondvote', { token: as.token });
    return { c, token, url, items, setState, get, send, vote, second };
  };
  const guest = (firstname) => ({ type: 'guest', guest: { contact: { firstname, lastname: 'Guest' } } });
  const represent = (user) => ({ type: 'user', user: { email: user.email } });

  it('Freezes a guided first ballot and presents the second ballot immediately', async () => {
    const a = await start([350, 330, 320], ['absolute'], undefined, true);
    const item = a.items[0];
    const command = (action, revision, id = item) => api('POST', a.url + '/live', { token: a.token, body: { action, revision, item: id } });
    await command('present', 0);
    await command('open', 1);
    expect((await a.vote(item, ['voted', 'refused', 'skipped'])).status).to.equal(200);
    expect((await a.second(item)).status).not.to.equal(200);
    await command('close', 2);
    const second = await a.second(item);
    expect(second.status, JSON.stringify(second.data)).to.equal(200);
    const next = second.data.agenda[1]._id;
    expect(second.data.live).to.include({ item: next, phase: 'discussion', revision: 4 });
    await command('open', 4, next);
    await a.vote(next, ['voted', 'voted', 'refused']);
    await command('close', 5, next);
    expect((await a.setState('closed')).status).to.equal(200);
    expect((await a.get()).results.items.map(i => i.for.weight)).to.deep.equal([350, 680]);
  });

  it('Should reduce the votes of a co-owner who has more than half of them', async () => {
    const a = await start([600, 300, 100]);
    const { participants, totalweight } = await a.get();
    expect(participants.map(({ fraction, weight }) => [fraction, weight])).to.deep.equal([[600, 400], [300, 300], [100, 100]]);
    expect(totalweight).to.equal(800);
    const { data } = await a.vote(a.items[0], ['voted', 'refused', 'refused']);
    expect(data.results.items[0].adopted).to.equal(false);
    const half = await start([500, 300, 200]);
    expect((await half.get()).participants.map(({ weight }) => weight)).to.deep.equal([500, 300, 200]);
  });

  it('Should limit the procurations of the same person to three', async () => {
    const a = await start([300, 300, 100, 100, 100, 100], ['simple'], ['published']);
    for (const index of [1, 2, 3]) {
      expect((await a.send(users[index], '/attendance', represent(users[0]))).status).to.equal(200);
    }
    expect((await a.send(users[4], '/attendance', represent(users[0]))).data.code).to.equal('procuration_limit');
    expect((await a.send(users[3], '/attendance', { type: 'self' })).status).to.equal(200);
    expect((await a.send(users[4], '/attendance', represent(users[0]))).status).to.equal(200);
    // The property manager never represents a co-owner
    expect((await a.send(users[3], '/attendance', represent(a.c.admin))).data.code).to.equal('procuration_manager');
  });

  it('Should recognize a representative without account', async () => {
    const a = await start([300, 300, 100, 100, 100, 100], ['simple'], ['published']);
    for (const [index, name] of [[0, 'Gus'], [1, 'gus '], [2, 'GUS']]) {
      expect((await a.send(users[index], '/attendance', guest(name))).status).to.equal(200);
    }
    expect((await a.send(users[3], '/attendance', guest('Gus'))).data.code).to.equal('procuration_limit');
    expect((await a.send(users[3], '/attendance', guest('Other'))).status).to.equal(200);
  });

  it('Should accept more procurations up to 10% of the votes, checked again at the opening', async () => {
    const a = await start([10, 10, 10, 10, 10, 450, 500], ['simple'], ['published']);
    for (const index of [1, 2, 3, 4]) {
      expect((await a.send(users[index], '/attendance', represent(users[0]))).status).to.equal(200);
    }
    const { data: estates } = await api('GET', a.c.base + '/estates', { token: a.token });
    const setShares = (fraction) => api('PUT', a.c.base + '/estates/shares', {
      token: a.token, body: { estates: estates.filter(({ num }) => num > 5).map(({ _id }) => ({ _id, fraction })) }
    });
    await setShares(10);
    expect((await a.setState('opened')).data.code).to.equal('procuration_limit');
    await setShares(400);
    expect((await a.setState('opened')).status).to.equal(200);
  });

  it('Should allow a second vote with a simple majority after an absolute one', async () => {
    const a = await start([350, 330, 320], ['absolute', 'absolute']);
    const [item, low] = a.items;
    await a.vote(low, ['refused', 'refused', 'voted']);
    const { data } = await a.vote(item, ['voted', 'refused', 'skipped']);
    expect(data.results.items.map(({ adopted, secondvote }) => [adopted, secondvote])).to.deep.equal([[false, 'simple'], [false, undefined]]);
    expect((await a.second(low)).data.code).to.equal('secondvote_refused');
    expect((await a.second(item, users[0])).status).to.equal(401);
    expect((await a.send(users[0], '/vote/' + low, { vote: 'refused' })).status).to.equal(200);
    expect((await a.send(users[0], '/vote', {})).status).to.equal(200);
    const { data: assembly } = await a.second(item);
    expect(assembly.agenda.map(({ majority, ended = false }) => [majority, ended])).to.deep.equal([['absolute', true], ['simple', false], ['absolute', false]]);
    const again = assembly.agenda[1]._id;
    expect(assembly.agenda[1].secondof).to.equal(item);
    expect((await a.second(item)).data.code).to.equal('secondvote_refused');

    // The first vote is final, and the co-owners who confirmed their votes vote again only for this item
    expect((await a.vote(item, ['voted', 'voted'])).data.code).to.equal('vote_closed');
    expect((await api('PUT', a.url + '/agenda/' + item, { token: a.token, body: { state: 'notapplicable' } })).status).to.equal(422);
    expect((await a.get()).participants[0].voted).to.equal(false);
    expect((await a.send(users[0], '/vote/' + low, { vote: 'voted' })).data.code).to.equal('vote_closed');
    expect((await a.send(users[0], '/vote', {})).data.code).to.equal('vote_missing');
    expect((await a.send(users[0], '/vote/' + again, { vote: 'voted' })).status).to.equal(200);
    expect((await a.send(users[0], '/vote', {})).status).to.equal(200);
    expect((await a.vote(again, [undefined, 'refused', 'skipped'])).data.results.items[1]).to.include({ adopted: true });
    expect((await a.get()).participants[0].voted).to.equal(true);
    expect((await context.db.collection('notifications').find({ condo: new ObjectId(a.c.condo._id), title: 'notif.secondvote' }).toArray())).to.have.length(3);
  });

  it('Should allow a second vote with an absolute majority after a double one', async () => {
    const a = await start([400, 200, 200, 200], ['double', 'double', 'double']);
    await a.vote(a.items[0], ['voted', 'voted', 'refused', 'refused']);
    await a.vote(a.items[1], ['voted', 'refused', 'refused', 'refused']);
    const { data } = await a.vote(a.items[2], ['voted', 'voted', 'voted', 'refused']);
    // Half of the present co-owners are needed, not only one third of the votes
    expect(data.results.items.map(({ adopted, secondvote }) => [adopted, secondvote])).to.deep.equal([[false, 'absolute'], [false, undefined], [true, undefined]]);
    const { data: assembly } = await a.second(a.items[0]);
    expect(assembly.agenda[1].majority).to.equal('absolute');
    // There is no third vote
    const { data: again } = await a.vote(assembly.agenda[1]._id, ['voted', 'refused', 'refused', 'refused']);
    expect(again.results.items[1]).to.include({ adopted: false }).and.not.have.property('secondvote');
  });

  it('Should generate the minutes of a closed assembly once', async () => {
    const { default: container } = await import('../../container.js');
    const documents = container.get('document');
    const a = await start([400, 300, 300]);
    const generate = (as = a.c.admin) => api('POST', a.url + '/minutes', { token: as.token, body: { president: ' Paul ', other: 'x' } });
    const generatePDF = documents.generatePDF;
    const urls = [];
    try {
      documents.generatePDF = async () => { throw new Error('No browser'); };
      expect((await generate()).data.code).to.equal('minutes_refused');
      await a.setState('closed');
      expect((await generate(users[0])).status).to.equal(401);
      expect((await generate()).status).to.equal(500);
      documents.generatePDF = async (condoid, urlkey, parameters) => {
        urls.push(documents.getPDFUrl(urlkey, parameters));
        return { _id: new ObjectId(), filetype: 'pdf' };
      };
      const results = await Promise.all([generate(), generate()]);
      expect(results.map(({ status }) => status).sort()).to.deep.equal([200, 422]);
      expect(urls).to.have.length(1);
      expect(urls[0]).to.match(new RegExp('/pdf' + a.url.replace('/assembly', '') + '/minutes$'));
      const assembly = await a.get(users[0]);
      expect(assembly.bureau).to.deep.equal({ president: 'Paul', secretary: '', scrutineers: '' });
      const { data: [doc] } = await api('GET', a.c.base + '/document', { token: users[0].token });
      expect(doc).to.include({ _id: assembly.minutes, name: 'Minutes - Yearly', category: 'general_assemblies' });
      await api('DELETE', a.c.base + '/document/' + doc._id, { token: a.token });
      expect(await a.get()).to.not.have.property('minutes');
      expect((await generate()).status).to.equal(200);
    } finally {
      documents.generatePDF = generatePDF;
    }
  });
});
