import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { startCalendar } from '../caldav.js';
import { api, createCondominium, createUser, localDay } from '../helpers.js';
import { context } from '../setup.js';

const PASSWORD = 'app password';

describe('Dates in the calendar of a user', () => {
  let c, owner, calendar, service;
  const own = (method, end = '', body = undefined, token = c.admin.token) => api(method, '/user/calendar' + end, { token, body });
  const add = async (title, days, values) => (await api('POST', c.base + '/calendar', { token: c.admin.token, body: { title, date: localDay(days), ...values } })).data._id;
  const account = () => ({ url: calendar.url, username: 'jane', password: PASSWORD });
  const getTitles = () => [...calendar.files.values()].map((content) => /SUMMARY:(.*)\r\n/.exec(content)[1]).sort();
  const configure = (local) => api('PUT', '/modules/caldav/settings', { token: c.admin.token, body: { proof: { password: 'long-secret-1' }, values: { local } } });
  let party;

  before(async () => {
    c = await createCondominium();
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    calendar = await startCalendar(PASSWORD);
    const { default: container } = await import('../../container.js');
    service = container.get('calendarsync');
    party = await add('Party', 3);
    await add('Secret', 4, { managers: true });
    await add('Old', -200);
    await api('POST', c.base + '/task', { token: c.admin.token, body: { label: 'Call', duedate: localDay(5) } });
  });
  after(async () => {
    await api('POST', '/modules/caldav/settings/reset', { token: c.admin.token, body: { proof: { password: 'long-secret-1' } } });
    await calendar.stop();
  });

  it('Should only open the network of the server when it is allowed, and never send the password elsewhere', async () => {
    expect((await own('PUT', '/caldav', account())).data.code).to.equal('calendar_address');
    expect((await own('PUT', '/caldav', { ...account(), url: calendar.url.replace('http:', 'https:') })).data.code).to.equal('address_forbidden');
    expect(calendar.calls).to.eql([]);
    expect((await configure(true)).status).to.equal(200);
    const { createServer } = await import('node:http');
    const other = createServer((req, res) => res.writeHead(301, { Location: calendar.url + '/remote.php/dav/' }).end());
    await new Promise((resolve) => other.listen(0, '127.0.0.1', resolve));
    expect((await own('PUT', '/caldav', { ...account(), url: 'http://127.0.0.1:' + other.address().port })).data.code).to.equal('calendar_address');
    await new Promise((resolve) => other.close(resolve));
    expect(calendar.calls).to.eql([]);
  });

  it('Should find the calendars of the account, and create its own one', async () => {
    expect((await own('PUT', '/caldav', { ...account(), password: 'wrong' })).data.code).to.equal('calendar_refused');
    const { status, data } = await own('PUT', '/caldav', account());
    expect(status, JSON.stringify(data)).to.equal(200);
    expect([...calendar.calendars.values()]).to.eql(['Personal', 'Syncoop']);
    // The same one is found again
    await own('PUT', '/caldav', { ...account(), password: '' });
    expect(calendar.calendars.size).to.equal(2);
    const [item] = (await own('GET')).data;
    expect(item).to.deep.include({ provider: 'caldav', state: { copied: 0 }, values: { url: calendar.url, username: 'jane', calendar: 'Syncoop' } });
    expect(JSON.stringify(item)).not.to.contain(PASSWORD);
  });

  it('Should send each date once, then only what changed', async () => {
    expect((await own('POST', '/caldav/copy')).data).to.include({ copied: 3 });
    expect(getTitles()).to.eql(['Party (My condominium)', 'Secret (My condominium)', 'Task: Call (My condominium)']);
    expect([...calendar.files.keys()].every((name) => name.startsWith('syncoop-'))).to.equal(true);
    const getChanges = async () => {
      calendar.calls = [];
      await service.runAll();
      return calendar.calls.map((call) => call.split(' ')[0]);
    };
    expect(await getChanges()).to.eql([]);
    await api('PUT', c.base + '/calendar/' + party, { token: c.admin.token, body: { title: 'Big party', date: localDay(6) } });
    expect(await getChanges()).to.eql(['PUT']);
    expect(calendar.files.size).to.equal(3);
    expect(getTitles()[0]).to.equal('Big party (My condominium)');
    // What somebody else wrote there is not touched
    calendar.files.set([...calendar.calendars.keys()][1] + '/mine.ics', 'SUMMARY:Mine\r\n');
    await api('DELETE', c.base + '/calendar/' + party, { token: c.admin.token });
    expect(await getChanges()).to.eql(['DELETE']);
    expect(getTitles()).to.eql(['Mine', 'Secret (My condominium)', 'Task: Call (My condominium)']);
  });

  it('Should only give to an owner what they can see', async () => {
    party = await add('Garden', 3);
    calendar.files.clear();
    expect((await own('PUT', '/caldav', { ...account(), calendar: 'Home' }, owner.token)).status).to.equal(200);
    await own('POST', '/caldav/copy', undefined, owner.token);
    expect(getTitles()).to.eql(['Garden (My condominium)']);
  });

  it('Should stop with a refused password, or without its calendar, and tell it once', async () => {
    const count = () => context.db.collection('notifications').countDocuments({ title: 'notif.calendar', user: { $in: [new ObjectId(c.admin._id), new ObjectId(owner._id)] } });
    await add('Another one', 7);
    calendar.password = 'changed';
    await service.runAll();
    calendar.calls = [];
    await service.runAll();
    expect(calendar.calls).to.eql([]);
    expect(await count()).to.equal(2);
    expect((await own('GET')).data[0].state.error).to.equal('calendar_refused');
    calendar.password = PASSWORD;
    calendar.calendars.clear();
    expect((await own('POST', '/caldav/copy')).data.error).to.equal('calendar_missing');
    // Connected again, everything is sent to the new one
    expect((await own('PUT', '/caldav', { ...account(), password: '' })).status).to.equal(200);
    calendar.files.clear();
    expect((await own('POST', '/caldav/copy')).data).to.deep.include({ copied: 4 });
    expect(calendar.files.size).to.equal(4);
  });

  it('Should forget everything when it is removed', async () => {
    expect((await own('DELETE', '/caldav')).status).to.equal(200);
    expect((await own('DELETE', '/caldav')).status).to.equal(404);
    expect((await own('POST', '/caldav/copy')).status).to.equal(404);
    for (const name of ['connectors', 'calendars', 'calendardates']) {
      expect(await context.db.collection(name).countDocuments({ condo: new ObjectId(c.admin._id) }), name).to.equal(0);
    }
  });
});
