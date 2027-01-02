import { expect } from 'chai';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { readFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expectCode } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';
import { useProviders } from '../connectors.js';

describe('Modules', () => {
  let c, admin, user, config, service, modules;
  let checkModule, createHttp;
  const call = (method, path = '', body = undefined, token = admin.token) => api(method, '/modules' + path, { token, body });
  const find = async (id) => (await call('GET')).data.find((module) => module.id === id);
  const turn = (id, active) => call('PUT', '/' + id, { active });
  it('explains every built-in module in French and English', async () => {
    const catalogue = (await call('GET')).data;
    expect(catalogue).not.to.be.empty;
    for (const item of catalogue.filter(m => !m.private)) {
      for (const language of ['fr', 'en']) expect(item.description?.[language], item.id).to.be.a('string').and.not.empty;
    }
  });
  const configure = (id, values, proof = { password: 'long-secret-1' }) => call('PUT', '/' + id + '/settings', { proof, values });

  before(async () => {
    c = await createCondominium();
    admin = c.admin;
    user = await createUser();
    ({ default: config } = await import('../../config.js'));
    ({ modules } = await import('../../modules/index.js'));
    ({ checkModule } = await import('../../modules/contracts.js'));
    ({ createHttp } = await import('../../modules/http.js'));
    service = (await import('../../container.js')).default.get('module');
  });
  afterEach(() => context.db.collection('modules').deleteMany({}));

  it('requires a one-time local CAPTCHA for anonymous submissions only', async () => {
    expect((await turn('localcaptcha', true)).status).to.equal(200);
    const widget = await api('GET', '/captcha/contact');
    expect(widget.data).to.include('data:image/png');
    const key = widget.data.match(/data-key="([a-f0-9]+)"/)[1];
    const { answer } = await context.db.collection('captchachallenges').findOne({ key });
    const body = { captcha: { id: key, answer } };
    expect((await api('POST', '/auth/register', { body })).data.code).to.equal('captcha');
    expect((await api('PUT', '/auth/lostpassword/test@example.org', { body: {} })).data.code).to.equal('captcha');
    expect((await api('POST', '/visits-public/token/code', { body: {} })).data.code).to.equal('captcha');
    const post = token => api('POST', '/agence/test', { token, body });
    expect((await post(admin.token)).data?.code).not.to.equal('captcha');
    expect((await post()).data?.code).not.to.equal('captcha');
    expect((await post()).data.code).to.equal('captcha');
  });

  it('keeps reCAPTCHA secrets on the server and checks hostnames', async () => {
    expect((await configure('recaptcha', { sitekey: 'public-key', secret: 'private-key' })).status).to.equal(200);
    await turn('recaptcha', true);
    const widget = await api('GET', '/captcha/register');
    expect(widget.data).to.include('public-key').and.not.include('private-key');
    let hostname = 'unrelated.example.org';
    const mock = useProviders(() => ({ body: { success: true, hostname } }));
    try {
      const provider = await service.getFirst('captcha');
      expect(await provider.verify('register', { token: 'test' })).to.equal(false);
      hostname = new URL(config.websiteRoot).hostname;
      expect(await provider.verify('register', { token: 'test' })).to.equal(true);
      expect(mock.calls[0].url).to.equal('https://www.google.com/recaptcha/api/siteverify');
    } finally { mock.stop(); }
  });

  it('requires an authenticated inbound email gateway and exact reply addresses', async () => {
    const secret = 'a'.repeat(48);
    const domain = 'replies.example.org';
    expect((await configure('agencyreply', { domain, secret })).status).to.equal(200);
    await turn('agencyreply', true);
    const provider = await service.getFirst('agencyreply');
    const key = 'b'.repeat(48);
    const body = { from: 'client@example.org', to: provider.address(key), text: 'Reply' };
    expect(provider.receive('Bearer wrong', body)).to.equal(undefined);
    expect(provider.receive('Bearer ' + secret, { ...body, to: body.to + '.other' })).to.equal(undefined);
    expect(provider.receive('Bearer ' + secret, body)).to.equal(key);
  });

  it('uses Claude for generic text generation independently of invoice reading', async () => {
    expect(await find('anthropicai')).to.include({ active: false, kind: 'aiprovider' });
    const mock = useProviders(() => ({ body: { id: 'm', type: 'message', role: 'assistant', content: [{ type: 'text', text: 'Appartement à louer' }],
      stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } } }));
    try {
      await turn('anthropicai', true);
      const provider = await service.check('aiprovider', 'anthropicai');
      expect(provider.globalAccount({})).to.equal(undefined);
      expect(await provider.generate({ key: 'agency' }, { system: 'Summarize', input: 'Text' })).to.equal('Appartement à louer');
      expect(mock.calls).to.have.length(1);
      expect(JSON.parse(mock.calls[0].body).messages[0].content).to.equal('Text');
    } finally { mock.stop(); }
  });

  for (const [id, host, model, limit] of [
    ['openai', 'api.openai.com', 'gpt-4.1-mini', 'max_completion_tokens'],
    ['mistral', 'api.mistral.ai', 'mistral-small-latest', 'max_tokens']
  ]) it('configures ' + id + ' and rejects incomplete or refused answers', async () => {
    expect(await find(id)).to.include({ active: false, kind: 'aiprovider' });
    let finish = 'stop';
    const mock = useProviders((url, options) => {
      if (url.includes('/models/')) return { body: { id: model } };
      return { body: { choices: [{ finish_reason: finish, message: { content: ' Done ' } }] } };
    });
    try {
      await turn(id, true);
      const provider = await service.check('aiprovider', id);
      await provider.check({ key: 'local' });
      expect(mock.calls[0].url).to.equal('https://' + host + '/v1/models/' + model);
      const generate = () => provider.generate({ key: 'local' }, { system: 'Summarize', input: 'Hello', maxTokens: 500 });
      expect(await generate()).to.equal('Done');
      const call = mock.calls[1];
      expect(call.url).to.equal('https://' + host + '/v1/chat/completions');
      expect(call.headers.Authorization).to.equal('Bearer local');
      expect(JSON.parse(call.body)).to.deep.include({ model, [limit]: 500, messages: [{ role: 'system', content: 'Summarize' }, { role: 'user', content: 'Hello' }] });
      finish = 'length';
      expect((await generate().catch(e => e)).code).to.equal('mail_provider');
    } finally { mock.stop(); }
  });

  for (const id of ['openai', 'mistral']) it('shares ' + id + ' only with an enabled invoice reader', async () => {
    const container = (await import('../../container.js')).default;
    const invoices = container.get('invoice');
    const condo = await container.get('condominium').getById(c.condo._id);
    const { createInvoicePDF } = await import('../invoicefile.js');
    const pdf = createInvoicePDF({ lines: ['Facture F1'] });
    const fields = { supplier: 'Martin', siren: null, number: 'F1', date: null, duedate: null, total: 40, vat: null, currency: 'EUR', iban: null, credit: false };
    const mock = useProviders(url => url.includes('/models/') ? { body: { id: 'model' } }
      : { body: { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fields) } }] } });
    try {
      expect((await configure(id, { key: 'global', model: 'model' })).status).to.equal(200);
      await turn(id, true);
      expect(await invoices.getSettings(condo)).to.deep.equal({});
      const reader = id + 'invoice';
      expect((await configure(reader, { limit: 10, total: 100, plan: false })).status).to.equal(200);
      await turn(reader, true);
      const result = await invoices.read(condo, pdf);
      expect(result.source).to.equal('external');
      expect(result.fields.number).to.equal('F1');
      const call = mock.calls.at(-1);
      expect(call.headers.Authorization).to.equal('Bearer global');
      const body = JSON.parse(call.body);
      expect(body.response_format.type).to.equal('json_schema');
      const file = body.messages[1].content[1];
      expect(id === 'openai' ? file.file.file_data : file.document_url).to.equal('data:application/pdf;base64,' + pdf.toString('base64'));
      const url = '/hoa/' + c.hoa._id + '/aiprovider';
      const bodyKey = { key: 'secret-local' };
      expect((await api('PUT', url + '/' + id, { token: user.token, body: bodyKey })).status).not.to.equal(200);
      expect((await api('PUT', url + '/' + id, { token: admin.token, body: bodyKey })).status).to.equal(200);
      expect(JSON.stringify((await api('GET', url, { token: admin.token })).data)).not.to.include(bodyKey.key);
      expect((await invoices.read(condo, pdf)).source).to.equal('external');
      expect(mock.calls.at(-1).headers.Authorization).to.equal('Bearer secret-local');
      expect((await api('DELETE', url + '/' + id, { token: admin.token })).status).to.equal(200);
      delete fields.total;
      expect((await invoices.read(condo, pdf)).notice).to.equal('failed');
      await turn(id, false);
      expect(await invoices.getSettings(condo)).to.deep.equal({});
    } finally {
      mock.stop();
      await context.db.collection('quotas').deleteMany({ _id: / invoices( |$)/ });
    }
  });

  it('distinguishes social publications and other public data from the content of emails', async () => {
    const data = id => modules.find(m => m.id === id).data;
    for (const id of ['facebook', 'linkedin', 'instagram']) expect(data(id)).to.eql(['socialAccount', 'postText', 'photoUrl']);
    expect(data('listingexport')).to.eql(['listingData']);
    expect(data('openai')).to.include('aiInput');
    expect(data('brevo')).to.include('smsText');
    expect(data('smtp')).to.include('message');
  });

  it('keeps the external listing feed disabled by default and preserves fractional values', async () => {
    const { default: feed } = await import('../../modules/listingexport/index.js');
    expect(await find('listingexport')).to.include({ kind: 'listingfeed', active: false });
    const account = feed.localAccount('agency1');
    expect(account).not.to.eql(feed.localAccount('agency2'));
    const ad = feed.publish(account, { transaction: 'rent', key: 'ref', rent: 98575, title: 'A & B', text: 'Public',
      property: { city: 'Nice', postalCode: '06000', type: 'house', area: 85.5, rooms: 3, charges: 2500, fees: 0, payer: 0, furnished: false, included: true } });
    const xml = feed.exportFeed(account, [ad]);
    expect(xml).to.include('A &amp; B').and.include('<areaM2>85.5</areaM2>').and.include('<monthlyRentCents>98575</monthlyRentCents>');
    const parse = content => {
      expect(XMLValidator.validate(content)).to.equal(true);
      return new XMLParser({ parseTagValue: false }).parse(content).syncoopRentals.listing;
    };
    const listing = parse(xml);
    expect(listing.location.postalCode).to.equal('06000');
    expect(listing.price).to.include({ monthlyRentExcludingChargesCents: '96075', feesIncluded: 'true' });
    const example = parse(readFileSync(new URL('../../../docs/annonces-exemple.xml', import.meta.url), 'utf8'));
    expect(example.price).to.eql({
      currency: 'EUR', monthlyRentCents: '98575', monthlyRentExcludingChargesCents: '93075',
      chargesCents: '5500', feesCents: '29000', payer: '2', included: 'true', feesIncluded: 'true'
    });
    expect(Object.keys(example.price)).to.have.members(Object.keys(listing.price));
    expect(() => feed.exportFeed({ account: 'another' }, [ad])).to.throw();
  });

  it('formats a French monthly rental in Kyero XML v3', async () => {
    const { default: kyero } = await import('../../modules/listingexport/kyero.js');
    const credentials = { account: 'ag1' };
    const ad = kyero.publish(credentials, { transaction: 'rent', key: 'id1', rent: 98500, text: 'Maison & jardin',
      property: { photo: 'https://example.org/view.jpg', province: 'Bas-Rhin', city: 'Strasbourg', area: 85, type: 'house' } });
    const output = kyero.exportFeed(credentials, [ad]);
    expect(output).to.include('<feed_version>3</feed_version>').and.include('<price_freq>month</price_freq>')
      .and.include('<price>985</price>').and.include('<country>France</country>').and.include('Maison &amp; jardin')
      .and.include('<image id="1">');
    expect(() => kyero.exportFeed({ account: 'another' }, [ad])).to.throw();
    ad.item.price_freq = 'sale';
    expect(() => kyero.exportFeed(credentials, [ad])).to.throw();
    expect(() => kyero.publish(credentials, { transaction: 'sale', rent: 98500 })).to.throw();
  });

  it('publishes and withdraws a stable listing through the optional HTTPS gateway', async () => {
    const { listingGateway } = await import('../../modules/listingexport/listingjson.js');
    for (const name of ['listingjson', 'kyero', 'greenacres']) expect(await find(name)).to.equal(undefined);
    const calls = [];
    const gateway = listingGateway(async (url, options) => {
      calls.push({ url, ...options });
      return { status: options.method === 'DELETE' ? 404 : 204 };
    });
    const credentials = { url: 'https://feed.example.org/api/', key: 'private' };
    const payload = { transaction: 'rent', key: '123', title: 'Studio', rent: 89000, text: 'À louer' };
    await gateway.check(credentials);
    await gateway.publish(credentials, payload);
    await gateway.withdraw(credentials, payload);
    expect(calls.map(c => c.method)).to.eql(['GET', 'PUT', 'DELETE']);
    expect(calls[1].url).to.equal('https://feed.example.org/api/listings/123');
    expect(calls[2].url).to.equal(calls[1].url);
    expect(JSON.parse(calls[1].body)).to.eql(payload);
    expect(calls[1].headers.Authorization).to.equal('Bearer private');
    expect((await gateway.check({ ...credentials, url: 'http://example.org' }).catch(e => e)).code).to.equal('mail_provider');
    expect(calls.length).to.equal(3);
    for (const id of ['leboncoin', 'seloger', 'ubiflow']) expect(await find(id)).to.equal(undefined);
  });

  it('Should have a valid description of every module, in its own folder', () => {
    const folders = readdirSync(path.resolve(import.meta.dirname, '../../modules'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name);
    expect(modules.filter((module) => !module.private).map(({ id }) => id).sort()).to.deep.equal(folders.sort());
    const module = modules.find(({ id }) => id === 'ar24');
    for (const [values, key] of [[{ id: 'A b' }, 'id'], [{ kind: 'other' }, 'kind'], [{ data: ['secret'] }, 'data'], [{ domains: [] }, 'domains'], [{ send: undefined }, 'send'], [{ fields: [] }, 'fields'], [{ settings: [{ key: 'A b' }] }, 'settings'], [{ isDefault: true }, 'isDefault'], [{ check: undefined }, 'check']]) {
      expect(() => checkModule({ ...module, ...values }), key).to.throw(key);
    }
  });

  it('Should only let an administrator see and change them', async () => {
    expect((await call('GET', '', undefined, user.token)).status).to.equal(401);
    expect((await call('PUT', '/ar24', { active: false }, user.token)).status).to.equal(401);
    expect(await find('ar24')).to.include({ active: true, allowed: true, account: true });
    expect((await turn('unknown', false)).status).to.equal(400);
    expect((await call('PUT', '/ar24', {})).status).to.equal(400);
    expect((await turn('smtp', false)).status).to.equal(400);
  });

  it('Should only follow the settings of the server when the website is not allowed to change them', async () => {
    await turn('mollie', true);
    expect(await find('mollie')).to.include({ active: true, state: 'on', configurable: true });
    config.modules.web = false;
    try {
      expect(await find('mollie')).to.include({ active: false, allowed: false, state: 'forbidden', configurable: false });
      expectCode(await turn('mollie', true), 'module_forbidden');
      expectCode(await configure('mollie', { charges: true }), 'module_forbidden');
    } finally {
      config.modules.web = true;
    }
    await context.db.collection('modules').deleteMany({});
    expect(await find('mollie')).to.include({ active: false, allowed: true, state: 'off' });
    config.chargePayments = true;
    try {
      expect(await find('mollie')).to.include({ active: true });
    } finally {
      config.chargePayments = false;
    }
  });

  it('Should tell everybody who can receive which data, and nothing else', async () => {
    const { data } = await api('GET', '/modules/public');
    expect(data.find(({ id }) => id === 'ar24')).to.deep.equal({ id: 'ar24', kind: 'letters', name: 'AR24', website: 'https://www.ar24.fr', data: ['identity', 'email', 'letter'], account: true });
    expect(data.map(({ id }) => id)).to.include('registersearch').and.not.include('mollie').and.not.include('servicepublic');
    await turn('ar24', false);
    expect((await api('GET', '/modules/public')).data.map(({ id }) => id)).to.not.include('ar24');
  });

  it('Should stop what is new with a module which is off, and still give the account to follow the rest', async () => {
    const url = '/hoa/' + c.hoa._id + '/mail';
    const { token } = admin;
    const providers = useProviders(() => ({ body: { data: [] } }));
    try {
      expect((await api('PUT', url + '/mysendingbox', { token, body: { key: 'test_1' } })).status).to.equal(200);
      expect((await api('GET', url, { token })).data.map(({ provider }) => provider)).to.deep.equal(['ar24', 'mysendingbox', 'maileva']);
      await turn('mysendingbox', false);
      await turn('maileva', false);
      const { data } = await api('GET', url, { token });
      expect(data.map(({ provider, off, connected }) => [provider, !!off, !!connected])).to.deep.equal([['ar24', false, false], ['mysendingbox', true, true]]);
      expectCode(await api('PUT', url + '/mysendingbox', { token, body: { key: 'test_2' } }), 'module_off');
      const { default: container } = await import('../../container.js');
      const mail = container.get('mail');
      const condo = await container.get('condominium').getById(c.condo._id);
      expect((await mail.getChannels(condo)).map(({ channel }) => channel)).to.not.include('mysendingbox');
      expect(await mail.getCredentials(condo, 'mysendingbox')).to.include({ key: 'test_1' });
      await turn('mysendingbox', true);
      expect((await mail.getChannels(condo)).map(({ channel }) => channel)).to.include('mysendingbox');
      expect((await api('DELETE', url + '/mysendingbox', { token })).status).to.equal(200);
    } finally {
      providers.stop();
    }
  });

  it('Should turn on the payment by card from the website', async () => {
    const online = async () => (await api('GET', c.base + '/payments/options', { token: admin.token })).data.online;
    expect(await online()).to.equal(false);
    await turn('stripe', true);
    expect(await online()).to.equal(true);
    // Only for the plan of the operator
    expect((await configure('stripe', { charges: false })).status).to.equal(200);
    expect(await online()).to.equal(false);
  });

  it('Should configure a module, with a proof of who it is, and never show its secrets', async () => {
    expectCode(await turn('testreader', true), 'module_settings');
    const values = { url: 'https://reader.test/read', token: 'secret-token', limit: 5, total: 10, plan: false };
    expect((await call('PUT', '/testreader/settings', { proof: { password: 'long-secret-1' }, values }, user.token)).status).to.equal(401);
    expectCode(await configure('testreader', values, {}), 'twofactor_code');
    expectCode(await configure('testreader', values, { password: 'wrong-password' }), 'twofactor_code');
    for (const wrong of [{ url: 'file:///etc/passwd' }, { url: undefined }, { token: undefined }, { token: { $ne: 1 } }, { limit: -1 }, { limit: 'many' }]) {
      expectCode(await configure('testreader', { ...values, ...wrong }), 'module_field');
    }
    const refused = await configure('testreader', { ...values, token: 'wrong' });
    expectCode(refused, 'module_refused');
    expect(refused.data.details.reason).to.contain('unknown token');
    expect(await context.db.collection('modules').findOne({ _id: 'testreader' })).to.equal(null);

    const { status, data } = await configure('testreader', values);
    expect(status).to.equal(200);
    expect(JSON.stringify(data)).to.not.contain('secret-token');
    expect(JSON.stringify(await context.db.collection('modules').findOne({ _id: 'testreader' }))).to.not.contain('secret-token').and.not.contain('reader.test');
    const { settings, ...module } = await find('testreader');
    expect(module).to.include({ private: true, saved: true, active: false, state: 'off' });
    expect(settings.find(({ key }) => key === 'token')).to.include({ filled: true, secret: true }).and.not.have.property('value');
    expect(settings.find(({ key }) => key === 'limit').value).to.equal(5);

    // The secret stays the same, but it is never sent to another address
    expectCode(await configure('testreader', { ...values, token: '', url: 'https://evil.test/' }), 'module_secret');
    expect((await configure('testreader', { ...values, token: '', limit: 6 })).status).to.equal(200);
    await turn('testreader', true);
    const providers = useProviders(() => ({ body: { supplier: 'ACME', number: 'F1', total: 12 } }));
    try {
      const { default: container } = await import('../../container.js');
      const { createInvoicePDF } = await import('../invoicefile.js');
      const condo = await container.get('condominium').getById(c.condo._id);
      const result = await container.get('invoice').read(condo, createInvoicePDF({ lines: ['Facture F1'] }));
      expect(result).to.deep.include({ source: 'external' });
      expect(result.fields).to.include({ supplier: 'ACME', total: 12 });
      expect(providers.calls[0].url).to.equal('https://reader.test/read');
      expect(providers.calls[0].headers.Authorization).to.equal('secret-token');
      expect((await container.get('invoice').getSettings(condo)).external).to.include({ name: 'Test reader', left: 5 });
    } finally {
      providers.stop();
    }
    expect((await api('GET', '/modules/public')).data.map(({ id }) => id)).to.include('testreader');
    expectCode(await call('POST', '/testreader/settings/reset', { proof: {} }), 'twofactor_code');
    expect((await call('POST', '/testreader/settings/reset', { proof: { password: 'long-secret-1' } })).status).to.equal(200);
    expect(await find('testreader')).to.include({ active: false, state: 'incomplete', saved: false });
  });

  it('Should use the server of the emails given on the website, without a restart', async () => {
    const { default: Service } = await import('../../services/EmailExternalContactService.js');
    const { default: container } = await import('../../container.js');
    const { createServer } = await import('node:net');
    const server = createServer((socket) => {
      socket.on('error', () => {});
      socket.write('220 test\r\n');
      socket.on('data', (data) => socket.write(/^QUIT/i.test(data) ? '221 bye\r\n' : '250 ok\r\n'));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const contact = new Service(container);
    try {
      expect(contact.smtp).to.equal(undefined);
      expect(await find('smtp')).to.include({ active: false, state: 'incomplete', fixed: true });
      expectCode(await configure('smtp', { host: '127.0.0.1', port: 1, from: 'me@test.com' }), 'module_refused');
      expectCode(await configure('smtp', { host: '127.0.0.1', port, from: 'nobody' }), 'module_field');
      expect((await configure('smtp', { host: '127.0.0.1', port, from: 'me@test.com' })).status).to.equal(200);
      expect(await find('smtp')).to.include({ active: true });
      expect(contact.canSend()).to.equal(true);
      expect(contact.smtp.options).to.include({ host: '127.0.0.1', port });
      // Without a user, the password which was saved is removed with it. A password needs an encrypted connection: it is not tried here
      const { default: smtp } = await import('../../modules/smtp/index.js');
      const { checkSettings } = smtp;
      smtp.checkSettings = undefined;
      const { getSettings } = await import('../../modules/settings.js');
      expect((await configure('smtp', { host: '127.0.0.1', port, from: 'me@test.com', user: 'me', pass: 'secret' })).status).to.equal(200);
      expect(getSettings('smtp').pass).to.equal('secret');
      smtp.checkSettings = checkSettings;
      expect((await configure('smtp', { host: '127.0.0.1', port, from: 'me@test.com', user: '' })).status).to.equal(200);
      expect(getSettings('smtp').pass).to.equal(undefined);
      expect(container.get('user').canEmailCodes()).to.equal(true);
    } finally {
      await call('POST', '/smtp/settings/reset', { proof: { password: 'long-secret-1' } });
      await contact.close();
      server.close();
    }
    expect(container.get('user').canEmailCodes()).to.equal(false);
  });

  it('Should tell which private module is not valid', async () => {
    const { loadPrivate } = await import('../../modules/private.js');
    const folder = mkdtempSync(path.join(tmpdir(), 'syncoop-modules-'));
    const add = (name, text) => {
      mkdirSync(path.join(folder, name));
      writeFileSync(path.join(folder, name, 'index.mjs'), text);
    };
    const fails = async (text) => expect((await loadPrivate(folder).catch((error) => error)).message).to.contain(text);
    try {
      expect(await loadPrivate(undefined)).to.eql([]);
      expect(await loadPrivate(folder)).to.eql([]);
      add('good', "export default () => ({ id: 'good' });");
      expect(await loadPrivate(folder)).to.eql([{ id: 'good', private: true }]);
      add('other', "export default { id: 'good' };");
      await fails('`other`');
    } finally {
      rmSync(folder, { recursive: true });
    }
    expect((await loadPrivate(path.join(folder, 'missing')).catch((error) => error)).message).to.contain('MODULES_PATH');
  });

  it('Should turn off the search in the register', async () => {
    const search = () => api('GET', c.base + '/register/search?number=AA1234567', { token: admin.token });
    await turn('registersearch', false);
    expect((await api('GET', c.base + '/register', { token: admin.token })).data.search).to.equal(false);
    expectCode(await search(), 'register_search');
    expect(await service.getFirst('registersearch')).to.equal(undefined);
  });

  it('Should only call its own addresses, and tell the administrators when a service does not answer', async () => {
    const { request } = createHttp({ id: 'ar24', domains: ['ar24.fr'] });
    let answer = { status: 503 };
    const providers = useProviders(() => {
      if (!answer) {
        throw new Error('No network');
      }
      return answer;
    });
    const getProblem = async () => (await find('ar24')).problem?.code;
    try {
      for (const url of ['https://ar24.fr.evil.com/', 'http://ar24.fr/', 'https://evil.com/?ar24.fr']) {
        expect((await request(url).catch((error) => error)).code).to.equal('mail_provider');
      }
      expect(providers.calls).to.have.length(0);
      await request('https://api.ar24.fr/');
      expect(await getProblem()).to.equal('http_503');
      // A refusal is about the account of the customer, not about the service
      answer = { status: 401 };
      await request('https://api.ar24.fr/');
      expect(await getProblem()).to.equal(undefined);
      answer = undefined;
      expect((await request('https://api.ar24.fr/').catch((error) => error)).code).to.equal('mail_unreachable');
      expect(await getProblem()).to.equal('unreachable');
      answer = { body: { text: 'x'.repeat(5000) } };
      const large = await request('https://api.ar24.fr/', { max: 1000 });
      expect((await large.text().catch((error) => error)).code).to.equal('mail_provider');
    } finally {
      providers.stop();
    }
  });
});
