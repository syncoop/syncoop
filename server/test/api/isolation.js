import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';

// The only addresses which can be used without session
const PUBLIC = [
  'get /', 'get /health', 'post /auth/login', 'post /auth/twofactor', 'post /auth/twofactor/code', 'post /auth/passkey', 'post /auth/passkey/options', 'post /auth/register', 'put /auth/confirm/:username/:code', 'put /auth/confirmemail/:code',
  'post /copies', 'get /vote', 'get /delivery', 'get /sign', 'post /sign', 'get /pay', 'put /auth/lostpassword/:email', 'post /auth/resetpassword/:email/:code',
  'get /plan/pricing', 'post /plan/estimate',
  'get /modules/public', 'get /demo/:profile', 'post /oauth/register', 'post /oauth/token', 'post /oauth/revoke'
];
// These endpoints use partner credentials or a public token instead of a user session.
const external = new Map([
  ['get /captcha/:purpose', 404], ['post /agence/:slug', 400], ['get /agence/:slug', 404], ['post /agency-replies', 403], ['post /listing-leads', 400], ['post /dossierfacile/webhook', 403], ['get /applications/:token', 400],
  ['get /visits-public/:token', 400], ['post /visits-public/:token', 400], ['post /visits-public/:token/code', 400],
  ['get /listing-feeds/:token', 404]
]);
// The CalDAV discovery redirect accepts every method. Its destination checks credentials.
const isPublic = (route) => PUBLIC.includes(route) || route.endsWith(' /.well-known/caldav') || route.endsWith(' /.well-known/carddav') || /^\w+ \/(vote|representative|delivery|sign|pay)\//.test(route);

