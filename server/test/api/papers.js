import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect } from 'chai';
import { MongoClient, ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { createInvoicePDF } from '../invoicefile.js';
import { YEAR, createSCI } from '../sci.js';
import { context } from '../setup.js';

const DAY = 86400000;

describe('Accounts and supporting documents of an assembly', function () {
  this.timeout(60000);
  let container;
  before(async () => {
    ({ default: container } = await import('../../container.js'));
  });

  const addInvoice = async (condoid, name) => {
    const condo = await container.get('condominium').getById(condoid);
    return String((await container.get('invoice').save(condo, createInvoicePDF({ lines: [name] }), name))._id);
  };

  /** Two owners, an invoice of 100 euros, and an assembly. */
  async function prepare() {
    const c = await createCondominium();
    const books = getBooks(c);
    const users = [await createUser(), await createUser()];
    for (const [index, { email }] of users.entries()) {
      await books.call('POST', '/estate/' + c.estates[index]._id + '/owner', { type: 'user', user: { email } });
    }
    const document = await addInvoice(c.condo._id, 'Water');
    const expense = await books.call('POST', '/expense', { category: await books.getCategory(), label: 'Water', fromdate: new Date().toISOString(), amount: 100, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' }, document });
    expect(expense.status, JSON.stringify(expense.data)).to.equal(200);
    const { data: { _id } } = await books.call('POST', '/meeting/assembly', { label: 'AG', type: 'ordinary', date: new Date(Date.now() + 40 * DAY).toISOString(), place: 'Hall' });
    const url = '/meeting/assembly/' + _id;
    await books.call('POST', url + '/agenda/create', { level: 0, label: 'Accounts', description: 'D', majority: 'simple', state: 'opened' });
    const setState = async (state) => expect((await books.call('PUT', url + '/state', { state })).status).to.equal(200);
    const as = (user, method, path) => api(method, c.base + path, { token: user.token });
    return { c, books, users, document, url, setState, as, assembly: _id };
  }

  it('Should let the participants read the chosen invoices until the end of the assembly', async () => {
    const t = await prepare();
    const [owner] = t.users;
    const papers = t.url + '/papers';
    const { data } = await t.books.call('GET', papers);
    expect(data.documents).to.have.length(1);
    expect(data.documents[0]).to.include({ _id: t.document, label: 'Water', amount: 100, type: 'invoice', chosen: false });
    expect(data.documents[0].exercises).to.deep.equal([(await t.books.getExercise())._id]);
    expect((await t.books.call('PUT', papers, { documents: [String(new ObjectId())] })).status).to.equal(400);
    await t.books.call('POST', t.url + '/agenda/create', { level: 0, label: 'Budget', description: 'D', majority: 'simple', state: 'opened' });
    const links = (await t.books.call('GET', t.url)).data.agenda.map(i => ({ item: i._id, document: t.document }));
    expect((await t.books.call('PUT', papers, { documents: [], links: [{ ...links[0], item: String(new ObjectId()) }] })).status).to.equal(400);
    expect((await t.books.call('PUT', papers, { documents: [], links })).status).to.equal(200);
    const saved = (await t.books.call('GET', t.url)).data;
    expect(saved.paperLinks).to.have.length(2);
    expect(saved.papers).to.deep.equal([t.document]);
    // Not before the agenda is published
    expect((await t.as(owner, 'GET', papers)).status).to.equal(404);
    await t.setState('published');
    const list = (await t.as(owner, 'GET', papers)).data;
    expect(Object.keys(list)).to.deep.equal(['documents']);
    expect(list.documents.map(({ _id }) => _id)).to.deep.equal([t.document]);
    const file = await t.as(owner, 'GET', papers + '/' + t.document);
    expect(file.status).to.equal(200);
    expect(file.data).to.match(/^%PDF-/);
    // Only there, and only the chosen ones
    expect((await t.as(owner, 'GET', '/document/' + t.document)).status).to.equal(404);
    const other = await addInvoice(t.c.condo._id, 'Private');
    expect((await t.as(owner, 'GET', papers + '/' + other)).status).to.equal(404);
    const proxy = new ObjectId((await createUser())._id);
    const collection = context.db.collection('assemblies');
    const filter = { _id: new ObjectId(t.assembly) };
    await collection.updateOne(filter, { $set: { 'participants.0.procuration': proxy } });
    const headers = { 'Vote-Token': container.get('assembly').getLinkToken(t.assembly, proxy) };
    const download = async doc => (await fetch(context.baseUrl + '/vote/papers/' + doc, { headers })).status;
    expect(await download(t.document)).to.equal(200);
    expect(await download(other)).to.equal(404);
    await collection.updateOne(filter, { $unset: { 'participants.0.procuration': '' } });
    expect(await download(t.document)).to.be.greaterThan(399);
    expect((await api('PUT', t.c.base + papers, { token: owner.token, body: { documents: [] } })).status).to.equal(401);
    expect((await t.as(await createUser(), 'GET', papers)).status).to.equal(401);
    await t.setState('opened');
    expect((await t.as(owner, 'GET', papers)).status).to.equal(200);
    await t.setState('closed');
    expect((await t.as(owner, 'GET', papers + '/' + t.document)).status).to.equal(404);
    expectCode(await t.books.call('PUT', papers, { documents: [] }), 'assembly_state');
  });

  it('Should only list the estates of a person when asked', async () => {
    const { users, as, c, books } = await prepare();
    const list = async (owner) => (await as(users[0], 'GET', '/estates' + (owner ? '?owner=' + owner._id : ''))).data.map(({ _id }) => _id);
    expect(await list()).to.have.length(c.estates.length);
    expect(await list(users[0])).to.deep.equal([c.estates[0]._id]);
    // Sold
    await books.call('POST', '/estate/' + c.estates[0]._id + '/owner', { type: 'user', user: { email: users[1].email } });
    expect((await as(users[1], 'GET', '/estates?owner=' + users[0]._id)).data).to.deep.equal([]);
  });

  it('Should forget a removed document, and hide the ones of a member who does not participate', async () => {
    const t = await prepare();
    await t.setState('published');
    await t.books.call('PUT', t.url + '/papers', { documents: [t.document] });
    // They bought their estate after the publication
    const buyer = await createUser();
    await t.books.call('POST', '/estate/' + t.c.estates[0]._id + '/owner', { type: 'user', user: { email: buyer.email } });
    expect((await t.as(buyer, 'GET', t.url + '/papers')).status).to.equal(404);
    expect((await t.books.call('DELETE', '/document/' + t.document)).status).to.equal(200);
    expect((await t.books.call('GET', t.url)).data.papers).to.deep.equal([]);
    expect((await t.as(t.users[1], 'GET', t.url + '/papers')).data.documents).to.deep.equal([]);
  });

  it('Should join the accounts of a closed year to the letters', async () => {
    const t = await prepare();
    const documents = container.get('document');
    const { generatePDF } = documents;
    await t.books.age();
    const year = await t.books.getExercise();
    await t.setState('published');
    const isDone = async () => (await t.books.call('GET', '/guide/assembly/' + t.assembly)).data.steps.find(({ key }) => key === 'doc_accounts').done;
    try {
      documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
      const generate = (accounts) => t.books.call('POST', t.url + '/convocation', { accounts });
      expectCode(await generate(year._id), 'convocation_accounts');
      expectCode(await generate(String(new ObjectId())), 'convocation_accounts');
      expect((await t.books.call('PUT', '/accounting/exercise/' + year._id + '/state', { state: 'closed' })).status).to.equal(200);
      expect(await isDone()).to.equal(false);
      const { status, data } = await generate(year._id);
      expect(status, JSON.stringify(data)).to.equal(200);
      expect((await t.books.call('GET', t.url)).data.accounts).to.equal(year._id);
      expect(await isDone()).to.equal(true);
      await t.books.call('DELETE', '/document/' + data.convocation);
      expect(await isDone()).to.equal(false);
      expect((await generate()).status).to.equal(200);
      expect((await t.books.call('GET', t.url)).data.accounts).to.equal(null);
      expect(await isDone()).to.equal(false);
    } finally {
      documents.generatePDF = generatePDF;
    }
  });

  it('Should do the same for an SCI', async () => {
    const s = await createSCI();
    const document = await addInvoice(s.condo._id, 'Roof');
    expect((await s.operate('repairs', 50, { property: s.property._id, document })).status).to.equal(200);
    const call = (method, path, token = s.admin.token, body = undefined) => api(method, s.base + path, { token, body });
    const { data: { _id } } = await call('POST', '/meeting/assembly', undefined, { label: 'AG', type: 'ordinary', date: new Date(Date.now() + 40 * DAY).toISOString() });
    const url = '/meeting/assembly/' + _id;
    await call('POST', url + '/agenda/create', undefined, { level: 0, label: 'Accounts', description: 'D', majority: 'simple', state: 'opened' });
    await call('PUT', url + '/state', undefined, { state: 'published' });
    const { data } = await call('GET', url + '/papers');
    expect(data.documents.map((item) => item._id)).to.deep.equal([document]);
    expect(data.documents[0].exercises).to.have.length(1);
    await call('PUT', url + '/papers', undefined, { documents: [document] });
    expect((await call('GET', url + '/papers', s.associate.token)).data.documents[0].label).to.equal('repairs');
  });

  it('Should refuse the VAT which is too old to be deducted', async () => {
    const s = await createSCI({ regime: 'is', company: { vat: 'quarter' } });
    const condo = new ObjectId(s.condo._id);
    const reports = container.get('scireport');
    const old = new Date(Date.UTC(YEAR - 2, 1, 10));
    // Not declared yet: its own return can have it
    await reports.checkDeduction(condo, old);
    const add = (year) => context.db.collection('scivatreturns').insertOne({ condo, period: year + '-01', fromdate: new Date(Date.UTC(year, 0, 1)), todate: new Date(Date.UTC(year, 2, 31)), lines: {}, declared: {} });
    await add(YEAR - 2);
    expect((await reports.checkDeduction(condo, old).catch((error) => error)).code).to.equal('vat_expired');
    await add(YEAR - 1);
    await reports.checkDeduction(condo, new Date(Date.UTC(YEAR - 1, 1, 10)));
  });

  it('Should limit the emails to the representatives', async () => {
    const { default: express } = await import('express');
    const { default: meetingRoutes } = await import('../../routes/condominium/meeting.js');
    const { default: config } = await import('../../config.js');
    const participant = { code: 'abc', owner: new ObjectId() };
    const pass = (req, res, next) => next();
    const services = {
      authentication: { authenticateAccessToken: (req, res, next) => { req.user = { _id: participant.owner }; next(); } },
      condominium: { checkCondoPermissions: pass, getCondoPermissionsForUser: async () => ['read', 'participate'] },
      assembly: { getByParticipant: async () => ({ participants: [participant] }), canVoteFor: () => true, resendLink: async () => ({ sent: true }), updateParticipantAttendance: async () => ({ matched: 1 }) },
      track: { create: () => undefined }
    };
    const app = express();
    app.use(express.json());
    const previous = config.limitAttempts;
    config.limitAttempts = true;
    try {
      meetingRoutes(app, { get: (name) => services[name] });
    } finally {
      config.limitAttempts = previous;
    }
    const server = await new Promise((resolve) => { const instance = app.listen(0, () => resolve(instance)); });
    const send = async (action, body = {}) => (await fetch('http://localhost:' + server.address().port + '/condominium/1/meeting/assembly/2/participant/abc/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status;
    const repeat = async (count, ...values) => {
      const list = [];
      for (let i = 0; i < count; ++i) {
        list.push(await send(...values));
      }
      return list.filter((status) => status === 200).length;
    };
    try {
      expect(await repeat(7, 'link')).to.equal(5);
      expect(await repeat(12, 'attendance', { type: 'guest' })).to.equal(10);
      expect(await repeat(12, 'attendance', { type: 'self' })).to.equal(12);
    } finally {
      await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
    }
  });

  it('Should create the example of the development once, with balanced accounts', async function () {
    this.timeout(120000);
    const uri = new URL(process.env.MONGODB_URI);
    uri.pathname = '/syncoop_demo';
    const root = path.resolve(import.meta.dirname, '../..');
    const seed = (env = {}) => promisify(execFile)(process.execPath, ['scripts/dev-seed.js', '--demo'], { cwd: root, env: { ...process.env, MONGODB_URI: uri.href, ...env } });
    expect(await seed({ NODE_ENV: 'production' }).catch(({ stderr }) => stderr)).to.include('Only for the development');
    expect((await seed()).stdout).to.include('Example created');
    const client = new MongoClient(uri.href);
    try {
      const db = client.db();
      expect(await db.collection('condominiums').countDocuments()).to.equal(3);
      expect(await db.collection('accountingexercices').countDocuments({ state: 'closed' })).to.equal(1);
      expect((await db.collection('assemblies').findOne()).papers).to.have.length(3);
      for (const { label, splits } of await db.collection('accountingentries').find().toArray()) {
        expect(Math.round(splits.reduce((sum, { debit = 0, credit = 0 }) => sum + debit - credit, 0) * 100), label).to.equal(0);
      }
      // Last year can be closed
      const drafts = { state: 'draft', date: { $lt: new Date(Date.UTC(YEAR + 1, 0, 1)) } };
      for (const name of ['accountingentries', 'scioperations']) {
        expect((await db.collection(name).find(drafts).toArray()).map(({ label }) => label).join(), name).to.equal('');
      }
      expect((await seed()).stdout).to.include('not added');
      expect(await db.collection('condominiums').countDocuments()).to.equal(3);
    } finally {
      await client.db().dropDatabase();
      await client.close();
    }
  });
});
