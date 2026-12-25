import { expect } from 'chai';
import { deflateRawSync, crc32 } from 'node:zlib';
import { expectCode } from '../books.js';
import { api, createCondominium, createUser, localDay } from '../helpers.js';

/** A small ZIP archive, as the ones of the office files. */
function zip(names) {
  const files = names.map((name) => {
    const data = deflateRawSync('<x/>');
    const header = Buffer.alloc(30);
    header.write('PK\x03\x04', 'latin1');
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(crc32('<x/>'), 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(4, 22);
    header.writeUInt16LE(name.length, 26);
    return Buffer.concat([header, Buffer.from(name), data]);
  });
  return Buffer.concat(files);
}

describe('Daily life', () => {
  let c, owner, other;
  const call = (method, path, body, token = c.admin.token) => api(method, c.base + path, { token, body });
  before(async () => {
    c = await createCondominium();
    [owner, other] = [await createUser(), await createUser()];
    for (const [index, user] of [owner, other].entries()) {
      await call('POST', '/estate/' + c.estates[index]._id + '/owner', { type: 'user', user: { email: user.email } });
    }
  });

  it('Should show the calendar, without what is for the managers', async () => {
    await call('POST', '/calendar', { title: 'Party; all, welcome', date: localDay(3) });
    await call('POST', '/calendar', { title: 'Secret', date: localDay(4), managers: true });
    await call('POST', '/task', { label: 'Call', duedate: localDay(5) });
    const get = async (token) => (await call('GET', '/calendar', undefined, token)).data.map(({ label }) => label);
    expect(await get()).to.eql(['Party; all, welcome', 'Secret', 'Call']);
    expect(await get(owner.token)).to.eql(['Party; all, welcome']);
    const { calendar } = (await call('GET', '/calendar/file', undefined, owner.token)).data;
    expect(calendar).to.include('SUMMARY:Party\\; all\\, welcome\r\n').and.include('DTSTART;VALUE=DATE:' + localDay(3).replaceAll('-', '')).and.not.include('Secret');
    expect((await call('POST', '/calendar', { title: 'x', date: localDay() }, owner.token)).status).to.equal(401);
  });

  it('Should count one answer by person, and keep a secret poll secret', async () => {
    const create = async (values) => (await call('POST', '/polls', { question: 'Colour?', options: ['Blue', 'Red', 'Red', ''], ...values })).data;
    const poll = await create({ secret: true });
    expect(poll.options).to.have.length(2);
    const [blue, red] = poll.options.map(({ _id }) => _id);
    const answer = (options, token = owner.token, id = poll._id) => call('POST', '/polls/' + id + '/answer', { options }, token);
    expect((await call('GET', '/tasks', undefined, owner.token)).data.suggestions.map(({ type }) => type)).to.include('poll');
    expect((await answer([blue, red])).status).to.equal(400);
    expectCode(await answer([blue], c.admin.token), 'poll_member');
    await Promise.all([answer([blue]), answer([red], other.token)]);
    expect((await answer([red])).data.options.map(({ count }) => count)).to.eql([0, 2]);
    const { data: [seen] } = await call('GET', '/polls');
    expect(JSON.stringify(seen)).to.not.include(owner._id).and.not.include('John');
    const open = await create({});
    await answer([open.options[0]._id], owner.token, open._id);
    const get = async (token) => (await call('GET', '/polls', undefined, token)).data.find(({ _id }) => _id === open._id);
    expect((await get(other.token)).options[0]).to.not.have.property('count');
    expect((await get(owner.token)).options[0]).to.deep.include({ count: 1, names: ['John Doe'] });
    await call('PUT', '/polls/' + open._id + '/close');
    expectCode(await answer([open.options[0]._id], other.token, open._id), 'poll_closed');
    expect((await get(other.token)).options[0].count).to.equal(1);
  });

  it('Should accept the office files, and let the manager choose who sees them', async () => {
    const upload = (content, fields = {}) => {
      const body = new FormData();
      Object.entries({ name: 'File', category: 'misc', ...fields }).forEach(([key, value]) => body.append(key, value));
      body.append('file', new Blob([content]), 'file.bin');
      return call('POST', '/document/upload', body);
    };
    const word = zip(['[Content_Types].xml', 'word/document.xml']);
    expectCode(await upload(zip(['[Content_Types].xml', 'word/document.xml', 'word/vbaProject.bin'])), 'file_type');
    expectCode(await upload(zip(['x.txt'])), 'file_type');
    const { data: doc, status } = await upload(word, { readers: JSON.stringify([owner._id]) });
    expect(status, JSON.stringify(doc)).to.equal(200);
    expect(doc.filetype).to.equal('docx');
    const open = (token) => call('GET', '/document/' + doc._id + '/download', undefined, token);
    expect((await open(owner.token)).headers.get('content-disposition')).to.equal('attachment');
    expect((await open(other.token)).status).to.equal(404);
    expect((await call('GET', '/document/readers')).data.map(({ _id }) => _id)).to.have.members([owner._id, other._id]);
    expect((await upload(word, { readers: JSON.stringify([c.admin._id]) })).status).to.equal(400);
    expect((await call('PUT', '/document/' + doc._id, { name: 'Rules', category: 'misc', readers: null })).status).to.equal(200);
    expect((await open(other.token)).status).to.equal(200);
    expectCode(await call('GET', '/mail/document/' + doc._id), 'mail_type');
    // What the application created keeps its readers
    const { data: { documents: [letter] } } = await call('POST', '/letters', { subject: 'Hello {name}', text: 'About {place}', people: ['user:' + owner._id] });
    expect((await call('PUT', '/document/' + letter, { name: 'x', category: 'misc', readers: null })).status).to.equal(404);
    expect((await call('GET', '/document/' + letter)).data.name).to.equal('Hello John Doe - John Doe');
    expect((await call('GET', '/mail/document/' + letter)).data.selected).to.eql(['user:' + owner._id]);
  });

  it('Should keep the templates of the letters', async () => {
    const { data } = await call('POST', '/letters/template', { name: 'Mine', subject: 'S', text: 'T' });
    expect((await call('GET', '/letters')).data.templates.map(({ name }) => name)).to.eql(['Mine']);
    expect((await call('GET', '/letters')).data.models.length).to.be.greaterThan(5);
    expect((await call('DELETE', '/letters/template/' + data._id)).status).to.equal(200);
    expectCode(await call('POST', '/letters', { subject: 'S', text: 'T', people: [] }), 'mail_recipients');
  });
});