/** Every route of the server is called: a new one without the right check makes these tests fail. */
describe('Isolation', function () {
  this.timeout(60000);
  let routes;
  let c;
  let other;

  before(async function () {
    if (process.env.TEST_API_BASE) {
      this.skip();
    }
    const { default: app } = await import('../../app.js');
    routes = app.router.stack.filter(({ route }) => route).flatMap(({ route }) => Object.keys(route.methods).map((method) => ({ method, path: route.path, name: method + ' ' + route.path })));
    c = await createCondominium();
    other = await createCondominium();
  });

  const fill = (path, ids) => path.replace(/\{[^}]*\}/g, '').replace(/:(\w+)/g, (match, name) => ids[name] || new ObjectId().toString());
  const call = ({ method, path }, token, ids = {}) => api(method.toUpperCase(), fill(path, ids), { token, ...(['post', 'put', 'patch'].includes(method) && { body: {} }) });

  it('Should know all the routes', () => {
    expect(routes.length).to.be.greaterThan(150);
    expect(routes.filter(({ name }) => isPublic(name)).length).to.be.greaterThan(PUBLIC.length - 1);
  });

  it('Should return 404 for an unknown public demo profile', async () => {
    expect((await api('GET', '/demo/admin')).status).to.equal(404);
  });

  it('Should refuse everything without session', async () => {
    for (const route of routes.filter(({ name }) => !isPublic(name))) {
      expect((await call(route)).status, route.name).to.equal(external.get(route.name) ?? 401);
    }
  });

  it('Should refuse everything of a condominium and its organisation to a stranger', async () => {
    const stranger = await createUser();
    const ids = { condoid: c.condo._id, hoaid: c.hoa._id };
    const list = routes.filter(({ path }) => /^\/(condominium|hoa)\/:/.test(path));
    expect(list.length).to.be.greaterThan(100);
    for (const user of [stranger, other.admin]) {
      for (const route of list) {
        expect((await call(route, user.token, ids)).status, route.name).to.equal(401);
      }
    }
  });

  it('Should only let a co-owner read', async () => {
    const owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    // What the co-owners do by themselves
    const allowed = /\/expense-reviews\/:itemid\/advice$|\/(message|meeting)(\/|$)|\/sharing$|\/copies(?:\/:copy)?$|\/matters$|\/matters\/:itemid\/(comment|file)|\/polls\/:itemid\/answer$/;
    for (const route of routes.filter(({ method, path }) => method !== 'get' && /^\/condominium\/:/.test(path) && !allowed.test(path))) {
      expect((await call(route, owner.token, { condoid: c.condo._id })).status, route.name).to.equal(401);
    }
  });

  it('Should not find in a condominium what belongs to another one', async () => {
    // Identifiers of everything the other condominium has
    const documents = await context.db.collection('documents').insertOne({ name: 'Private', filetype: 'pdf', condo: new ObjectId(other.condo._id), created: new Date() });
    const { data: exercise } = await api('GET', other.base + '/accounting/exercise/current', { token: other.admin.token });
    const { data: budget } = await api('POST', other.base + '/budget', { token: other.admin.token, body: { label: 'Private', type: 'regular', amount: 100, division: { type: 'fraction' } } });
    const { data: numbers } = await api('GET', other.base + '/accounting/numbers', { token: other.admin.token });
    const number = (Array.isArray(numbers) ? numbers : []).find(({ condo }) => condo === other.condo._id);
    const ids = { condoid: c.condo._id, estateid: other.estates[0]._id, estatesetid: other.estateset._id, docid: documents.insertedId.toString(), exerciseid: exercise._id, budgetid: budget._id, ...(number && { numberid: number._id }) };
    const kept = ['estates', 'estatesets', 'documents', 'accountingexercices', 'budgets', 'accountingnumbers'];
    const getOthers = async () => JSON.stringify(await Promise.all(kept.map((name) => context.db.collection(name).find({ condo: new ObjectId(other.condo._id) }).sort({ _id: 1 }).toArray())));
    const before = await getOthers();
    const names = Object.keys(ids).filter((name) => name !== 'condoid').map((name) => ':' + name);
    for (const route of routes.filter(({ path }) => /^\/condominium\/:condoid/.test(path) && names.some((name) => path.includes(name)))) {
      const res = await call(route, c.admin.token, ids);
      const text = JSON.stringify(res.data ?? '');
      expect(text.includes('Private') || text.includes(other.condo._id), route.name + ' ' + text.slice(0, 200)).to.equal(false);
      expect(res.status, route.name).to.not.equal(500);
    }
    expect(await getOthers()).to.equal(before);
  });

  it('Should refuse the references to another condominium in what is sent', async () => {
    const token = c.admin.token;
    const { data: budget } = await api('POST', other.base + '/budget', { token: other.admin.token, body: { label: 'Private', type: 'regular', amount: 100, division: { type: 'fraction' } } });
    const { data: exercise } = await api('GET', c.base + '/accounting/exercise/current', { token });
    const foreign = await context.db.collection('accountingnumbers').findOne({ condo: new ObjectId(other.condo._id), code: '512-01' });
    const own = await context.db.collection('accountingnumbers').findOne({ condo: new ObjectId(c.condo._id), code: '512-01' });
    const stranger = await createUser();
    const requests = [
      ['/fundraising', { label: 'Call', budgets: [budget._id], splits: 1 }],
      ['/expense', { category: new ObjectId(), label: 'Expense', fromdate: new Date(), amount: 10, budget: budget._id, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' } }],
      ['/estate', { type: 'appartment', num: 9, area: 1, fraction: 1, resident: 1, estateset: other.estateset._id }],
      ['/accounting/exercise/' + exercise._id + '/entry', { label: 'Entry', date: new Date(), splits: [{ accountnumber: own._id, debit: 10 }, { accountnumber: foreign._id, credit: 10 }] }],
      ['/message/' + stranger._id, { subject: 'Hello', text: 'Text' }]
    ];
    for (const [path, body] of requests) {
      expect((await api('POST', c.base + path, { token, body })).status, path).to.equal(400);
    }
    // The owners are only added from their email address, by an action of their own
    const { data: estate } = await api('POST', c.base + '/estate', { token, body: { type: 'appartment', num: 9, area: 1, fraction: 1, resident: 1, owners: [{ user: stranger._id }], estateset: c.estateset._id } });
    expect((await api('GET', c.base + '/estate/' + estate._id + '?withRefs=1', { token })).data.owners).to.deep.equal([]);
    expect((await api('POST', c.base + '/estate/' + estate._id + '/owner', { token, body: { type: 'user', user: { email: { $ne: null } } } })).data.code).to.equal('user_unknown');
  });

  it('Should refuse the queries sent instead of a text, and the invalid identifiers', async () => {
    const token = c.admin.token;
    const account = '/accounting/account/' + new ObjectId();
    expect((await api('GET', c.base + account + '?withEntries=' + encodeURIComponent('{x'), { token })).status).to.equal(400);
    const { parseHistory } = await import('../../routes/condominium/accounting/history.js');
    expect(parseHistory('{"state":{"$ne":null},"type":"invoice"}')).to.deep.equal({ fromdate: undefined, todate: undefined, state: undefined, type: 'invoice' });
    expect((await api('GET', '/condominium/abc/properties', { token })).status).to.equal(400);
    expect((await api('GET', c.base + '/estate/abc', { token })).data).to.deep.equal({ message: 'The identifier is not valid.' });
  });

  it('Should only keep the real PDF files, of a reasonable size', async () => {
    const upload = (content, type = 'application/pdf') => {
      const body = new FormData();
      body.append('name', 'File');
      body.append('category', 'contracts');
      body.append('forusers', 'x');
      body.append('file', new Blob([content], { type }), 'file.pdf');
      return api('POST', c.base + '/document/upload', { token: c.admin.token, body });
    };
    expect((await upload('<html>')).data.code).to.equal('file_type');
    expect((await upload('Some text', 'application/pdf')).data.code).to.equal('file_type');
    expect((await upload(Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(11 * 1024 * 1024)]))).data.code).to.equal('file_too_large');
    expect((await api('POST', c.base + '/document/upload', { token: c.admin.token, body: new FormData() })).status).to.equal(400);
    // Only the content decides, whatever the browser says
    const { data: kept } = await upload('%PDF-1.4', 'text/html');
    const opened = await api('GET', c.base + '/document/' + kept._id + '/download', { token: c.admin.token });
    expect([opened.headers.get('content-type'), opened.headers.get('x-content-type-options')]).to.eql(['application/pdf', 'nosniff']);
    const { readdir } = await import('node:fs/promises');
    expect(await readdir(process.env.UPLOAD_DIRECTORY + '/' + c.condo._id)).to.have.length(1);
  });
});
