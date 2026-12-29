import { expect } from 'chai';
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { createDevice } from '../passkey.js';
import { context } from '../setup.js';

const PASSWORD = 'long-secret-1';

describe('Passkeys, codes by email and sessions', () => {
  let config, container, codes;
  const users = () => context.db.collection('users');
  const login = (username, password = PASSWORD) => api('POST', '/auth/login', { body: { username, password } });
  const profile = (token) => api('GET', '/user/profile', { token });
  const getSecurity = async (user) => (await api('GET', '/user/security', { token: user.token })).data;
  const add = async (user, device = createDevice(), proof = { password: PASSWORD }) => {
    const { data } = await api('POST', '/user/passkey/options', { token: user.token, body: proof });
    const result = await api('POST', '/user/passkey', { token: user.token, body: { response: device.create(data), name: 'Phone' } });
    return { device, ...result };
  };
  const enter = async (device) => api('POST', '/auth/passkey', { body: { response: device.get((await api('POST', '/auth/passkey/options')).data) } });
  const confirm = async (user, device) => ({ passkey: device.get((await api('POST', '/user/passkey/confirm', { token: user.token })).data) });

  before(async () => {
    ({ default: config } = await import('../../config.js'));
    ({ default: container } = await import('../../container.js'));
    codes = [];
    container.get('externalcontact').sendLoginCode = (user, code) => codes.push({ email: user.contact.email, code });
  });
  beforeEach(() => {
    config.email.smtp = { host: 'mail.test' };
  });
  after(() => {
    delete config.email.smtp;
    delete container.get('externalcontact').sendLoginCode;
  });

  for (const factor of ['passkey', 'email']) {
    it('Confirms one support grant in an older session using ' + factor, async () => {
      const { hoa } = await createCondominium();
      const admin = await createUser({ admin: true });
      let device;
      if (factor === 'email') {
        await api('POST', '/user/twofactor', { token: admin.token, body: { method: 'email', password: PASSWORD } });
        await api('PUT', '/user/twofactor', { token: admin.token, body: { code: codes.at(-1).code } });
      } else {
        device = (await add(admin)).device;
      }
      const account = await users().findOne({ username: admin.username });
      const { accessToken: token } = container.get('authentication').createSession(account, { strong: true, start: Math.floor(Date.now() / 1000) - 600 });
      const open = proof => api('POST', '/hoa/' + hoa._id + '/support', { token, body: { reason: 'Ticket 456', ...proof } });
      const challenge = await open();
      expect(challenge.status).to.equal(401);
      let proof;
      if (device) {
        expect(challenge.data.passkey).to.equal(true);
        proof = await confirm({ token }, device);
      } else {
        expect(challenge.data.method).to.equal('email');
        expect((await api('POST', '/user/twofactor/code', { token })).data.sent).to.equal(true);
        proof = { code: codes.at(-1).code };
      }
      expect((await open(proof)).status).to.equal(200);
      expect((await open(proof)).status).to.equal(401);
    });
  }

  it('Should sign in with a passkey, without username nor password', async () => {
    const user = await createUser();
    const { device, status, data } = await add(user);
    expect(status).to.equal(200);
    expect(data[0]).to.include({ name: 'Phone', synced: false }).and.not.have.any.keys('key', 'credential');
    await context.db.collection('users').updateOne({ username: user.username }, { $unset: { lastSignIn: '' } });
    const session = await enter(device);
    expect((await context.db.collection('users').findOne({ username: user.username })).lastSignIn).to.be.a('date');
    expect(session.status).to.equal(200);
    expect((await profile(session.data.accessToken)).data.username).to.equal(user.username);
    expect((await getSecurity(user)).passkeys[0].used).to.be.a('string');
    expect(JSON.stringify((await api('GET', '/user/export', { token: user.token })).data)).to.not.contain(device.id);
  });

  it('Should refuse an answer which was already used, or which is for another site, use or device', async () => {
    const user = await createUser();
    const { device } = await add(user);
    const { data: options } = await api('POST', '/auth/passkey/options');
    const response = device.get(options);
    const send = (body) => api('POST', '/auth/passkey', { body });
    expect((await send({ response })).status).to.equal(200);
    expectCode(await send({ response }), 'passkey_failed');
    for (const body of [undefined, {}, { response: { id: { $ne: null } } }, { response: createDevice().get((await api('POST', '/auth/passkey/options')).data) }, (await confirm(user, device)).passkey && { response: (await confirm(user, device)).passkey }]) {
      expectCode(await send(body), 'passkey_failed');
    }
    expectCode(await add(await createUser(), createDevice({ origin: 'https://evil.example.com' })), 'passkey_failed');
    // The device has to recognise its user
    expectCode(await add(await createUser(), createDevice({ verified: false })), 'passkey_failed');
    const challenge = await context.db.collection('passkeychallenges').findOne({ purpose: 'create' });
    expect(challenge).to.equal(null);
    await users().updateOne({ _id: new ObjectId(user._id) }, { $set: { state: 'blocked' } });
    expectCode(await enter(device), 'passkey_failed');
  });

  it('Should ask who it is before a new passkey', async () => {
    const user = await createUser();
    const other = await createUser();
    const { device } = await add(other);
    const ask = (body) => api('POST', '/user/passkey/options', { token: user.token, body });
    expectCode(await ask({}), 'twofactor_code');
    expectCode(await ask({ password: 'wrong-password' }), 'twofactor_code');
    expectCode(await ask(await confirm(other, device)), 'passkey_failed');
    // A challenge is only for its user
    const { data } = await ask({ password: PASSWORD });
    expectCode(await api('POST', '/user/passkey', { token: other.token, body: { response: createDevice().create(data) } }), 'passkey_failed');
  });

  it('Should replace the password, and keep a way to come back', async () => {
    const user = await createUser();
    const { device, data: [{ _id }] } = await add(user);
    const remove = async (from = device) => api('POST', '/user/password/remove', { token: user.token, body: await confirm(user, from) });
    delete config.email.smtp;
    expectCode(await remove(), 'passkey_recovery');
    config.email.smtp = { host: 'mail.test' };
    expect((await api('POST', '/user/password/remove', { token: user.token, body: { password: PASSWORD } })).data.code).to.equal('passkey_failed');
    expect((await remove()).data).to.eql({ removed: true });
    expect((await getSecurity(user)).password).to.equal(false);
    for (const password of [PASSWORD, '', undefined, 'undefined']) {
      expect((await login(user.username, password)).status).to.equal(401);
    }
    expect((await enter(device)).status).to.equal(200);
    const drop = async () => api('POST', '/user/passkey/' + _id + '/remove', { token: user.token, body: await confirm(user, device) });
    expectCode(await drop(), 'passkey_last');
    // A new password, with the passkey as the proof
    const { data } = await api('POST', '/user/password', { token: user.token, body: { ...await confirm(user, device), newpassword: 'another-secret' } });
    user.token = data.session.accessToken;
    expect((await login(user.username, 'another-secret')).status).to.equal(200);
    expect((await drop()).data).to.eql([]);
    expectCode(await enter(device), 'passkey_failed');
    expectCode(await api('POST', '/user/passkey/confirm', { token: user.token }), 'passkey_none');
  });

  it('Should be enough for an organisation which asks for the two steps, and to delete the account', async () => {
    const c = await createCondominium();
    const { device } = await add(c.admin);
    const { data: { accessToken: token } } = await enter(device);
    expectCode(await api('PUT', '/hoa/' + c.hoa._id + '/twofactor', { token: c.admin.token, body: { required: true } }), 'twofactor_first');
    expect((await api('PUT', '/hoa/' + c.hoa._id + '/twofactor', { token, body: { required: true } })).status).to.equal(200);
    expect((await api('GET', c.base + '/estates', { token })).status).to.equal(200);
    // The same account, only with its password
    expectCode(await api('GET', c.base + '/estates', { token: c.admin.token }), 'twofactor_required');
    const user = await createUser();
    const own = await add(user);
    expect((await api('POST', '/user/erase', { token: user.token, body: await confirm(user, own.device) })).data).to.eql({ deleted: 1 });
    expect(await context.db.collection('passkeys').countDocuments({ user: new ObjectId(user._id) })).to.equal(0);
  });

  it('Should send the code of the second step by email, only when there is an email server', async () => {
    const user = await createUser();
    const start = () => api('POST', '/user/twofactor', { token: user.token, body: { method: 'email', password: PASSWORD } });
    delete config.email.smtp;
    expect((await getSecurity(user)).email).to.equal(false);
    expectCode(await start(), 'twofactor_email');
    config.email.smtp = { host: 'mail.test' };
    expect((await start()).data).to.eql({ method: 'email', email: user.email });
    const enable = (code) => api('PUT', '/user/twofactor', { token: user.token, body: { code } });
    const { code } = codes.at(-1);
    expectCode(await enable(code === '000000' ? '000001' : '000000'), 'twofactor_code');
    const { data: { recovery } } = await enable(code);
    expect(recovery).to.have.length(10);
    expect((await getSecurity(user)).twofactor.method).to.equal('email');

    const { data } = await login(user.username);
    expect(data).to.include({ twofactor: true, method: 'email' }).and.not.have.property('accessToken');
    const sent = codes.at(-1);
    expect(sent.email).to.equal(user.email);
    const second = (value) => api('POST', '/auth/twofactor', { body: { challenge: data.challenge, code: value } });
    // Another one only after a minute
    expect((await api('POST', '/auth/twofactor/code', { body: { challenge: data.challenge } })).data).to.eql({ sent: false });
    const saved = await users().findOne({ username: user.username });
    expect(JSON.stringify(saved)).to.not.contain(sent.code);
    expect(JSON.stringify((await profile(user.token)).data)).to.not.contain(saved.twofactor.code.hash);
    const session = await second(sent.code);
    expect(session.status).to.equal(200);
    expect((await second(sent.code)).status).to.equal(401);
    expect((await second(recovery[0])).status).to.equal(200);

    // The address cannot change: the codes would go to somebody else
    const contact = { ...(await profile(user.token)).data.contact, address: { street: '1 rue', city: 'Paris', postalcode: '75000', country: 'FR' }, email: 'new.' + user.email };
    expectCode(await api('POST', '/user/profile', { token: user.token, body: { contact } }), 'twofactor_address');
    expect((await api('POST', '/user/twofactor/code', { token: user.token })).data).to.eql({ sent: true });
    expect((await api('POST', '/user/twofactor/disable', { token: user.token, body: { password: PASSWORD, code: codes.at(-1).code } })).data).to.include({ updated: true });
    expect((await login(user.username)).data.accessToken).to.be.a('string');
  });

  it('Should stop after a few wrong codes, or after some minutes', async () => {
    const user = await createUser();
    await users().updateOne({ username: user.username }, { $set: { twofactor: { method: 'email', enabled: new Date(), recovery: [] } } });
    const { data: { challenge } } = await login(user.username);
    const { code } = codes.at(-1);
    const second = (value) => api('POST', '/auth/twofactor', { body: { challenge, code: value } });
    const wrong = code === '123456' ? '654321' : '123456';
    for (let count = 0; count < 5; count++) {
      expect((await second(wrong)).status).to.equal(401);
    }
    expect((await second(code)).status).to.equal(401);
    await users().updateOne({ username: user.username }, { $set: { 'twofactor.code.attempts': 0, 'twofactor.code.expires': new Date(Date.now() - 1000) } });
    expect((await second(code)).status).to.equal(401);
  });

  it('Should keep a session which is used, until its longest duration', async () => {
    const user = await createUser();
    const now = Math.floor(Date.now() / 1000);
    const { version, exp, iat } = jwt.decode(user.token);
    expect(exp - iat).to.equal(7 * 86400);
    const create = (values, options) => jwt.sign({ _id: user._id, purpose: 'session', version, ...values }, config.tokenSecret, options);
    const read = async (token) => (await profile(token)).headers.get('x-session-token');
    expect(await read(user.token)).to.equal(null);
    const renewed = jwt.decode(await read(create({ iat: now - 3600, start: now - 3600, strong: true }, { expiresIn: '7d' })));
    expect(renewed).to.include({ start: now - 3600, strong: true });
    // Three days before the end
    const last = jwt.decode(await read(create({ iat: now - 3600, start: now - 27 * 86400 }, { expiresIn: '7d' })));
    expect(last.exp).to.be.closeTo(now + 3 * 86400, 5);
    // Those of the server and of the assistants are never longer
    expect(await read(create({ iat: now - 1800, internal: true }, { expiresIn: '1h' }))).to.equal(null);
    const { getSession } = await import('../../config.js');
    expect(getSession({})).to.eql({ idle: 7, max: 30 });
    expect(() => getSession({ SESSION_DAYS: '40' })).to.throw('SESSION_MAX_DAYS');
  });

  it('Should close the other sessions, and keep this one', async () => {
    const user = await createUser();
    const { data: other } = await login(user.username);
    const { data } = await api('POST', '/user/sessions/close', { token: user.token });
    const closed = await profile(other.accessToken);
    expect([closed.status, closed.headers.get('x-session-token')]).to.eql([401, 'ended']);
    // A right which is missing does not end the session
    const refused = await api('GET', '/user/list', { token: data.accessToken });
    expect([refused.status, refused.headers.get('x-session-token')]).to.eql([401, null]);
    expect((await profile(data.accessToken)).status).to.equal(200);
    const changed = await api('POST', '/user/password', { token: data.accessToken, body: { password: PASSWORD, newpassword: 'another-secret' } });
    expect((await profile(data.accessToken)).status).to.equal(401);
    expect((await profile(changed.data.session.accessToken)).status).to.equal(200);
  });
});
