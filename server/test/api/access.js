import { existsSync } from 'fs';
import path from 'path';
import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { api, createCondominium, createUser } from '../helpers.js';
import { getBooks } from '../books.js';
import { createPDF } from '../pdf.js';
import { context } from '../setup.js';

const PRIVATE = { mobile: '+33600000000', address: { street: '1 rue Secrète', city: 'Lyon', postalcode: '69000', country: 'FR' } };

describe('Access', () => {
  let c, token, owner, config;
  const setOwner = (index, body) => api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token, body });
  const addOwner = (index, email) => setOwner(index, { type: 'user', user: { email } });
  const createPerson = async () => {
    const user = await createUser();
    await context.db.collection('users').updateOne({ username: user.username }, { $set: { 'contact.mobile': PRIVATE.mobile, 'contact.address': PRIVATE.address } });
    return user;
  };
  const upload = async (base = c.base) => {
    const body = new FormData();
    body.append('name', 'File');
    body.append('category', 'contracts');
    body.append('file', new Blob([createPDF('File')], { type: 'application/pdf' }), 'file.pdf');
    return (await api('POST', base + '/document/upload', { token, body })).data._id;
  };
  const getFile = (condoid, docid) => path.join(config.upload.directory, condoid, docid + '.pdf');

  beforeEach(async () => {
    ({ default: config } = await import('../../config.js'));
    c = await createCondominium();
    token = c.admin.token;
    owner = await createPerson();
    expect((await addOwner(0, owner.email)).status).to.equal(200);
  });

  it('Should not add somebody with only their username', async () => {
    const other = await createUser();
    expect((await addOwner(1, other.username)).data.code).to.equal('user_unknown');
  });

  it('Should only show the contact details which are shared', async () => {
    const read = async () => {
      const results = await Promise.all(['/estates', '/estate/' + c.estates[0]._id + '?withRefs=true', '/owner/user/' + owner._id].map((url) => api('GET', c.base + url, { token })));
      results.forEach(({ status }) => expect(status).to.equal(200));
      return results.map(({ data }) => JSON.stringify(data));
    };
    const share = (shared, user = owner) => api('PUT', c.base + '/sharing', { token: user.token, body: { shared } });
    const getSharing = async (user) => (await api('GET', c.base + '/properties?withRefs=true', { token: user.token })).data.refs.sharing;
    for (const text of await read()) {
      expect(text).to.contain(owner.email).and.not.contain('Secrète').and.not.contain(PRIVATE.mobile);
    }
    expect(await getSharing(owner)).to.equal(false);
    expect((await share(true, await createUser())).status).to.equal(401);
    expect((await share(true)).status).to.equal(200);
    expect(await getSharing(owner)).to.equal(true);
    for (const text of await read()) {
      expect(text).to.contain('Secrète');
    }
    await share(false);
    expect((await read()).join()).not.to.contain('Secrète');
  });

  it('Should only give the name of a past owner to the co-owners', async () => {
    await api('PUT', c.base + '/sharing', { token: owner.token, body: { shared: true } });
    const next = await createUser();
    await addOwner(0, next.email);
    const get = async (session) => JSON.stringify((await Promise.all(['/estates', '/estate/' + c.estates[0]._id + '?withRefs=true', '/owner/user/' + owner._id].map((url) => api('GET', c.base + url, { token: session })))).map(({ data }) => data));
    expect(await get(next.token)).to.contain(owner._id).and.not.contain(owner.email).and.not.contain('Secrète');
    expect(await get(token)).to.contain(owner.email);
  });

  it('Should not show the drafts to the co-owners, nor the accounts in an assembly', async () => {
    const day = new Date(Date.now() + 40 * 86400000).toISOString();
    const { data: assembly } = await api('POST', c.base + '/meeting/assembly', { token, body: { label: 'Annual', date: day, location: 'Hall', type: 'ordinary', agenda: [] } });
    expect(assembly._id, JSON.stringify(assembly)).to.be.a('string');
    const url = c.base + '/meeting/assembly/' + assembly._id;
    expect((await api('GET', url, { token: owner.token })).status).to.equal(404);
    expect((await api('GET', c.base + '/meeting/assemblies', { token: owner.token })).data).to.deep.equal([]);
    const { status, data } = await api('GET', url + '?withRefs=true', { token });
    expect(status).to.equal(200);
    expect(JSON.stringify(data)).not.to.match(/password|confirmcode|twofactor|Secrète/);

    const condo = new ObjectId(c.condo._id);
    const { insertedId } = await context.db.collection('fundraisings').insertOne({ condo, label: 'Draft', budgets: [], splits: [], state: 'draft' });
    expect((await api('GET', c.base + '/fundraising/' + insertedId, { token: owner.token })).status).to.equal(404);
    expect((await api('GET', c.base + '/fundraisings', { token: owner.token })).data).to.deep.equal([]);
    expect((await api('GET', c.base + '/fundraisings', { token })).data).to.have.length(1);
  });

  it('Should keep private messages available and require consent for owner broadcasts', async () => {
    const body = { subject: 'Hello', text: 'Text' };
    const broadcast = () => api('POST', c.base + '/message', { token: owner.token, body });
    const setting = (session, ownerBroadcasts) => api('POST', c.base + '/properties', { token: session, body: { name: c.condo.name, ownerBroadcasts } });
    expect((await broadcast()).status).to.equal(401);
    expect((await setting(owner.token, true)).status).to.equal(401);
    const { data } = await api('GET', c.base + '/properties?withRefs=true', { token: owner.token });
    expect(data.refs.manager).to.equal(c.admin._id);
    const sent = await api('POST', c.base + '/message/' + data.refs.manager, { token: owner.token, body });
    expect(sent.data.foruser).to.equal(c.admin._id);
    const thread = sent.data.thread;
    const reply = { thread, text: 'Reply' };
    const path = c.base + '/message';
    expect((await api('POST', path, { token, body: reply })).status).not.to.equal(200);
    expect((await api('POST', path + '/' + owner._id, { token, body: reply })).status).to.equal(200);
    const list = await api('GET', path + '?threads=true&global=false', { token: owner.token });
    expect(list.data.find(m => m.thread === thread)).to.include({ count: 2, subject: 'Hello', text: 'Reply' });
    const conversation = await api('GET', path + '/' + thread + '?conversation=true', { token: owner.token });
    expect(conversation.data.canReply).to.equal(true);
    expect(conversation.data.rows.map(m => m.text)).to.deep.equal(['Text', 'Reply']);
    const older = await api('GET', path + '/' + thread + '?conversation=true&before=' + conversation.data.rows[1]._id, { token });
    expect(older.data.rows.map(m => m.text)).to.deep.equal(['Text']);
    const matches = await api('GET', path + '?threads=true&q=Text', { token: owner.token });
    expect(matches.data.find(r => r.thread === thread)).to.include({ count: 2, text: 'Reply' });
    const latest = conversation.data.rows[1]._id;
    expect((await api('PUT', path + '/' + latest + '/state', { token: owner.token, body: { state: 'archived' } })).status).to.equal(200);
    expect((await api('GET', path + '?threads=true&state=archived', { token: owner.token })).data).to.have.length(1);
    expect((await api('GET', path + '?threads=true&state=archived', { token })).data).to.have.length(0);
    const upload = new FormData();
    upload.append('thread', thread);
    upload.append('text', 'Attachment');
    upload.append('file', new Blob([createPDF('Letter')], { type: 'application/pdf' }), 'letter.pdf');
    const attached = await api('POST', path + '/' + data.refs.manager, { token: owner.token, body: upload });
    expect(attached.data.attachment).to.equal('pdf');
    expect((await api('GET', path + '/' + attached.data._id + '/attachment', { token })).status).to.equal(200);
    expect((await api('POST', path + '/' + data.refs.manager, { token: owner.token, body: { ...reply, text: 'Thanks' } })).status).to.equal(200);
    expect((await setting(token, true)).status).to.equal(200);
    expect((await broadcast()).status).to.equal(200);
    expect((await setting(token, false)).status).to.equal(200);
    expect((await broadcast()).status).to.equal(401);
  });

  it('Should ignore the recipient of a general message', async () => {
    await api('POST', c.base + '/properties', { token, body: { name: c.condo.name, ownerBroadcasts: true } });
    const { data } = await api('POST', c.base + '/message', { token: owner.token, body: { subject: 'Hello', text: 'Text', foruser: (await createUser())._id } });
    expect(data).to.have.property('_id');
    expect(data).not.to.have.property('foruser');
  });

  it('Should let an accountant read, and only take part as a co-owner', async () => {
    const accountant = await createUser();
    await api('POST', '/hoa/' + c.hoa._id + '/manager', { token, body: { email: accountant.email, role: 'accountant' } });
    const getPermissions = async () => (await api('GET', c.base + '/properties?withRefs=true', { token: accountant.token })).data.refs.permissions;
    const write = () => api('POST', c.base + '/message/' + c.admin._id, { token: accountant.token, body: { subject: 'Hello', text: 'Text' } });
    expect(await getPermissions()).to.include('audit').and.not.include('participate');
    expect((await write()).status).to.equal(401);
    await addOwner(1, accountant.email);
    expect(await getPermissions()).to.include.members(['audit', 'participate']);
    expect((await write()).status).to.equal(200);
  });

  it('Should only read an archive', async () => {
    const books = getBooks(c);
    expect((await books.write('512', '102', 100)).status).to.equal(200);
    expect((await api('DELETE', c.base, { token })).data).to.deep.equal({ archived: 1 });
    const getPermissions = async (session) => (await api('GET', c.base + '/properties?withRefs=true', { token: session })).data.refs.permissions;
    expect(await getPermissions(token)).to.include('audit').and.not.include.members(['write']);
    expect(await getPermissions(owner.token)).to.deep.equal(['read']);
    for (const session of [token, owner.token]) {
      expect((await api('POST', c.base + '/message', { token: session, body: { subject: 'Hello', text: 'Text' } })).status).to.equal(401);
    }
    expect((await books.call('GET', '/accounting/exercises')).status).to.equal(200);
  });

  it('Should delete the file of a document', async () => {
    const docid = await upload();
    expect(existsSync(getFile(c.condo._id, docid))).to.equal(true);
    expect((await api('DELETE', c.base + '/document/' + docid, { token })).status).to.equal(200);
    expect(existsSync(getFile(c.condo._id, docid))).to.equal(false);
  });

  it('Should leave nothing of a removed condominium, and nothing else', async () => {
    const other = await createCondominium();
    const docid = await upload();
    const condo = new ObjectId(c.condo._id);
    await context.db.collection('bankaccounts').insertOne({ condo, label: 'Bank', iban: 'FR76', number: new ObjectId() });
    expect((await api('DELETE', c.base, { token })).status).to.equal(200);
    for (const { name } of await context.db.listCollections().toArray()) {
      if (name !== 'tracks') {
        expect(await context.db.collection(name).countDocuments({ condo }), name).to.equal(0);
      }
    }
    expect(existsSync(getFile(c.condo._id, docid))).to.equal(false);
    expect(await context.db.collection('estates').countDocuments({ condo: new ObjectId(other.condo._id) })).to.equal(other.estates.length);
  });

  it('Should keep a condominium with letters', async () => {
    await context.db.collection('mailings').insertOne({ condo: new ObjectId(c.condo._id), state: 'deposited' });
    expect((await api('DELETE', c.base, { token })).data).to.deep.equal({ archived: 1 });
  });

  it('Should forget the code for a new password with the old email address', async () => {
    const { replaceEmail } = await import('../../db/users.js');
    await api('PUT', '/auth/lostpassword/' + owner.email);
    const find = () => context.db.collection('users').findOne({ username: owner.username });
    const user = await find();
    expect(user).to.have.property('confirmcode');
    await replaceEmail(user._id, 'new-' + owner.email);
    expect(await find()).not.to.have.any.keys('confirmcode', 'confirmexpire');
  });
});
