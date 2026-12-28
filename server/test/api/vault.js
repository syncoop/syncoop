import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';

describe('Digiposte', () => {
  let container, modules, original, owner, condo, vault, active, delivered, failure;
  const provider = {
    id: 'digiposte', name: 'Digiposte', account: () => 'partner',
    enrol: async () => {}, active: async () => active,
    deposit: async (member, name) => {
      delivered.push(name);
      if (failure) throw failure;
    }
  };
  const doc = async (name, values = {}) => {
    const record = { _id: new ObjectId(), condo, name, category: 'contracts', created: new Date(), filetype: 'pdf', ...values };
    await context.db.collection('documents').insertOne(record);
    return String(record._id);
  };
  before(async () => {
    const c = await createCondominium();
    condo = new ObjectId(c.condo._id);
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    container = (await import('../../container.js')).default;
    modules = container.get('module');
    original = modules.getFirst;
    modules.getFirst = kind => kind === 'vault' ? provider : original.call(modules, kind);
    const VaultService = (await import('../../services/VaultService.js')).default;
    vault = new VaultService({ get: key => key === 'document' ? { readFile: async () => Buffer.from('%PDF-') } : container.get(key) });
    delivered = [];
  });
  after(() => { modules.getFirst = original; });

  it('only offers readable PDFs and sends new documents in selected categories once', async () => {
    const call = (action, data = {}) => api('POST', '/user/vault', { token: owner.token, body: { action, ...data } });
    const hidden = await doc('Private', { forusers: [] });
    await doc('Image', { filetype: 'jpg' });
    await doc('Older', { created: new Date(0) });
    expect((await call('enrol', { consent: true, email: 'other@example.org' })).status).to.equal(400);
    expect((await call('enrol', { consent: true })).data.active).to.equal(false);
    active = true;
    expect((await call('check')).data.files.map(file => file.name)).to.eql(['Older']);
    expect((await call('send', { document: hidden })).status).to.equal(400);
    expect((await call('rules', { types: ['contracts'] })).status).to.equal(200);
    await doc('New');
    await doc('Taxes', { category: 'taxes' });
    await vault.runAll();
    await vault.runAll();
    expect(delivered).to.eql(['New']);
    await vault.forget({ owner: new ObjectId(owner._id) });
  });

  it('limits tenants to their own lease receipts and never repeats an uncertain deposit', async () => {
    const lease = new ObjectId();
    const email = 'tenant@example.org';
    await context.db.collection('scileases').insertOne({ _id: lease, condo, tenants: [{ email }] });
    const receipt = await doc('Receipt', { forusers: [] });
    await context.db.collection('scirentcalls').insertOne({ condo, lease, type: 'rent', receipt: new ObjectId(receipt) });
    const call = (action, data = {}) => vault.view({ condo, lease }, { email, action, ...data }, owner._id);
    let refused;
    try {
      await call('enrol', { consent: true, email: 'other@example.org' });
    } catch (error) {
      refused = error.status;
    }
    expect(refused).to.equal(400);
    await call('enrol', { consent: true });
    expect((await call('check')).files.map(file => file.name)).to.eql(['Receipt']);
    failure = new Error('timeout');
    expect((await call('send', { document: receipt })).history[0].state).to.equal('unknown');
    await call('send', { document: receipt });
    expect(delivered.filter(name => name === 'Receipt')).to.have.length(1);
    await vault.forget({ lease });
  });

  it('encodes the PDF bytes and SHA256 digest', async () => {
    const { certified } = await import('../../modules/digiposte/index.js');
    const form = certified('A;B', 'TYPE', Buffer.from('abc'));
    expect(form.get('title')).to.equal('A B');
    expect(form.get('size')).to.equal('3');
    expect(form.get('hash')).to.equal('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await form.get('file').text()).to.equal('abc');
  });

  it('authenticates, invites and requires a personalized active membership before delivery', async () => {
    const fetch = globalThis.fetch;
    const calls = [];
    const base = 'https://api.laposte.fr/digiposte/v3';
    const path = '/partner/partner/memberships';
    let personalized = false;
    globalThis.fetch = async (url, options) => {
      if (!String(url).startsWith(base)) return fetch(url, options);
      calls.push({ path: url.slice(base.length), ...options });
      if (url.includes('/oauth/token')) return Response.json({ access_token: 'token', expires_in: 3600 });
      if (options.method === 'POST') return new Response(null, { status: 201 });
      return Response.json({ partner_user_id: 'member', status: 4, is_personalized: personalized });
    };
    try {
      await modules.saveSettings('digiposte', { key: 'example', client: 'client', secret: 'secret', partner: 'partner', nature: 'PDF_TYPE' });
      await modules.setActive('digiposte', true);
      const adapter = await original.call(modules, 'vault');
      await adapter.enrol('member', 'test@example.org');
      expect(await adapter.active('member')).to.equal(false);
      personalized = true;
      expect(await adapter.active('member')).to.equal(true);
      await adapter.deposit('member', 'Receipt', Buffer.from('%PDF-'));
      expect(calls.map(item => item.path)).to.eql(['/oauth/token?grant_type=client_credentials', '/partner/partner', path, path + '/member', path + '/member', path + '/member/documents/certified']);
      expect(calls[0].headers.Authorization).to.equal('Basic ' + Buffer.from('client:secret').toString('base64'));
      expect(calls[2].headers).to.include({ 'X-Okapi-Key': 'example', Authorization: 'Bearer token' });
      expect(JSON.parse(calls[2].body)).to.eql({ partner_user_id: 'member', email: 'test@example.org', send_mail: true });
      expect(calls.at(-1).body.get('type')).to.equal('PDF_TYPE');
    } finally {
      globalThis.fetch = fetch;
      await context.db.collection('modules').deleteOne({ _id: 'digiposte' });
    }
  });
});
