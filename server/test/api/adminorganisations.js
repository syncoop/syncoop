import { expect } from 'chai';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';

describe('Organisation directory', () => {
  it('limits support to a strong session, one organisation and a short read-only grant', async function () {
    this.timeout(40000);
    const { hoa, base } = await createCondominium();
    const admin = await createUser({ admin: true });
    const user = await createUser();
    const path = '/hoa/' + hoa._id;
    for (const url of ['/hoa/all', path + '/properties', base + '/properties']) {
      expect((await api('GET', url, user)).status).to.equal(401);
    }
    expect((await api('GET', '/hoa/list', admin)).data).to.deep.equal([]);
    expect((await api('GET', '/hoa/all', admin)).data.map(item => item._id)).to.include(hoa._id);
    expect((await api('GET', path + '/condominiums', admin)).status).to.equal(401);
    expect((await api('GET', base + '/properties', admin)).status).to.equal(401);
    const reason = 'Ticket 12345';
    const open = (value = reason) => api('POST', path + '/support', { token: admin.token, body: { reason: value } });
    const weak = await open();
    expect(weak.status).to.equal(401);
    expect(weak.data.code).to.equal('strong_login_required');
    expect((await api('GET', '/hoa/audit/events', admin)).status).to.equal(403);
    const totp = await import('../../services/totp.js');
    const password = 'long-secret-1';
    const { data: { secret } } = await api('POST', '/user/twofactor', { token: admin.token, body: { password } });
    const code = totp.getCode(secret, totp.getCounter());
    await api('PUT', '/user/twofactor', { token: admin.token, body: { code } });
    const login = async () => {
      await context.db.collection('users').updateOne({ username: admin.username }, { $set: { 'twofactor.counter': 1 } });
      const { data: { challenge } } = await api('POST', '/auth/login', { body: { username: admin.username, password } });
      return (await api('POST', '/auth/twofactor', { body: { challenge, code: totp.getCode(secret, totp.getCounter()) } })).data.accessToken;
    };
    admin.token = await login();
    // An old strong session can prove presence for a single support grant.
    const { default: container } = await import('../../container.js');
    const account = await context.db.collection('users').findOne({ username: admin.username });
    const interactive = container.get('authentication').createSession(account);
    const elevate = code => api('POST', path + '/support', { token: interactive.accessToken, body: { reason, code } });
    expect((await elevate()).data).to.include({ method: 'app', code: 'strong_login_required' });
    await context.db.collection('users').updateOne({ username: admin.username }, { $set: { 'twofactor.counter': 1 } });
    const once = await elevate(totp.getCode(secret, totp.getCounter()));
    expect(once.status).to.equal(200);
    const scoped = { token: interactive.accessToken, headers: { 'X-Support-Grant': once.data.grant } };
    expect((await api('GET', path, scoped)).status).to.equal(200);
    expect((await api('GET', '/hoa/audit/events', scoped)).status).to.equal(403);
    expect((await api('POST', path + '/properties', { ...scoped, body: {} })).status).to.equal(403);
    expect((await elevate()).status).to.equal(401);
    const stale = container.get('authentication').createSession(account, { strong: true, start: Math.floor(Date.now() / 1000) - 301 });
    const confirm = code => api('POST', path + '/support', { token: stale.accessToken, body: { reason, code } });
    expect((await confirm()).data).to.include({ method: 'app', code: 'strong_login_required' });
    expect((await confirm('invalid')).status).to.equal(401);
    await context.db.collection('users').updateOne({ username: admin.username }, { $set: { 'twofactor.counter': 1 } });
    const otp = totp.getCode(secret, totp.getCounter());
    const renewed = await confirm(otp);
    expect(renewed.status).to.equal(200);
    expect((await api('GET', path, { token: stale.accessToken, headers: { 'X-Support-Grant': renewed.data.grant } })).status).to.equal(200);
    expect((await confirm(otp)).status).to.equal(401);
    expect((await confirm()).status).to.equal(401);
    expect((await open('  ')).status).to.equal(400);
    const { data: { grant } } = await open();
    const headers = { 'X-Support-Grant': grant };
    const access = { token: admin.token, headers };
    expect((await api('GET', path, { headers, token: await login() })).status).to.equal(403);
    const other = await createCondominium();
    expect((await api('GET', other.base + '/properties', access)).status).to.equal(403);
    expect((await api('GET', path + '/condominiums', access)).status).to.equal(200);
    const result = await api('GET', base + '/properties?withRefs=true', access);
    expect(result.data.refs.permissions).to.have.members(['read', 'audit']);
    expect((await api('GET', base + '/document', access)).status).to.equal(200);
    for (const url of [path, base]) {
      expect((await api('POST', url + '/properties', { ...access, body: {} })).status).to.equal(403);
    }
    expect((await api('DELETE', '/hoa/support/current', access)).status).to.equal(200);
    expect((await api('GET', path, access)).status).to.equal(403);
    const second = (await open()).data.grant;
    await context.db.collection('supportGrants').updateOne({ grant: second }, { $set: { expires: new Date(0) } });
    expect((await api('GET', path, { token: admin.token, headers: { 'X-Support-Grant': second } })).status).to.equal(403);
    expect((await api('GET', '/hoa/audit/events', user)).status).to.equal(401);
    expect((await api('GET', path + '/audit/events', access)).status).to.equal(403);
    const rows = (await api('GET', '/hoa/audit/events?hoa=' + hoa._id, admin)).data;
    expect(rows.map(row => row.action)).to.include.members(['support.open', 'support.close', 'support.read', 'support.denied']);
    expect(rows.some(row => row.reason === reason && row.actor === admin._id)).to.equal(true);
    expect(JSON.stringify(rows)).not.to.include(grant);
    expect(JSON.stringify(await context.db.collection('auditEvents').find({ actor: admin._id }).toArray())).not.to.include(grant);
    const reads = (await api('GET', '/hoa/audit/events?action=support.read&actor=' + admin._id, admin)).data;
    expect(reads.length).to.be.greaterThan(0);
    expect(reads.every(row => row.actor === admin._id && row.action === 'support.read')).to.equal(true);
    const ownerRows = (await api('GET', path + '/audit/events', other.admin));
    expect(ownerRows.status).to.equal(401);
    const own = (await api('GET', '/hoa/' + other.hoa._id + '/audit/events?hoa=' + hoa._id, other.admin)).data;
    expect(own.length).to.be.greaterThan(0);
    expect(own.every(row => row.hoa === other.hoa._id)).to.equal(true);
  });
});
