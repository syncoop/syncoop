import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { api, createCondominium, createUser, localDay } from '../helpers.js';
import { context } from '../setup.js';

describe('Calendar server', () => {
  let c, owner, password;
  const PATH = '/user/calendarserver';
  const call = async (method, path, { body, depth, as = password, headers } = {}) => {
    const response = await fetch(context.baseUrl + path, { method, redirect: 'manual', headers: { ...(as && { Authorization: 'Basic ' + Buffer.from('anyone:' + as).toString('base64') }), ...(depth && { Depth: depth }), ...headers }, body });
    return { status: response.status, headers: response.headers, text: await response.text() };
  };
  const find = (path, properties, depth = '0', as = undefined) => call('PROPFIND', path, { depth, ...(as && { as }), body: '<?xml version="1.0"?><A:propfind xmlns:A="DAV:" xmlns:B="urn:ietf:params:xml:ns:caldav" xmlns:C="http://calendarserver.org/ns/"><A:prop>' + properties + '</A:prop></A:propfind>' });
  const add = async (title, days, values) => (await api('POST', c.base + '/calendar', { token: c.admin.token, body: { title, date: localDay(days), ...values } })).data._id;
  const home = () => '/caldav/calendars/' + c.condo._id + '/';
  const query = (filter = '') => call('REPORT', home(), { depth: '1', body: '<C:calendar-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:prop><D:getetag/><C:calendar-data/></D:prop><C:filter><C:comp-filter name="VCALENDAR">' + filter + '</C:comp-filter></C:filter></C:calendar-query>' });
  const getTitles = ({ text }) => [...text.matchAll(/SUMMARY:(.*)/g)].map(([, title]) => title.trim()).sort();

  before(async () => {
    c = await createCondominium();
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    await add('Party <&>', 3);
    await add('Secret', 40, { managers: true });
  });
  after(() => api('PUT', '/modules/caldavserver', { token: c.admin.token, body: { active: true } }));

  it('Should only open with its own password, shown once', async () => {
    expect((await api('GET', PATH, { token: c.admin.token })).data).to.have.all.keys('address', 'username');
    ({ password } = (await api('POST', PATH, { token: c.admin.token })).data);
    expect(password).to.match(/^[a-z2-9]{5}(-[a-z2-9]{5}){4}$/);
    expect(JSON.stringify(await context.db.collection('calendaraccesses').findOne({}))).to.not.include(password);
    const { status, headers } = await call('PROPFIND', '/caldav/', { as: 'long-secret-1' });
    expect([status, headers.get('www-authenticate')]).to.eql([401, 'Basic realm="Syncoop", charset="UTF-8"']);
    expect((await call('PROPFIND', '/caldav/', { as: null })).status).to.equal(401);
    // It gives nothing else
    expect((await api('GET', '/user/profile', { token: password })).status).to.equal(401);
    expect((await call('GET', '/user/profile')).status).to.equal(401);
  });

  it('Should be found by an application', async () => {
    const known = await call('GET', '/.well-known/caldav', { as: null });
    expect([known.status, known.headers.get('location')]).to.eql([301, '/caldav/']);
    const options = await call('OPTIONS', '/caldav/', { as: null, headers: { Origin: 'https://other.test' } });
    expect(options.headers.get('dav')).to.include('calendar-access');
    expect(options.headers.get('access-control-allow-origin')).to.equal(null);
    expect((await find('/caldav/', '<A:current-user-principal/>')).text).to.include('<d:current-user-principal><d:href>/caldav/user/</d:href>');
    const principal = await find('/caldav/user/', '<B:calendar-home-set/><A:unknown/><Z:colour xmlns:Z="urn:x"/>');
    expect(principal.status).to.equal(207);
    expect(principal.text).to.include('<c:calendar-home-set><d:href>/caldav/calendars/</d:href>').and.include('<d:unknown/><x:colour xmlns:x="urn:x"/></d:prop><d:status>HTTP/1.1 404 Not Found');
    const list = await find('/caldav/calendars/', '<A:resourcetype/><A:displayname/><C:getctag/><A:current-user-privilege-set/>', '1');
    expect(list.text).to.include('<d:href>' + home() + '</d:href>').and.include('<c:calendar/>').and.include('<d:displayname>My condominium</d:displayname>').and.include('<d:privilege><d:read/></d:privilege>').and.not.include('d:write');
  });

  it('Should give the dates, and the ones which are asked', async () => {
    const all = await query('<C:comp-filter name="VEVENT"/>');
    expect(all.status).to.equal(207);
    expect(getTitles(all)).to.eql(['Party &lt;&amp;&gt;', 'Secret']);
    const at = (days) => localDay(days).replaceAll('-', '') + 'T000000Z';
    expect(getTitles(await query('<C:comp-filter name="VEVENT"><C:time-range start="' + at(1) + '" end="' + at(10) + '"/></C:comp-filter>'))).to.eql(['Party &lt;&amp;&gt;']);
    expect(getTitles(await query('<C:comp-filter name="VTODO"/>'))).to.eql([]);
    const [href] = /\/caldav\/calendars\/[0-9a-f]+\/[0-9a-f]{32}\.ics/.exec(all.text);
    const several = await call('REPORT', home(), { body: '<C:calendar-multiget xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:prop><C:calendar-data/></D:prop><D:href>' + href + '</D:href><D:href>' + home() + 'gone.ics</D:href></C:calendar-multiget>' });
    expect(getTitles(several)).to.have.length(1);
    expect(several.text).to.include(home() + 'gone.ics</d:href><d:status>HTTP/1.1 404 Not Found');
    const file = await call('GET', href);
    expect(file.text).to.match(/^BEGIN:VCALENDAR/);
    expect(all.text).to.include(file.headers.get('etag').replaceAll('"', '&quot;'));
    expect((await call('GET', href, { headers: { 'If-None-Match': file.headers.get('etag') } })).status).to.equal(304);
    expect(getTitles(await call('GET', home()))).to.eql(['Party <&>', 'Secret']);
  });

  it('Should tell when something changed', async () => {
    const getTag = async () => /<s:getctag>(.*?)<\/s:getctag>/.exec((await find(home(), '<C:getctag/>')).text)[1];
    const before = await getTag();
    expect(await getTag()).to.equal(before);
    await add('Another one', 5);
    expect(await getTag()).to.not.equal(before);
  });

  it('Should never change anything', async () => {
    for (const method of ['PUT', 'DELETE', 'PROPPATCH', 'MKCALENDAR', 'POST', 'MOVE']) {
      expect((await call(method, home() + 'a.ics', { body: 'x' })).status, method).to.equal(403);
    }
    expect((await call('REPORT', home(), { body: '<D:sync-collection xmlns:D="DAV:"/>' })).status).to.equal(403);
    expect((await call('PROPFIND', '/caldav/', { body: '<a><b' })).status).to.be.oneOf([207, 400]);
  });

  it('Should only show what the user can see', async () => {
    const { data } = await api('POST', PATH, { token: owner.token });
    expect(getTitles(await call('GET', home(), { as: data.password }))).to.eql(['Another one', 'Party <&>']);
    const other = await createUser();
    const { data: stranger } = await api('POST', PATH, { token: other.token });
    expect((await call('GET', home(), { as: stranger.password })).status).to.equal(404);
    expect((await find('/caldav/calendars/', '<A:displayname/>', '1', stranger.password)).text).to.not.include('My condominium');
    // The organisation asks for the two-step sign-in
    await context.db.collection('hoas').updateOne({ _id: new ObjectId(c.hoa._id) }, { $set: { twofactor: true } });
    expect((await call('GET', home())).status).to.equal(404);
    await context.db.collection('hoas').updateOne({ _id: new ObjectId(c.hoa._id) }, { $unset: { twofactor: '' } });
  });

  it('Should end with the sessions, a new password, or the module', async () => {
    const isOpen = async () => (await call('PROPFIND', '/caldav/')).status;
    expect(await isOpen()).to.equal(207);
    await context.db.collection('users').updateOne({ _id: new ObjectId(c.admin._id) }, { $inc: { sessionversion: 1 } });
    expect(await isOpen()).to.equal(401);
    await context.db.collection('users').updateOne({ _id: new ObjectId(c.admin._id) }, { $inc: { sessionversion: -1 } });
    const { data } = await api('POST', PATH, { token: c.admin.token });
    expect(await isOpen()).to.equal(401);
    ({ password } = data);
    expect(await isOpen()).to.equal(207);
    const off = await api('PUT', '/modules/caldavserver', { token: c.admin.token, body: { active: false } });
    expect(off.status, JSON.stringify(off.data)).to.equal(200);
    expect(await isOpen()).to.equal(404);
    expect((await call('GET', '/.well-known/caldav')).status).to.equal(404);
    expect((await api('GET', PATH, { token: c.admin.token })).status).to.equal(404);
    await api('PUT', '/modules/caldavserver', { token: c.admin.token, body: { active: true } });
    expect((await api('DELETE', PATH, { token: c.admin.token })).status).to.equal(200);
    expect(await isOpen()).to.equal(401);
  });
});
