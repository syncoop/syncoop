import { createHash, randomBytes } from 'node:crypto';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect } from 'chai';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser, localDay } from '../helpers.js';
import { createSCI, YEAR } from '../sci.js';
import { context } from '../setup.js';

const ROOT = 'http://localhost:8080';
const RESOURCE = ROOT + '/mcp';
const REDIRECT = 'https://assistant.example/callback';

describe('Assistants', () => {
  let c;
  let owner;
  let app;
  let oauth;

  const post = async (path, body, headers = {}) => {
    const response = await fetch(context.baseUrl + path, { method: 'POST', body: new URLSearchParams(body), headers });
    return { status: response.status, data: await response.json().catch(() => undefined), headers: response.headers };
  };
  const register = async (redirects = [REDIRECT], name = 'Assistant') => (await api('POST', '/oauth/register', { body: { client_name: name, redirect_uris: redirects, token_endpoint_auth_method: 'none' } }));
  const verifier = randomBytes(32).toString('base64url');
  const getRequest = (values = {}) => ({
    client_id: app, redirect_uri: REDIRECT, response_type: 'code', state: 'xyz', scope: 'read', resource: RESOURCE, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', ...values
  });
  const answer = (user, values = {}, request = {}) => api('POST', '/oauth/answer', { token: user.token, body: { request: getRequest(request), accepted: true, scopes: [], ...values } });
  const getCode = async (...args) => new URL((await answer(...args)).data.location).searchParams.get('code');
  const exchange = (code, values = {}) => post('/oauth/token', { grant_type: 'authorization_code', code, client_id: app, redirect_uri: REDIRECT, code_verifier: verifier, resource: RESOURCE, ...values });
  const refresh = (token, values = {}) => post('/oauth/token', { grant_type: 'refresh_token', refresh_token: token, client_id: app, ...values });
  const connect = async (user, scopes = []) => (await exchange(await getCode(user, { scopes }))).data;
  /** With the official client, as an assistant does. */
  const open = async (token) => {
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(context.baseUrl + '/mcp'), { requestInit: { headers: { Authorization: 'Bearer ' + token } } }));
    const call = async (name, args = {}) => {
      const { isError, content: [{ text }] } = await client.callTool({ name, arguments: args });
      return isError ? { error: text } : JSON.parse(text);
    };
    return { client, call };
  };
  const list = (token, headers = {}) => fetch(context.baseUrl + '/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token && { Authorization: 'Bearer ' + token }), ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
  });

  before(async () => {
    const { default: container } = await import('../../container.js');
    oauth = container.get('oauth');
    c = await createCondominium(new Date(Date.now() - 30 * 86400000));
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    ({ data: { client_id: app } } = await register());
  });

  it('Should describe how to connect', async () => {
    const refused = await list();
    expect(refused.status).to.equal(401);
    const challenge = refused.headers.get('www-authenticate');
    expect(challenge).to.include('resource_metadata="' + ROOT + '/.well-known/oauth-protected-resource/mcp"').and.to.include('scope="read"');
    const { data: resource } = await api('GET', '/.well-known/oauth-protected-resource/mcp');
    expect(resource).to.deep.include({ resource: RESOURCE, scopes_supported: ['read'] });
    expect(resource.authorization_servers.map((url) => url.replace(/\/$/, ''))).to.deep.equal([ROOT]);
    const { data: server } = await api('GET', '/.well-known/oauth-authorization-server');
    expect(server).to.deep.include({ issuer: ROOT, code_challenge_methods_supported: ['S256'], client_id_metadata_document_supported: true });
  });

  it('Should only accept safe redirections', async () => {
    for (const url of ['http://assistant.example/callback', 'javascript:alert(1)', 'https://a.example/#x', 'https://user@a.example/', 'cursor://a/b', 5]) {
      const { status, data } = await register([url]);
      expect([status, data.error], String(url)).to.deep.equal([400, 'invalid_redirect_uri']);
    }
    const { data: local } = await register(['http://127.0.0.1:3000/callback'], '');
    expect(local.client_name).to.equal('127.0.0.1');
    // The port of an application on the computer is not known before
    const ask = (values) => api('POST', '/oauth/request', { token: owner.token, body: { request: getRequest(values) } });
    expect((await ask({ client_id: local.client_id, redirect_uri: 'http://127.0.0.1:41234/callback' })).data).to.deep.include({ local: true, redirect: '127.0.0.1:41234' });
    expectCode(await ask({ client_id: local.client_id, redirect_uri: 'http://127.0.0.1:41234/other' }), 'oauth_redirect');
    expectCode(await ask({ redirect_uri: REDIRECT + '2' }), 'oauth_redirect');
    expectCode(await ask({ client_id: 'unknown' }), 'oauth_client');
    expectCode(await ask({ client_id: { $ne: null } }), 'oauth_client');
    expect((await ask()).data).to.deep.equal({ name: 'Assistant', redirect: 'assistant.example', local: false, scopes: ['read'] });
    for (const [values, error] of [[{ code_challenge_method: 'plain' }, 'invalid_request'], [{ code_challenge: '' }, 'invalid_request'], [{ response_type: 'token' }, 'unsupported_response_type'], [{ resource: 'https://other.example/mcp' }, 'invalid_target']]) {
      const url = new URL((await ask(values)).data.location);
      expect([url.origin + url.pathname, url.searchParams.get('error'), url.searchParams.get('state'), url.searchParams.get('iss')]).to.deep.equal([REDIRECT, error, 'xyz', ROOT]);
    }
    expect((await api('POST', '/oauth/answer', { body: { request: getRequest(), accepted: true } })).status).to.equal(401);
  });

  it('Should read the description of an application from its address', async () => {
    const { isMetadataUrl, isPublicAddress, fetchClient, readClient } = await import('../../services/oauth/metadata.js');
    for (const url of ['http://a.example/x', 'https://a.example/', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://a.example:8443/x', 'https://u:p@a.example/x', 'https://a.example/x#y', 'https://a.example/b/../x']) {
      expect(isMetadataUrl(url), url).to.equal(false);
    }
    for (const address of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.1.1', '0.0.0.0', '::1', '::ffff:10.0.0.1', 'fd00::1', 'fe80::1', '64:ff9b::a00:1', '2002:a00:1::', 'x']) {
      expect(isPublicAddress(address), address).to.equal(false);
    }
    expect(['93.184.215.14', '2606:4700::1111'].map(isPublicAddress)).to.deep.equal([true, true]);
    // A name can give an address of this network
    expect(await fetchClient('https://localhost/client.json')).to.equal(undefined);
    const url = 'https://assistant.example/client.json';
    const { fetchClient: kept } = oauth;
    let calls = 0;
    oauth.fetchClient = async (value) => { calls++; return readClient(value, { client_name: 'By\u202e address', redirect_uris: [REDIRECT] }); };
    try {
      const { data } = await api('POST', '/oauth/request', { token: owner.token, body: { request: getRequest({ client_id: url }) } });
      expect(data).to.include({ name: 'By  address', host: 'assistant.example' });
      const { status } = await exchange(await getCode(owner, {}, { client_id: url }), { client_id: url });
      expect([status, calls]).to.deep.equal([200, 1]);
    } finally {
      oauth.fetchClient = kept;
    }
  });

  it('Should give tokens for one use only', async () => {
    const refused = new URL((await answer(owner, { accepted: false })).data.location);
    expect([refused.searchParams.get('error'), refused.searchParams.get('code')]).to.deep.equal(['access_denied', null]);
    for (const values of [{ code_verifier: randomBytes(32).toString('base64url') }, { client_id: 'other' }, { redirect_uri: 'https://other.example/' }, { code_verifier: '' }]) {
      expect((await exchange(await getCode(owner), values)).data.error).to.equal('invalid_grant');
    }
    const code = await getCode(owner);
    const first = await exchange(code);
    expect([first.status, first.headers.get('cache-control'), first.data.scope]).to.deep.equal([200, 'no-store', 'read']);
    expect((await list(first.data.access_token)).status).to.equal(200);
    expect((await exchange(code)).data.error).to.equal('invalid_grant');
    expect((await list(first.data.access_token)).status).to.equal(401);

    const second = await connect(owner);
    const third = (await refresh(second.refresh_token)).data;
    expect((await list(third.access_token)).status).to.equal(200);
    // Somebody else has it
    expect((await refresh(second.refresh_token)).data.error).to.equal('invalid_grant');
    expect((await refresh(third.refresh_token)).data.error).to.equal('invalid_grant');
    expect((await list(third.access_token)).status).to.equal(401);
    expect((await post('/oauth/token', { grant_type: 'password' })).data.error).to.equal('unsupported_grant_type');
    expect(JSON.stringify(await context.db.collection('oauthtokens').find().toArray())).to.not.include(third.access_token);
  });

  it('Should keep the tokens of the website and of the assistants apart', async () => {
    const { access_token: token } = await connect(owner);
    expect((await api('GET', '/user/profile', { token })).status).to.equal(401);
    expect((await list(owner.token)).status).to.equal(401);
    expect((await list(token, { Origin: 'https://evil.example' })).status).to.equal(403);
    expect((await list(token, { Origin: ROOT })).status).to.equal(200);
  });

  it('Should answer with the rights of the user, without the contact details', async () => {
    const manager = await open((await connect(c.admin)).access_token);
    const { tools } = await manager.client.listTools();
    expect(tools.filter(({ annotations }) => !annotations.readOnlyHint).map(({ name }) => name)).to.deep.equal(['create_task', 'complete_task', 'create_expense', 'create_operation']);
    expect(await manager.call('list_entities')).to.deep.equal([{ _id: c.condo._id, name: 'My condominium', type: 'condominium', organisation: 'My HOA' }]);
    expect(await manager.call('agency_summary')).to.eql([]);
    await api('POST', '/hoa/' + c.hoa._id + '/properties', { token: c.admin.token, body: { name: 'My HOA', profile: 'professional', siren: '732829320' } });
    expect(await manager.call('agency_summary')).to.eql([{ _id: c.hoa._id, organisation: 'My HOA', activities: ['syndic'], properties: 0, tasks: 0, listings: 0, mandates: [] }]);
    const entity = c.condo._id;
    const books = getBooks(c);
    await books.write('450-1', '701', 30);
    const estates = await manager.call('list_estates', { entity });
    expect(estates.items[0]).to.include({ num: 1, owner: 'John Doe', due: 30 });
    expect((await manager.call('list_entries', { entity, account: '450' })).items[0].lines).to.deep.include({ account: '450-1', debit: 30 });
    expect((await manager.call('list_entries', { entity, to: '2000-01-01' })).total).to.equal(0);
    expect((await manager.call('get_accounts', { entity })).accounts.find(({ code }) => code === '701').current).to.equal(30);
    await api('POST', c.base + '/meeting/assembly', { token: c.admin.token, body: { label: 'AG', type: 'ordinary', date: new Date(Date.now() + 40 * 86400000).toISOString() } });
    const answers = {};
    for (const name of ['get_entity', 'get_statements', 'list_expenses', 'get_budgets', 'list_assemblies', 'list_documents', 'get_bank']) {
      answers[name] = await manager.call(name, { entity });
      expect(answers[name].error, name).to.equal(undefined);
    }
    expect(answers.get_entity.rights).to.include('write');
    expect(answers.list_assemblies.items[0]).to.include({ label: 'AG', participants: 1 });
    const text = JSON.stringify([estates, answers]);
    expect(text).to.not.include(owner.email);
    expect(text).to.not.match(/"(email|iban|phone|mobile|votes|password)"/);

    // Every tool which reads answers, whatever the entity
    for (const { name } of tools.filter(({ name }) => ['list_late_payments', 'list_interventions', 'get_suppliers', 'get_maintenance_log', 'get_works_plan', 'get_consumption', 'get_calendar'].includes(name))) {
      const answer = await manager.call(name, { entity, ...(name === 'get_consumption' && { type: 'gas', from: '2026-01-01', to: '2026-02-01' }) });
      expect(answer.error, name).to.equal(undefined);
    }

    // The co-owner sees less, and somebody else nothing
    const coowner = await open((await connect(owner)).access_token);
    expect((await coowner.call('list_entities')).map(({ _id }) => _id)).to.deep.equal([entity]);
    expect((await coowner.call('get_bank', { entity })).error).to.equal('The user is not allowed to do this.');
    const stranger = await open((await connect(await createUser())).access_token);
    expect(await stranger.call('list_entities')).to.deep.equal([]);
    for (const { name, inputSchema } of tools.filter(({ annotations }) => annotations.readOnlyHint)) {
      if (inputSchema.properties?.entity) {
        expect((await stranger.call(name, { entity })).error, name).to.be.a('string');
      }
    }
    expect((await stranger.call('list_estates', { entity: '../../user' })).error).to.include('entity');
  });

  it('imports agency contacts through MCP without returning contact details', async () => {
    const c = await createSCI();
    const organisation = c.hoa._id;
    const { call, client } = await open((await connect(c.admin, ['write'])).access_token);
    const data = { condo: c.condo._id, label: 'Client', email: 'agency@example.org' };
    const args = { organisation, actions: [{ kind: 'contact', data }] };
    expect((await client.listTools()).tools.map(t => t.name)).not.to.include('agency_import');
    await api('POST', '/hoa/' + organisation + '/properties', { token: c.admin.token, body: { name: 'Agency', profile: 'professional', siren: '732829320' } });
    const listed = (await client.listTools()).tools;
    expect(listed.map(t => t.name)).to.include('agency_import');
    expect(listed.find(t => t.name === 'agency_issue_fee').annotations).to.include({ readOnlyHint: false, destructiveHint: true, openWorldHint: true });
    const rental = { organisation, name: 'Landlord', regime: 'bic', fromdate: YEAR + '-01-01' };
    expect((await call('create_rental_entity', rental)).error).to.be.a('string');
    await api('POST', '/hoa/' + organisation + '/office/agency', { token: c.admin.token,
      body: [{ kind: 'settings', data: { brand: 'Agency', activities: ['management', 'letting'] } }] });
    expect(await call('agency_routines', { organisation, enabled: ['renewals'] })).to.eql({ enabled: ['renewals'] });
    const visits = { duration: 45, leadHours: 2, phone: true };
    expect(await call('agency_visit_settings', { organisation, visits })).to.eql({ visits });
    expect(await call('agency_visit_settings', { organisation })).to.eql({ visits });
    expect(await call('agency_routines', { organisation })).to.eql({ enabled: ['renewals'] });
    expect((await call('create_rental_entity', rental))._id).to.match(/^[a-f0-9]{24}$/);
    expect(await call('agency_import', args)).to.eql({ count: 1 });
    const contacts = await call('agency_records', { organisation, kind: 'contact' });
    expect(contacts.items[0]).to.include({ label: 'Client', entity: data.condo });
    expect(JSON.stringify(contacts)).not.to.include(data.email);
    const directory = await call('agency_directory', { organisation, kind: 'entities' });
    const entity = data.condo;
    expect(directory.items.map(r => r._id)).to.include(entity);
    const property = await call('create_rental_record', { entity, record: { kind: 'property', label: 'Flat B', type: 'dwelling' } });
    const ad = { condo: entity, label: 'Rental', rent: 55000, property: property._id };
    const act = (kind, data) => call('agency_import', { organisation, actions: [{ kind, data }] });
    expect(await act('listing', ad)).to.eql({ count: 1 });
    const listing = async () => (await call('agency_records', { organisation, kind: 'listing' })).items[0];
    const key = (await listing())._id;
    expect(await act('openSlot', { listing: key, person: c.admin._id, date: '2099-01-03', time: '11:00' })).to.eql({ count: 1 });
    expect((await listing()).bookingUrl).to.match(/visit\/[a-f0-9]{48}$/);
    expect(await act('revokeSlots', { listing: key })).to.eql({ count: 1 });
    expect((await listing()).bookingUrl).to.equal(undefined);
    const record = { kind: 'lease', property: property._id, type: 'empty', startdate: YEAR + '-01-01', rent: 500, charges: 40, deposit: 500,
      tenants: [{ firstname: 'Jean', lastname: 'Test' }] };
    const lease = await call('create_rental_record', { entity, record });
    expect(lease._id).to.match(/^[a-f0-9]{24}$/);
    const mandate = { condo: entity, contact: contacts.items[0]._id, property: property._id, label: 'M01',
      date: record.startdate, end: YEAR + '-12-31', basisPoints: 700 };
    expect(await call('agency_import', { organisation, actions: [{ kind: 'mandate', data: mandate }] })).to.eql({ count: 1 });
    const [contract] = (await call('agency_records', { organisation, kind: 'mandate' })).items;
    const receipt = { mandate: contract._id, lease: lease._id, date: record.startdate, amount: 54000, charges: 4000, label: 'PRIVATE-BANK-1' };
    expect(await call('agency_import', { organisation, actions: [{ kind: 'receipt', data: receipt }] })).to.eql({ count: 1 });
    expect(JSON.stringify(await call('agency_records', { organisation, kind: 'movement' }))).not.to.include(receipt.label);
    const csv = 'Date;Libelle;Montant\n' + record.startdate + ';PRIVATE-BANK-1;540.00';
    const preview = await call('agency_bank_import', { organisation, csv });
    expect(preview.count, JSON.stringify(preview)).to.equal(1);
    expect((await call('agency_bank_import', { organisation, csv, confirm: preview.digest })).inserted).to.equal(1);
    const review = await call('agency_bank_review', { organisation, until: record.startdate });
    expect(review.rows, JSON.stringify(review)).to.have.length(1);
    expect(JSON.stringify(review)).not.to.include(receipt.label);
    expect(review.rows[0].suggestion).to.equal(review.movements[0].id);
    expect(await call('agency_bank_match', { organisation, action: 'link', line: review.rows[0].id, entry: review.movements[0].id })).to.eql({ saved: true });
    const month = await call('agency_month', { organisation, entity, month: YEAR + '-01' });
    expect(month.items[0]).to.include({ ready: true, remaining: 0 });
    expect((await call('agency_import', { organisation, actions: [{ kind: 'settings', data: {} }] })).error).to.be.a('string');
  });

  it('Should only write when the user allowed it', async () => {
    const entity = c.condo._id;
    const reader = await connect(c.admin);
    const response = await fetch(context.baseUrl + '/mcp', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + reader.access_token },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'create_task', arguments: { entity, label: 'No' } } })
    });
    expect(response.status).to.equal(403);
    expect(response.headers.get('www-authenticate')).to.include('insufficient_scope').and.to.include('read write');
    const { default: container } = await import('../../container.js');
    const user = await context.db.collection('users').findOne({ username: c.admin.username });
    const { accessToken } = container.get('authentication').createAssistantSession(user, false);
    expect((await api('GET', c.base + '/tasks', { token: accessToken })).status).to.equal(200);
    expect((await api('POST', c.base + '/task', { token: accessToken, body: { label: 'No' } })).status).to.equal(403);

    const tokens = await connect(c.admin, ['write', 'admin']);
    expect(tokens.scope).to.equal('read write');
    const { call } = await open(tokens.access_token);
    const task = await call('create_task', { entity, label: 'Call the plumber', duedate: localDay(3) });
    expect(await call('complete_task', { entity, task: task._id })).to.include({ done: true });
    expect((await api('GET', c.base + '/tasks', { token: c.admin.token })).data.tasks).to.have.lengthOf(1).and.to.satisfy(([item]) => item.done && item.label === 'Call the plumber' && item.duedate.startsWith(localDay(3)));
    const category = await getBooks(c).getCategory();
    expect(await call('create_expense', { entity, category, label: 'Water', amount: 100, date: localDay() })).to.include({ label: 'Water', amount: 100 });
    expect((await call('list_expenses', { entity, search: 'wat' })).items[0]).to.include({ amount: 100, division: 'fraction' });
    // A co-owner cannot write, whatever they allowed
    const coowner = await open((await connect(owner, ['write'])).access_token);
    expect((await coowner.call('create_task', { entity, label: 'No' })).error).to.equal('The user is not allowed to do this.');

    const sci = await createSCI();
    const company = await open((await connect(sci.admin, ['write'])).access_token);
    const { categories } = await company.call('list_operations', { entity: sci.condo._id });
    const { key } = categories.find(({ sign, needs }) => sign === -1 && !needs);
    expect(await company.call('create_operation', { entity: sci.condo._id, category: key, label: 'Works', amount: 50, date: YEAR + '-06-15' })).to.include({ state: 'draft', amount: 50 });
    for (const name of ['get_entity', 'get_company', 'get_statements', 'get_accounts']) {
      const result = await company.call(name, { entity: sci.condo._id });
      expect(result.error, name).to.equal(undefined);
      expect(JSON.stringify(result)).to.not.include(sci.associate.email);
    }
  });

  it('Should also answer the previous version of the protocol', async () => {
    const { access_token: token } = await connect(owner);
    const response = await fetch(context.baseUrl + '/mcp', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'old', version: '1' } } })
    });
    expect(response.status).to.equal(200);
    expect(await response.text()).to.include('"protocolVersion":"2025-06-18"');
  });

  it('Should stop when the user wants, or changes their password', async () => {
    const user = await createUser();
    const [first, second] = [await connect(user), await connect(user)];
    const { data } = await api('GET', '/user/applications', { token: user.token });
    expect(data).to.include({ enabled: true, address: RESOURCE });
    expect(data.applications.map(({ name, scopes }) => [name, scopes.join()])).to.deep.equal([['Assistant', 'read'], ['Assistant', 'read']]);
    expect((await api('DELETE', '/user/application/' + data.applications[0]._id, { token: owner.token })).status).to.equal(404);
    expect((await api('DELETE', '/user/application/' + data.applications[0]._id, { token: user.token })).status).to.equal(200);
    expect([(await list(first.access_token)).status, (await list(second.access_token)).status]).to.deep.equal([200, 401]);
    expect((await api('GET', '/user/export', { token: user.token })).data.applications).to.have.lengthOf(1);
    expect((await post('/oauth/revoke', { token: first.refresh_token })).status).to.equal(200);
    expect((await list(first.access_token)).status).to.equal(401);

    const third = await connect(user);
    await context.db.collection('users').updateOne({ username: user.username }, { $inc: { sessionversion: 1 } });
    expect((await list(third.access_token)).status).to.equal(401);
    expect((await refresh(third.refresh_token)).data.error).to.equal('invalid_grant');
    expect(await context.db.collection('oauthgrants').countDocuments({ name: 'Assistant', version: 0, client: app, user: (await context.db.collection('users').findOne({ username: user.username }))._id })).to.equal(0);
  });

  it('Should forget the applications which are not used', async () => {
    const { refresh_token: token } = await connect(owner);
    await register(['https://unused.example/']);
    await oauth.applyRetention();
    expect(await context.db.collection('oauthclients').countDocuments({ name: 'Assistant' })).to.be.greaterThan(1);
    await oauth.applyRetention(new Date(Date.now() + 2 * 86400000));
    expect((await refresh(token)).status).to.equal(200);
    expect(await context.db.collection('oauthclients').countDocuments({ redirects: 'https://unused.example/' })).to.equal(0);
    await oauth.applyRetention(new Date(Date.now() + 200 * 86400000));
    expect(await context.db.collection('oauthgrants').countDocuments()).to.equal(0);
  });

  it('Should need HTTPS', async () => {
    const { getMcp } = await import('../../config.js');
    expect(getMcp({}, 'http://a.example')).to.equal(undefined);
    expect(getMcp({}, 'https://a.example').enabled).to.equal(false);
    expect(() => getMcp({ MCP: 'true' }, 'http://a.example')).to.throw('HTTPS');
    expect(getMcp({ MCP: 'true', MCP_ORIGINS: 'https://b.example' }, 'https://a.example')).to.deep.equal({ enabled: true, resource: 'https://a.example/mcp', origin: 'https://a.example', origins: 'https://b.example' });
  });

  it('Should be turned on and off by an administrator, without a restart', async () => {
    const { default: config } = await import('../../config.js');
    const admin = c.admin.token;
    const turn = (active) => api('PUT', '/modules/mcp', { token: admin, body: { active } });
    const save = (origins) => api('PUT', '/modules/mcp/settings', { token: admin, body: { proof: { password: 'long-secret-1' }, values: { origins } } });
    const { access_token: token } = await connect(owner);
    try {
      expect((await turn(false)).data.find(({ id }) => id === 'mcp')).to.include({ active: false, state: 'off' });
      expect((await list(token)).status).to.equal(404);
      expect((await fetch(context.baseUrl + '/MCP/', { method: 'POST' })).status).to.equal(404);
      expect((await register()).status).to.equal(404);
      expect((await api('GET', '/.well-known/oauth-authorization-server')).status).to.equal(404);
      // What is connected can still be seen and removed
      const { data } = await api('GET', '/user/applications', { token: owner.token });
      expect(data).to.include({ enabled: false }).and.not.have.any.keys('address');
      expect(data.applications).to.have.length(1);
      expect((await turn(true)).status).to.equal(200);
      expect((await list(token)).status).to.equal(200);

      expectCode(await save('https://b.example/path'), 'module_field');
      expect((await list(token, { Origin: 'https://b.example' })).status).to.equal(403);
      expect((await save('https://b.example, https://c.example')).status).to.equal(200);
      expect((await list(token, { Origin: 'https://b.example' })).status).to.equal(200);
      expect((await list(token, { Origin: 'https://d.example' })).status).to.equal(403);
    } finally {
      await context.db.collection('modules').deleteMany({});
    }
    // The address of the website does not allow it
    const { mcp } = config;
    config.mcp = undefined;
    try {
      expectCode(await turn(true), 'module_forbidden');
    } finally {
      config.mcp = mcp;
    }
  });

  it('Should show all the applications to an administrator only', async () => {
    const { access_token: token } = await connect(owner);
    expect((await api('GET', '/applications', { token: owner.token })).status).to.equal(401);
    const { data } = await api('GET', '/applications', { token: c.admin.token });
    const item = data.applications.find(({ user }) => user.email === owner.email);
    expect(item).to.deep.include({ name: 'Assistant', user: { name: 'John Doe', email: owner.email } });
    expect((await api('DELETE', '/application/' + item._id, { token: owner.token })).status).to.equal(401);
    // Nobody removes the one of another user
    expect((await api('DELETE', '/user/application/' + item._id, { token: c.admin.token })).status).to.equal(404);
    for (const { _id } of data.applications) {
      expect((await api('DELETE', '/application/' + _id, { token: c.admin.token })).status).to.equal(200);
    }
    expect((await list(token)).status).to.equal(401);
  });
});
