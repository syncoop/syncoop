import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';

describe('Representatives and convening letters', () => {
  let c, token, users, container, externalcontact, sendRepresentative;
  let emails = [];
  before(async () => {
    ({ default: container } = await import('../../container.js'));
    externalcontact = container.get('externalcontact');
    sendRepresentative = externalcontact.sendRepresentative;
    externalcontact.sendRepresentative = async (guest, values, language) => {
      emails.push({ to: guest.contact.email, language, ...values });
      return {};
    };
    c = await createCondominium(undefined, 'fr');
    token = c.admin.token;
    users = [await createUser(), await createUser()];
    for (const [index, user] of users.entries()) {
      await api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token, body: { type: 'user', user: { email: user.email } } });
    }
  });
  after(() => {
    externalcontact.sendRepresentative = sendRepresentative;
  });

  const create = async (states = ['published'], guided = false) => {
    emails = [];
    const body = { guided, label: 'Yearly', type: 'ordinary', date: '2030-06-01T12:00:00Z', place: 'Town hall' };
    const { data: assembly } = await api('POST', c.base + '/meeting/assembly', { token, body });
    const url = c.base + '/meeting/assembly/' + assembly._id;
    const { data: { _id: item } } = await api('POST', url + '/agenda/create', { token, body: { level: 0, label: 'Item', description: 'D', majority: 'absolute', state: 'opened' } });
    const setState = (state) => api('PUT', url + '/state', { token, body: { state } });
    for (const state of states) {
      expect((await setState(state)).status).to.equal(200);
    }
    const codes = users.map(({ _id }) => assembly.participants.find(({ owner }) => owner === _id).code);
    const attend = (index, attendance) => api('POST', url + '/participant/' + codes[index] + '/attendance', { token: users[index].token, body: attendance });
    return { assembly, url, item, setState, codes, attend, body };
  };
  const guest = (firstname, email) => ({ type: 'guest', guest: { contact: { firstname, lastname: 'Proxy', email } } });
  const link = async (method, path, votetoken, body) => {
    const response = await fetch(context.baseUrl + '/vote' + path, {
      method, headers: { 'Vote-Token': votetoken, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body)
    });
    return { status: response.status, data: await response.json().catch(() => undefined) };
  };
  const received = (count) => waitFor(() => emails.length >= count, 'Missing email');

  it('Synchronizes a guided ballot through the authorized representative stream', async () => {
    const a = await create(undefined, true);
    await a.attend(0, guest('Live', 'live@test.com'));
    await received(1);
    const key = emails[0].token;
    await a.setState('opened');
    const stream = await fetch(context.baseUrl + '/vote/live/events', { headers: { 'Vote-Token': key }, signal: AbortSignal.timeout(6000) });
    expect(stream.status).to.equal(200);
    const reader = stream.body.getReader();
    try {
      await reader.read();
      for (const [revision, action] of ['present', 'open'].entries()) {
        await api('POST', a.url + '/live', { token, body: { action, revision, item: a.item } });
        expect(new TextDecoder().decode((await reader.read()).value)).to.include(revision ? 'vote.opened' : 'agenda.presented');
      }
      expect((await link('GET', '', key)).data.assembly.live.phase).to.equal('voting');
      expect((await link('POST', '/' + a.codes[0] + '/item/' + a.item, key, { vote: 'voted' })).status).to.equal(200);
    } finally {
      await reader.cancel();
    }
  });

  it('Should let a representative without account vote for all the co-owners they represent', async () => {
    const a = await create();
    expect((await a.attend(0, guest('Paul', 'paul@test.com'))).status).to.equal(200);
    await received(1);
    expect((await a.attend(1, guest('paul', 'Paul@test.com'))).status).to.equal(200);
    await received(2);
    expect(emails[1]).to.include({ to: 'paul@test.com', key: 'representative', language: 'fr', place: 'Town hall', token: emails[0].token });
    expect(emails[1].owners).to.have.length(2);
    const votetoken = emails[0].token;

    const { status, data } = await link('GET', '', votetoken);
    expect(status).to.equal(200);
    expect(data.participants.map(({ code }) => code)).to.have.members(a.codes);
    // Only what is needed to vote
    expect(JSON.stringify(data)).to.not.include('@test.com');
    expect((await link('POST', '/' + a.codes[0] + '/item/' + a.item, votetoken, { vote: 'voted' })).data.code).to.equal('vote_closed');

    await a.setState('opened');
    await received(3);
    expect(emails).to.have.length(3);
    expect(emails[2]).to.include({ key: 'voteopened', token: votetoken });
    expect((await link('POST', '/' + a.codes[0], votetoken)).data.code).to.equal('vote_missing');
    for (const [index, vote] of ['voted', 'refused'].entries()) {
      expect((await link('POST', '/' + a.codes[index] + '/item/' + a.item, votetoken, { vote })).status).to.equal(200);
      expect((await link('POST', '/' + a.codes[index], votetoken)).status).to.equal(200);
    }
    expect((await link('GET', '', votetoken)).data.participants.every(({ voted }) => voted)).to.equal(true);
    expect((await link('POST', '/' + a.codes[0] + '/item/' + a.item, votetoken, { vote: 'refused' })).data.code).to.equal('vote_closed');
    const { data: assembly } = await api('GET', a.url, { token });
    expect(assembly.results.attendance.represented.count).to.equal(2);
    expect(assembly.results.items[0].for.count).to.equal(1);
    expect(JSON.stringify(assembly)).to.not.include(votetoken);
  });

  it('Should let a user who is not a member vote with their link, without opening the condominium', async () => {
    const [stranger, other] = [await createUser(), await createUser()];
    const a = await create();
    const getToken = (user) => api('GET', '/meeting/assembly/' + a.assembly._id + '/link', { token: user.token });
    const getNotifications = async (user, route) => (await context.db.collection('notifications').find({ user: new ObjectId(user._id), route }).toArray()).map(({ title }) => title);
    const page = '/vote/' + a.assembly._id;
    expect((await getToken(stranger)).status).to.equal(404);
    expect((await a.attend(0, { type: 'user', user: { email: stranger.email } })).status).to.equal(200);
    await received(1);
    expect(emails[0]).to.include({ to: stranger.email, key: 'representative' });
    const votetoken = emails[0].token;
    expect((await getToken(stranger)).data).to.deep.equal({ token: votetoken });
    expect((await getToken(other)).status).to.equal(404);
    await waitFor(async () => (await getNotifications(stranger, page)).includes('notif.representative'), 'Missing notification');
    expect((await api('GET', a.url, { token: stranger.token })).status).to.equal(401);
    expect((await api('POST', a.url + '/participant/' + a.codes[0] + '/link', { token: users[0].token })).status).to.equal(200);
    const { data: assembly } = await api('GET', a.url + '?withRefs=true', { token });
    expect(assembly.participants.find(({ code }) => code === a.codes[0]).refs.procuration.link).to.equal(true);

    await a.setState('opened');
    await received(3);
    expect(emails[2]).to.include({ to: stranger.email, key: 'voteopened', token: votetoken });
    await waitFor(async () => (await getNotifications(stranger, page)).includes('notif.voteopened'), 'Missing notification');
    expect((await link('GET', '', votetoken)).data.participants.map(({ code }) => code)).to.deep.equal([a.codes[0]]);
    expect((await link('POST', '/' + a.codes[0] + '/item/' + a.item, votetoken, { vote: 'voted' })).status).to.equal(200);
    expect((await link('POST', '/' + a.codes[0], votetoken)).status).to.equal(200);
    expect((await api('GET', a.url, { token })).data.results.items[0].for.count).to.equal(1);
  });

  it('Should not send a link to a representative who is a member', async () => {
    const a = await create();
    expect((await a.attend(0, { type: 'user', user: { email: users[1].email } })).status).to.equal(200);
    expect((await api('POST', a.url + '/participant/' + a.codes[0] + '/link', { token: users[0].token })).data.code).to.equal('link_unsent');
    await a.setState('opened');
    await waitFor(() => context.db.collection('notifications').findOne({ user: new ObjectId(users[1]._id), title: 'notif.voteopened', route: '/condominium/' + c.condo._id + '/meeting/' + a.assembly._id }), 'Missing notification');
    expect(emails).to.deep.equal([]);
    expect((await api('POST', a.url + '/participant/' + a.codes[0] + '/vote/' + a.item, { token: users[1].token, body: { vote: 'voted' } })).status).to.equal(200);
  });

  it('Should refuse the links which are forged, of somebody else, or whose procuration was removed', async () => {
    const a = await create(['published', 'opened']);
    await a.attend(0, guest('Paul', 'paul@test.com'));
    await received(1);
    // The same name with another address is another person
    await a.attend(1, guest('Paul', 'other@test.com'));
    await received(2);
    const [paul, other] = emails.map((email) => email.token);
    expect(other).to.not.equal(paul);
    expect((await link('GET', '', paul)).data.participants).to.have.length(1);
    expect((await link('POST', '/' + a.codes[1] + '/item/' + a.item, paul, { vote: 'voted' })).status).to.equal(404);
    const [assemblyid, , signature] = paul.split('-');
    for (const forged of ['', 'x', paul.slice(0, -1) + (paul.endsWith('0') ? '1' : '0'), [assemblyid, other.split('-')[1], signature].join('-'), [assemblyid, users[0]._id, signature].join('-')]) {
      expect((await link('GET', '', forged)).data.code, forged).to.equal('link_invalid');
    }
    await link('POST', '/' + a.codes[0] + '/item/' + a.item, paul, { vote: 'voted' });
    await a.attend(0, { type: 'self' });
    expect((await link('GET', '', paul)).data.code).to.equal('link_invalid');
    expect((await link('POST', '/' + a.codes[0] + '/item/' + a.item, paul, { vote: 'voted' })).status).to.equal(422);
    const { data: assembly } = await api('GET', a.url, { token });
    expect(assembly.participants.find(({ code }) => code === a.codes[0]).votes).to.deep.equal({});
  });

  it('Should send the link again, only for the owner and the managers', async () => {
    const a = await create();
    const resend = (as) => api('POST', a.url + '/participant/' + a.codes[0] + '/link', { token: as.token });
    expect((await resend(users[0])).data.code).to.equal('link_unsent');
    await a.attend(0, guest('Paul', 'paul@test.com'));
    await received(1);
    expect((await resend(users[1])).status).to.equal(404);
    expect((await resend(users[0])).status).to.equal(200);
    expect((await resend(c.admin)).status).to.equal(200);
    expect(emails).to.have.length(3);
    await a.attend(0, guest('Nomail'));
    expect((await resend(users[0])).data.code).to.equal('link_unsent');
  });

  it('Should write the email in the language of the organisation', async () => {
    const values = { key: 'voteopened', owners: ['Ann & Bob'], label: 'AG', date: new Date('2030-06-01T12:00:00Z'), place: 'Mairie', condoname: 'Lilas', token: 'abc' };
    const recipient = { contact: { firstname: 'Paul', email: 'paul@test.com' } };
    const { subject, html, text } = await sendRepresentative.call(externalcontact, recipient, values, 'fr');
    expect(subject).to.equal('Votes ouverts: AG');
    expect(html).to.include('/vote/abc"').and.to.include('Ann &amp; Bob').and.to.not.include('vous avez un compte');
    expect(text).to.include('juin 2030').and.to.include('14:00').and.to.include('Mairie');
    const en = await sendRepresentative.call(externalcontact, recipient, { ...values, key: 'representative' }, 'en');
    expect(en.subject).to.equal('You represent a co-owner: AG');
  });

  it('Should generate the convening letters once, only for the managers', async () => {
    const documents = container.get('document');
    const generatePDF = documents.generatePDF;
    const a = await create([]);
    const generate = (as = c.admin) => api('POST', a.url + '/convocation', { token: as.token });
    const update = (place) => api('POST', a.url, { token, body: { ...a.body, place } });
    try {
      documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
      expect((await generate()).data.code).to.equal('convocation_refused');
      await a.setState('published');
      expect((await update('School')).status).to.equal(200);
      expect((await generate(users[0])).status).to.equal(401);
      expect((await Promise.all([generate(), generate()])).map(({ status }) => status).sort()).to.deep.equal([200, 422]);
      const { data: assembly } = await api('GET', a.url, { token });
      expect(assembly).to.include({ place: 'School', organizer: c.admin.email });
      const list = async (as) => (await api('GET', c.base + '/document', { token: as.token })).data.filter(({ _id }) => _id === assembly.convocation);
      expect((await list(c.admin))[0].name).to.equal('Convocations - Yearly');
      expect(await list(users[0])).to.deep.equal([]);
      expect((await update('Elsewhere')).data.code).to.equal('convocation_exists');
      await api('DELETE', c.base + '/document/' + assembly.convocation, { token });
      expect((await update('Elsewhere')).status).to.equal(200);
      expect((await generate()).status).to.equal(200);
    } finally {
      documents.generatePDF = generatePDF;
    }
  });

  it('Should replace the attendance sheet, only for the managers', async () => {
    const documents = container.get('document');
    const generatePDF = documents.generatePDF;
    const a = await create([]);
    const generate = (as = c.admin) => api('POST', a.url + '/attendancesheet', { token: as.token });
    const list = async (as) => (await api('GET', c.base + '/document', { token: as.token })).data.filter(({ name }) => name === 'Feuille de présence - Yearly').map(({ _id }) => _id);
    try {
      documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
      expect((await generate()).data.code).to.equal('attendancesheet_refused');
      await a.setState('published');
      expect((await generate(users[0])).status).to.equal(401);
      const { data: first } = await generate();
      expect(await list(c.admin)).to.deep.equal([first.attendancesheet]);
      expect(await list(users[0])).to.deep.equal([]);
      await a.setState('opened');
      // The previous one stays when the generation fails
      documents.generatePDF = async () => { throw new Error('No browser'); };
      expect((await generate()).status).to.equal(500);
      expect(await list(c.admin)).to.deep.equal([first.attendancesheet]);
      documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
      const { data: second } = await generate();
      expect(second.attendancesheet).to.not.equal(first.attendancesheet);
      expect(await list(c.admin)).to.deep.equal([second.attendancesheet]);
      expect((await api('GET', a.url, { token })).data.attendancesheet).to.equal(second.attendancesheet);
    } finally {
      documents.generatePDF = generatePDF;
    }
  });
});
