import { expect } from 'chai';
import { mkdtemp, mkdir, writeFile, readFile, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ObjectId } from 'mongodb';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';

describe('Operator tools', function () {
  this.timeout(90000);
  let admin, owner, other, config;
  const call = (method, url, body, who = admin) => api(method, url, { token: who.token, body });
  before(async () => {
    ({ default: config } = await import('../../config.js'));
    owner = await createUser();
    other = await createUser();
    admin = await createUser({ admin: true });
    const { default: container } = await import('../../container.js');
    const account = await context.db.collection('users').findOne({ username: admin.username });
    admin.weak = admin.token;
    admin.token = container.get('authentication').createSession(account, { strong: true }).accessToken;
  });

  it('keeps the public health endpoint minimal and protects operator actions', async () => {
    expect((await call('GET', '/operations/monitor', undefined, owner)).status).to.equal(401);
    expect((await api('GET', '/operations/monitor', admin)).data).to.include.keys('history', 'schedule', 'active', 'errors');
    expect((await call('POST', '/operations/backups', undefined, { token: admin.weak })).status).to.equal(403);
    expect((await call('GET', '/operations/tickets', undefined, { token: admin.weak })).status).to.equal(403);

    expect((await call('POST', '/operations/retry/unknown')).status).to.equal(422);
    expect((await call('PUT', '/operations/alerts', { email: 'bad' })).status).to.equal(422);
    expect((await call('GET', '/health')).data).not.to.have.any.keys('history', 'email');
  });

  it('isolates tickets and supports replies, closure and reopening', async () => {
    const { data: ticket } = await call('POST', '/support/tickets', { subject: 'Demo', text: 'Help' }, owner);
    const mine = '/support/tickets/' + ticket._id;
    const support = '/operations/tickets/' + ticket._id;
    expect((await call('GET', mine, undefined, other)).status).to.equal(404);
    expect((await call('POST', mine, { text: 'X' }, other)).status).to.equal(404);
    expect((await call('POST', support, { text: 'Answer' })).data.messages[1].operator).to.equal(true);
    expect((await call('POST', mine, { closed: true }, owner)).data.closed).to.equal(true);
    expect((await call('POST', support, { text: 'X' })).status).to.equal(400);
    expect((await call('POST', support, { closed: false })).data.closed).to.equal(false);
    expect((await call('GET', mine, undefined, owner)).data.messages).to.have.length(4);
  });

  it('enforces quotas and time-bound premium access', async () => {
    const c = await createCondominium();
    const key = c.hoa._id;
    const limits = '/operations/limits/' + key;
    expect((await call('PUT', limits, { entities: 1, collaborators: 0 })).status).to.equal(200);
    expect((await call('POST', '/hoa/' + key + '/manager', { email: owner.email }, c.admin)).data.code).to.equal('organisation_quota');
    expect((await call('POST', '/hoa/' + key + '/condominium', { condo: {} }, c.admin)).data.code).to.equal('organisation_quota');
    expect((await call('GET', '/operations/usage')).data.items.find(item => item._id === key)).to.include({ active: 1, lots: 2 });
    const before = config.plan;
    const { default: container } = await import('../../container.js');
    const plan = container.get('plan');
    const condo = await container.get('condominium').getById(c.condo._id);
    try {
      config.plan = {};
      for (const [trial, suspended, expected] of [['2099-01-01', false, true], ['2099-01-01', true, false], ['2020-01-01', false, false]]) {
        expect((await call('PUT', '/operations/subscription/' + key, { trial, suspended })).status).to.equal(200);
        expect(await plan.isActive(condo)).to.equal(expected);
        const coverage = await plan.portfolio({ _id: new ObjectId(key) }, [condo]);
        expect(coverage).to.include({ enabled: true, pro: false, suspended, limit: 1, collaborators: 0 });
        expect(!coverage.suspended && !!coverage.trial).to.equal(expected);
      }
    } finally { config.plan = before; }
  });

  it('previews and recovers only one missing entity and its files, refusing stale previews and corrupt data', async () => {
    const a = await createCondominium();
    const b = await createCondominium();
    const folder = await mkdtemp(path.join(tmpdir(), 'syncoop-recovery-'));
    const before = config.backup.directory;
    const doc = new ObjectId();
    const uploads = path.join(config.upload.directory, a.condo._id);
    const file = path.join(uploads, doc + '.pdf');
    try {
      config.backup.directory = folder;
      await mkdir(uploads, { recursive: true });
      await writeFile(file, 'snapshot');
      expect((await call('GET', '/operations/storage')).data.organisations[a.hoa._id]).to.equal(8);
      await context.db.collection('documents').insertOne({ _id: doc, condo: new ObjectId(a.condo._id), name: 'test', filetype: 'pdf' });
      const billing = context.db.collection('agencybills');
      const reservation = { _id: new ObjectId(), hoa: new ObjectId(a.hoa._id), condo: new ObjectId(a.condo._id),
        mandate: String(new ObjectId()), invoice: new ObjectId(), month: '2024-01', fees: 12000, matches: [] };
      await billing.insertOne(reservation);
      const agency = context.db.collection('agencyrecords');
      const listing = { _id: new ObjectId(), hoa: reservation.hoa, condo: reservation.condo, kind: 'listing', bookingToken: 'old-link' };
      await agency.insertOne(listing);
      const backup = await call('POST', '/operations/backups');
      expect(backup.status, JSON.stringify(backup.data)).to.equal(200);
      const { name } = backup.data;
      const url = '/operations/backups/' + name;
      const contents = await call('GET', url);
      expect(contents.status, JSON.stringify(contents.data)).to.equal(200);
      expect(contents.data.map(row => row._id)).to.include(a.hoa._id);
      for (const c of [a, b]) expect((await call('DELETE', c.base, {}, c.admin)).status).to.equal(200);
      expect((await call('DELETE', '/hoa/' + a.hoa._id, {}, a.admin)).status).to.equal(200);
      await billing.deleteOne({ _id: reservation._id });
      await agency.deleteOne({ _id: listing._id });
      const base = url + '/' + a.hoa._id;
      const preview = await call('POST', base + '/preview');
      expect(preview.data).to.include({ files: 1, organisation: true });
      const confirm = a.hoa._id;
      expect((await call('POST', base + '/restore', { confirm, digest: 'stale' })).status).to.equal(422);
      expect((await call('POST', base + '/restore', { confirm, digest: preview.data.digest })).status).to.equal(200);
      expect(await readFile(file, 'utf8')).to.equal('snapshot');
      expect(await billing.findOne({ _id: reservation._id })).to.eql(reservation);
      const restored = await agency.findOne({ _id: listing._id });
      expect(restored.kind).to.equal('listing');
      expect(restored).not.to.have.property('bookingToken');
      expect((await call('GET', a.base + '/properties', undefined, a.admin)).data.archived).to.exist;
      expect((await call('GET', b.base + '/properties', undefined, b.admin)).status).to.equal(404);
      await unlink(file);
      await writeFile(path.join(folder, name, 'uploads', a.condo._id, doc + '.pdf'), 'tampered');
      expect((await call('POST', base + '/preview')).status).to.equal(422);
    } finally {
      config.backup.directory = before;
      await rm(folder, { recursive: true, force: true });
    }
  });
});
