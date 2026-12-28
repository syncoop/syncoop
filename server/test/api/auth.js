import { expect } from 'chai';
import { api, createUser } from '../helpers.js';

describe('Authentication API', () => {
  it('Should identify the server', async () => {
    const res = await api('GET', '/');
    expect(res.data).to.deep.equal({ message: 'Syncoop Server' });
  });

  it('Should register, confirm and login a user', async () => {
    const user = await createUser();
    const res = await api('GET', '/user/profile', { token: user.token });
    expect(res.status).to.equal(200);
    expect(res.data).to.include({ username: user.username, state: 'active' });
    expect(res.data).to.not.have.any.keys('password', 'salt', 'confirmcode');
  });

  it('Should login with the email address', async () => {
    const user = await createUser();
    const res = await api('POST', '/auth/login', { body: { username: user.email, password: 'long-secret-1' } });
    expect(res.data.accessToken).to.be.a('string');
  });

  it('Should refuse a wrong password', async () => {
    const user = await createUser();
    const res = await api('POST', '/auth/login', { body: { username: user.username, password: 'wrong' } });
    expect(res.status).to.equal(401);
  });

  it('Should change the password', async () => {
    const user = await createUser();
    const change = await api('POST', '/user/password', { token: user.token, body: { password: 'long-secret-1', newpassword: 'changed-secret' } });
    expect(change.status).to.equal(200);
    const res = await api('POST', '/auth/login', { body: { username: user.username, password: 'changed-secret' } });
    expect(res.status).to.equal(200);
  });

  it('Should refuse missing and invalid tokens', async () => {
    expect((await api('GET', '/user/profile')).status).to.equal(401);
    expect((await api('GET', '/user/profile', { token: 'invalid' })).status).to.equal(401);
  });

  it('Should restrict the users list to administrators', async () => {
    const user = await createUser();
    const admin = await createUser({ admin: true });
    expect((await api('GET', '/user/list', { token: user.token })).status).to.equal(401);
    const res = await api('GET', '/user/list?page=1&size=1', { token: admin.token });
    expect(res.status, JSON.stringify(res.data).slice(0, 600)).to.equal(200);
    expect(res.data.docs).to.have.length(1);
    expect(res.data.totalDocs).to.be.greaterThan(1);
    const search = await api('GET', '/user/list?criteria=' + encodeURIComponent('"' + admin.email + '"'), { token: admin.token });
    expect(search.data.docs.map((doc) => doc.username)).to.deep.equal([admin.username]);
    expect(new Date(search.data.docs[0].lastSignIn).toISOString()).to.equal(search.data.docs[0].lastSignIn);
  });
});
