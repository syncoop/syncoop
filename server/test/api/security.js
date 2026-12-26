import { expect } from 'chai';
import { context } from '../setup.js';
import { api, config, createCondominium, createUser } from '../helpers.js';

const address = { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
const secrets = ['password', 'salt', 'confirmcode', 'confirmexpire'];

describe('Security', () => {
  const findUser = (username) => context.db.collection('users').findOne({ username });
  const login = (username, password) => api('POST', '/auth/login', { body: { username, password } });
  const reset = (user, code, newpassword) => api('POST', '/auth/resetpassword/' + user.email + '/' + encodeURIComponent(code), { body: { newpassword } });

  describe('Profiles', () => {
    it('Should let users update their own profile, but not their roles, state or username', async () => {
      const user = await createUser();
      const { data: profile } = await api('GET', '/user/profile', { token: user.token });
      profile.contact.firstname = 'Jane';
      profile.contact.address = address;
      const res = await api('POST', '/user/profile', {
        token: user.token,
        body: { ...profile, username: 'other', state: 'blocked', roles: ['ROLE_USER', 'ROLE_ADMIN'] }
      });
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
      const updated = await findUser(user.username);
      expect(updated.contact.firstname).to.equal('Jane');
      expect(updated.roles).to.deep.equal(['ROLE_USER']);
      expect(updated.state).to.equal('active');
    });

    it('Should refuse the update of a profile by identifier to non administrators', async () => {
      const user = await createUser();
      const victim = await createUser();
      const { data: profile } = await api('GET', '/user/profile', { token: user.token });
      for (const target of [user, victim]) {
        const res = await api('POST', '/user/profile/' + target._id, { token: user.token, body: { ...profile, roles: ['ROLE_ADMIN'] } });
        expect(res.status).to.equal(401);
        expect((await findUser(target.username)).roles).to.deep.equal(['ROLE_USER']);
      }
    });

    it('Should let administrators update any profile', async () => {
      const user = await createUser();
      const admin = await createUser({ admin: true });
      const { data: profile } = await api('GET', '/user/profile/' + user._id, { token: admin.token });
      expect(profile.contact.address).to.deep.equal({});
      profile.contact.address = { street: null, city: '' };
      const res = await api('POST', '/user/profile/' + user._id, { token: admin.token, body: { ...profile, state: 'blocked' } });
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
      expect((await findUser(user.username)).state).to.equal('blocked');
      expect((await login(user.username, 'long-secret-1')).status).to.equal(401);
    });

    it('Should never expose the secrets of a user', async () => {
      const { admin, base, estates } = await createCondominium();
      const victim = await createUser();
      await api('PUT', '/auth/lostpassword/' + victim.email);
      await api('POST', base + '/estate/' + estates[0]._id + '/owner', { token: admin.token, body: { type: 'user', user: { email: victim.email } } });
      for (const path of ['/user/profile/' + victim._id, base + '/owner/user/' + victim._id]) {
        const res = await api('GET', path, { token: admin.token });
        expect(res.data.contact.email, path).to.equal(victim.email);
        expect(res.data, path).to.not.have.any.keys(...secrets);
      }
      const { data: profile } = await api('GET', '/user/profile', { token: victim.token });
      expect(profile).to.not.have.any.keys(...secrets);
      const { data: list } = await api('GET', '/user/list?size=100', { token: admin.token });
      list.docs.forEach((doc) => expect(doc).to.not.have.any.keys(...secrets));
    });
  });

  describe('Contact details', () => {
    it('Should show the owners of a condominium to its members only', async () => {
      const { admin, base, estates } = await createCondominium();
      const owner = await createUser();
      const coowner = await createUser();
      const stranger = await createUser();
      const setOwner = (estate, body) => api('POST', base + '/estate/' + estate._id + '/owner', { token: admin.token, body });
      await setOwner(estates[0], { type: 'user', user: { email: owner.email } });
      await setOwner(estates[1], { type: 'user', user: { email: coowner.email } });
      const url = base + '/owner/user/';
      for (const user of [owner, admin]) {
        const res = await api('GET', url + user._id, { token: coowner.token });
        expect(res.data.contact.email).to.equal(user.email);
      }
      expect((await api('GET', url + stranger._id, { token: admin.token })).status).to.equal(404);
      expect((await api('GET', url + owner._id, { token: stranger.token })).status).to.equal(401);

      await setOwner(estates[1], { type: 'guest', guest: { contact: { firstname: 'Gus', lastname: 'Guest', address, email: 'gus@test.com' } } });
      const { guest } = (await api('GET', base + '/estate/' + estates[1]._id, { token: admin.token })).data.owners.at(-1);
      const res = await api('GET', base + '/owner/guest/' + guest, { token: admin.token });
      expect(res.data.contact.firstname).to.equal('Gus');
      expect(res.data).to.not.have.property('invitcode');
      const other = await createCondominium();
      expect((await api('GET', other.base + '/owner/guest/' + guest, { token: other.admin.token })).status).to.equal(404);
    });
  });

  describe('Passwords', () => {
    it('Should refuse short passwords', async () => {
      const body = { username: 'shortpwd', password: 'abc', contact: { firstname: 'John', lastname: 'Doe', email: 'shortpwd@test.com' }, language: 'en', terms: config.legal.terms };
      expect((await api('POST', '/auth/register', { body })).status).to.equal(400);
      expect(await findUser('shortpwd')).to.equal(null);
      const user = await createUser();
      expect((await api('POST', '/user/password', { token: user.token, body: { password: 'long-secret-1', newpassword: 'abc' } })).status).to.equal(400);
      expect((await login(user.username, 'long-secret-1')).status).to.equal(200);
    });
  });

  describe('Password reset', () => {
    it('Should reset the password once with the right code', async () => {
      const user = await createUser();
      const { confirmcode: registercode } = await findUser(user.username);
      expect((await api('PUT', '/auth/lostpassword/' + user.email)).status).to.equal(200);
      const { confirmcode } = await findUser(user.username);
      expect(confirmcode).to.not.equal(registercode);
      expect((await reset(user, confirmcode, 'changed-secret')).status).to.equal(200);
      expect((await login(user.username, 'changed-secret')).status).to.equal(200);
      expect((await reset(user, confirmcode, 'another-secret')).status).to.equal(401);
      expect((await login(user.username, 'changed-secret')).status).to.equal(200);
    });

    it('Should refuse a wrong or expired code', async () => {
      const user = await createUser();
      await api('PUT', '/auth/lostpassword/' + user.email);
      const { confirmcode } = await findUser(user.username);
      expect((await reset(user, 'wrong', 'hacked-secret')).status).to.equal(401);
      await context.db.collection('users').updateOne({ username: user.username }, { $set: { confirmexpire: new Date(Date.now() - 1000) } });
      expect((await reset(user, 'wrong', 'hacked-secret')).status).to.equal(401);
      expect((await reset(user, confirmcode, 'hacked-secret')).status).to.equal(401);
      expect((await login(user.username, 'long-secret-1')).status).to.equal(200);
    });
  });

  describe('Associations', () => {
    it('Should only show an association to its members', async () => {
      const owner = await createUser();
      const member = await createUser();
      const stranger = await createUser();
      const { data: hoa } = await api('POST', '/hoa', {
        token: owner.token,
        body: { name: 'Private', address, users: [stranger._id], processing: config.legal.processing }
      });
      await api('POST', '/hoa/' + hoa._id + '/manager', { token: owner.token, body: { email: member.email } });
      for (const path of ['/hoa/' + hoa._id, '/hoa/' + hoa._id + '/properties']) {
        expect((await api('GET', path, { token: owner.token })).data.name, path).to.equal('Private');
        expect((await api('GET', path, { token: member.token })).status, path).to.equal(200);
        expect((await api('GET', path, { token: stranger.token })).status, path).to.equal(401);
      }
    });
  });
});
