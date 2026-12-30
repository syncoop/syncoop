import { expect } from 'chai';
import express from 'express';
import jwt from 'jsonwebtoken';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';

const PASSWORD = 'long-secret-1';

describe('Sign-in', () => {
  let totp;
  const users = () => context.db.collection('users');
  const login = (username, password = PASSWORD) => api('POST', '/auth/login', { body: { username, password } });
  const profile = (token) => api('GET', '/user/profile', { token });
  /** Forget the last code, as if some time passed. */
  const getCode = async (user, secret) => {
    await users().updateOne({ username: user.username }, { $set: { 'twofactor.counter': 1 } });
    return totp.getCode(secret, totp.getCounter());
  };
  const enable = async (user) => {
    const { data: { secret, uri } } = await api('POST', '/user/twofactor', { token: user.token, body: { password: PASSWORD } });
    const { data: { recovery } } = await api('PUT', '/user/twofactor', { token: user.token, body: { code: totp.getCode(secret, totp.getCounter()) } });
    return { secret, uri, recovery };
  };

  before(async () => {
    totp = await import('../../services/totp.js');
  });

  it('Should calculate the codes of the RFC 6238', () => {
    const secret = totp.toBase32(Buffer.from('12345678901234567890'));
    const codes = [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']];
    codes.forEach(([seconds, code]) => expect(totp.getCode(secret, Math.floor(seconds / 30))).to.equal(code));
    const date = new Date(1111111109000);
    expect(totp.verifyCode(secret, '081804', 0, date)).to.equal(totp.getCounter(date));
    expect(totp.verifyCode(secret, '081804', totp.getCounter(date), date)).to.equal(undefined);
    expect(totp.verifyCode(secret, '081804', 0, new Date(1111111109000 + 90000))).to.equal(undefined);
  });

  it('Should ignore an incomplete sign-in, or a query instead of a text', async () => {
    await createUser();
    for (const body of [undefined, {}, { username: 'x' }, { username: { $ne: null }, password: PASSWORD }, { username: 'x', password: { a: 1 } }]) {
      const res = await api('POST', '/auth/login', { body });
      expect(res.status, JSON.stringify(body)).to.equal(401);
    }
  });

  it('Should close the sessions of a blocked user, and after a new password', async () => {
    const admin = await createUser({ admin: true });
    const user = await createUser();
    const other = (await login(user.username)).data.accessToken;
    expect((await api('POST', '/user/password', { token: user.token, body: { password: PASSWORD, newpassword: 'changed-secret' } })).status).to.equal(200);
    for (const token of [user.token, other]) {
      expect((await profile(token)).status).to.equal(401);
    }
    const { accessToken } = (await login(user.username, 'changed-secret')).data;
    const { data } = await profile(accessToken);
    await api('POST', '/user/profile/' + user._id, { token: admin.token, body: { ...data, state: 'blocked' } });
    expect((await profile(accessToken)).status).to.equal(401);
    await api('POST', '/user/profile/' + user._id, { token: admin.token, body: { ...data, state: 'active' } });
    expect((await profile(accessToken)).status).to.equal(401);
  });

  it('Should apply a lost role at once', async () => {
    const admin = await createUser({ admin: true });
    expect((await api('GET', '/user/list', { token: admin.token })).status).to.equal(200);
    await users().updateOne({ username: admin.username }, { $set: { roles: ['ROLE_USER'] } });
    expect((await api('GET', '/user/list', { token: admin.token })).status).to.equal(401);
  });

  it('Should ask for a code once the two-step sign-in is enabled', async () => {
    const user = await createUser();
    expect((await api('POST', '/user/twofactor', { token: user.token })).data.code).to.equal('twofactor_code');
    const { data: { secret } } = await api('POST', '/user/twofactor', { token: user.token, body: { password: PASSWORD } });
    expect((await api('PUT', '/user/twofactor', { token: user.token, body: { code: '000000' } })).data.code).to.equal('twofactor_code');
    expect((await login(user.username)).data.accessToken).to.be.a('string');
    const { data: { recovery } } = await api('PUT', '/user/twofactor', { token: user.token, body: { code: totp.getCode(secret, totp.getCounter()) } });
    expect(new Set(recovery).size).to.equal(10);
    expect((await api('POST', '/user/twofactor', { token: user.token })).data.code).to.equal('twofactor_enabled');

    const account = { username: user.username };
    await users().updateOne(account, { $unset: { lastSignIn: '' } });
    const { data } = await login(user.username);
    expect(data).to.have.all.keys('twofactor', 'method', 'challenge');
    // The challenge is not a session, and a session is not a challenge
    expect((await profile(data.challenge)).status).to.equal(401);
    const second = (code, challenge = data.challenge) => api('POST', '/auth/twofactor', { body: { challenge, code } });
    const code = await getCode(user, secret);
    expect((await second(code, user.token)).status).to.equal(401);
    expect((await second('12')).status).to.equal(401);
    expect((await second(undefined)).status).to.equal(401);
    expect(await users().findOne(account)).not.to.have.property('lastSignIn');
    const session = await second(code);
    expect((await users().findOne(account)).lastSignIn).to.be.a('date');
    expect((await profile(session.data.accessToken)).data.username).to.equal(user.username);
    // Each code is used once
    expect((await second(code)).status).to.equal(401);
    expect((await second(recovery[0].toUpperCase())).status).to.equal(200);
    expect((await second(recovery[0])).status).to.equal(401);
  });

  it('Should never show the secrets of the two-step sign-in', async () => {
    const user = await createUser();
    const { secret, uri } = await enable(user);
    expect(uri).to.contain('secret=' + secret);
    const { default: config } = await import('../../config.js');
    expect(new URL(uri).searchParams.get('image')).to.equal(config.websiteRoot + '/icon-192.png');
    for (const path of ['/user/profile', '/user/export']) {
      const { data } = await api('GET', path, { token: user.token });
      expect(JSON.stringify(data)).to.not.contain(secret);
      expect((data.profile || data).twofactor).to.have.all.keys('enabled');
    }
  });

  it('Should disable it with the password and a code, or by an administrator', async () => {
    const user = await createUser();
    const admin = await createUser({ admin: true });
    const { secret, recovery } = await enable(user);
    const disable = (password, code) => api('POST', '/user/twofactor/disable', { token: user.token, body: { password, code } });
    expect((await disable('wrong', recovery[0])).data.code).to.equal('twofactor_code');
    expect((await disable(PASSWORD, '000000')).data.code).to.equal('twofactor_code');
    expect((await api('POST', '/user/password', { token: user.token, body: { password: PASSWORD, newpassword: 'changed-secret' } })).data.code).to.equal('twofactor_code');
    expect((await api('POST', '/user/erase', { token: user.token, body: { password: PASSWORD } })).data.code).to.equal('twofactor_code');
    const { data } = await disable(PASSWORD, await getCode(user, secret));
    expect(data.updated).to.equal(true);
    // A session opened with two steps is not worth more than the password anymore
    expect((await profile(user.token)).status).to.equal(401);
    user.token = data.session.accessToken;
    expect(jwt.decode(user.token)).not.to.have.property('strong');
    expect((await login(user.username)).data.accessToken).to.be.a('string');
    await enable(user);
    const reset = (token) => api('DELETE', '/user/profile/' + user._id + '/twofactor', { token });
    expect((await reset(user.token)).status).to.equal(401);
    expect((await reset(admin.token)).status).to.equal(200);
    expect((await login(user.username)).data.accessToken).to.be.a('string');
  });

  it('Should ask all the managers of an organisation for it', async () => {
    const { admin, hoa, base, estates } = await createCondominium();
    const manager = await createUser();
    const owner = await createUser();
    await api('POST', '/hoa/' + hoa._id + '/manager', { token: admin.token, body: { email: manager.email } });
    await api('POST', base + '/estate/' + estates[0]._id + '/owner', { token: admin.token, body: { type: 'user', user: { email: owner.email } } });
    const require = (required) => api('PUT', '/hoa/' + hoa._id + '/twofactor', { token: admin.token, body: { required } });
    expect((await require(true)).data.code).to.equal('twofactor_first');
    await enable(admin);
    expect((await require(true)).status).to.equal(200);
    const read = (user, path = base + '/estates') => api('GET', path, { token: user.token });
    expect((await read(admin)).status).to.equal(200);
    expect((await read(owner)).status).to.equal(200);
    expect((await read(manager)).data.code).to.equal('twofactor_required');
    expect((await read(manager, '/hoa/' + hoa._id)).data.code).to.equal('twofactor_required');
    await enable(manager);
    expect((await read(manager)).status).to.equal(200);
  });

  it('Should only use a new email address once it is confirmed', async () => {
    const user = await createUser();
    const { data } = await profile(user.token);
    const change = (email, proof = { password: PASSWORD }) => api('POST', '/user/profile', { token: user.token, body: { ...data, contact: { ...data.contact, address: { street: '1 rue', city: 'Paris', postalcode: '75000', country: 'FR' }, email }, proof } });
    const other = await createUser();
    expect((await change(other.email)).data.code).to.equal('user_exists');
    expect((await change('not an address')).status).to.equal(400);
    for (const proof of [undefined, null, {}, { password: 'wrong' }]) {
      expect((await change('stolen@test.com', proof ?? {})).data.code).to.equal('twofactor_code');
    }
    const res = await change('New.' + user.email);
    expect(res.data.emailpending).to.equal('new.' + user.email);
    const saved = await users().findOne({ username: user.username });
    expect(saved.contact.email).to.equal(user.email);
    expect(JSON.stringify((await profile(user.token)).data)).to.not.contain(saved.newemail.code);
    expect((await api('PUT', '/auth/confirmemail/wrong')).status).to.equal(401);
    expect((await api('PUT', '/auth/confirmemail/' + saved.newemail.code)).status).to.equal(200);
    expect((await profile(user.token)).data.contact.email).to.equal('new.' + user.email);
    expect((await api('PUT', '/auth/confirmemail/' + saved.newemail.code)).status).to.equal(401);
  });

  it('Should refuse too many attempts', async () => {
    const { createLimiter, getSubject } = await import('../../routes/limits.js');
    const app = express();
    app.get('/:name', createLimiter({ minutes: 1, limit: 2, key: (req) => [req.params.name], failures: true, enabled: true }), (req, res) => res.sendStatus(req.query.ok ? 200 : 401));
    const server = await new Promise((resolve) => {
      const instance = app.listen(0, () => resolve(instance));
    });
    const call = async (path) => (await fetch('http://localhost:' + server.address().port + path)).status;
    try {
      expect([await call('/a?ok=1'), await call('/a?ok=1'), await call('/a'), await call('/a'), await call('/a'), await call('/b')]).to.deep.equal([200, 200, 401, 401, 429, 401]);
    } finally {
      server.close();
    }
    // Anybody can write the identifier of somebody else in a challenge
    const { default: config } = await import('../../config.js');
    expect(getSubject(jwt.sign({ _id: 'x' }, config.tokenSecret), '1.2.3.4')).to.eql(['x']);
    expect(getSubject(jwt.sign({ _id: 'x' }, 'other'), '1.2.3.4')).to.eql(['unknown', '1.2.3.4']);
    expect(getSubject({}, '1.2.3.4')).to.eql(['unknown', '1.2.3.4']);
  });

  it('trims registration fields and reports confirmation delivery', async () => {
    const { default: config } = await import('../../config.js');
    const { default: container } = await import('../../container.js');
    const contact = container.get('externalcontact');
    const send = contact.sendRegisterConfirmation;
    try {
      for (const [status, result] of [['sent', { accepted: ['sent@test.com'] }], ['failed', undefined], ['active', true]]) {
        contact.sendRegisterConfirmation = async () => result;
        const body = {
          username: '  Test' + status + '  ', password: PASSWORD, language: 'en', terms: config.legal.terms,
          contact: { firstname: '  Jane ', lastname: ' Doe  ', email: '  ' + status + '@TEST.com ' }
        };
        const response = await api('POST', '/auth/register?confirmation=true', { body });
        expect(response.status).to.equal(200);
        expect(response.data.confirmation).to.equal(status);
        const account = await users().findOne({ username: 'test' + status });
        expect(account.contact).to.include({ firstname: 'Jane', lastname: 'Doe', email: status + '@test.com' });
      }
    } finally {
      contact.sendRegisterConfirmation = send;
    }
  });

  it('Should not give an account to who registered with the address of somebody else', async () => {
    const register = async (name) => {
      const { default: config } = await import('../../config.js');
      await api('POST', '/auth/register', { body: { username: name, password: PASSWORD, contact: { firstname: 'A', lastname: 'B', email: name + '@test.com' }, language: 'en', terms: config.legal.terms } });
      return users().findOne({ username: name });
    };
    const account = await register('verified1');
    const activate = () => api('PUT', '/auth/confirm/verified1/' + encodeURIComponent(account.confirmcode), { body: { password: PASSWORD } });
    const { data } = await activate();
    expect(data.session.accessToken).to.be.a('string');
    expect(data.session._id).to.equal(String(account._id));
    expect((await activate()).status).to.equal(401);
    const { confirmcode } = await register('stolen1');
    const confirm = (password) => api('PUT', '/auth/confirm/stolen1/' + confirmcode, { body: { password } });
    expect((await confirm(undefined)).data.code).to.equal('confirm_password');
    expect((await confirm('another-secret')).data.code).to.equal('confirm_password');
    const { admin, base, estates } = await createCondominium();
    const add = () => api('POST', base + '/estate/' + estates[0]._id + '/owner', { token: admin.token, body: { type: 'user', user: { email: 'stolen1@test.com' } } });
    expect((await add()).data.code).to.equal('user_unknown');
    // Who has the mailbox takes the account with a new password
    await api('PUT', '/auth/lostpassword/stolen1@test.com');
    const { confirmcode: reset } = await users().findOne({ username: 'stolen1' });
    expect((await api('POST', '/auth/resetpassword/stolen1@test.com/' + reset, { body: { newpassword: 'mine-is-secret' } })).status).to.equal(200);
    expect((await login('stolen1')).status).to.equal(401);
    expect((await login('stolen1', 'mine-is-secret')).data.accessToken).to.be.a('string');
    expect((await add()).status).to.equal(200);
  });

  it('Should give its state without any detail, and the security headers', async () => {
    await context.db.collection('jobs').deleteMany({});
    const { status, data, headers } = await api('GET', '/health');
    expect([status, data.status]).to.deep.equal([200, 'ok']);
    expect(data.checks).to.include({ database: 'ok', files: 'ok', job_fundraisings: 'ok' });
    expect(headers.get('x-content-type-options')).to.equal('nosniff');
    expect(headers.get('x-powered-by')).to.equal(null);
    const { default: container } = await import('../../container.js');
    const health = container.get('health');
    const started = health.started;
    health.started = new Date(Date.now() - 48 * 3600 * 1000);
    try {
      expect((await api('GET', '/health')).data.checks.job_fundraisings).to.equal('late');
      expect((await api('GET', '/health')).status).to.equal(503);
    } finally {
      health.started = started;
    }
  });

  it('Should only answer to the browsers from the website, and hide the codes of the logs', async () => {
    const call = (origin) => fetch(context.baseUrl + '/', { headers: { Origin: origin } }).then((res) => res.headers.get('access-control-allow-origin'));
    expect(await call('https://evil.example.com')).to.equal(null);
    expect(await call('http://localhost:8080')).to.equal('http://localhost:8080');
    const { getLoggedUrl } = await import('../../app.js');
    expect(getLoggedUrl('/auth/resetpassword/a@b.com/1234?x=2')).to.equal('/auth/resetpassword/***');
    expect(getLoggedUrl('/condominium/12/estates?withRefs=1')).to.equal('/condominium/12/estates');
  });
});
