import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';
import { createPDF } from '../pdf.js';
import { YEAR, createSCI } from '../sci.js';

describe('Letters', () => {
  let c, token, users, container, contact, documents, mail, seal;
  const kept = {};
  let emails = [];
  const realfetch = globalThis.fetch;
  const address = { street: '2 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };

  before(async () => {
    ({ default: container } = await import('../../container.js'));
    seal = await import('../../services/mail/seal.js');
    contact = container.get('externalcontact');
    documents = container.get('document');
    mail = container.get('mail');
    for (const [name, key] of [['sendDelivery', 'delivery'], ['sendDeliveryCode', 'code']]) {
      kept[name] = contact[name];
      contact[name] = async ({ email }, value) => {
        emails.push({ key, to: email, value });
        return {};
      };
    }
    Object.assign(kept, { renderPDF: documents.renderPDF, generatePDF: documents.generatePDF });
    documents.renderPDF = async (html) => createPDF(html.length);
    documents.generatePDF = async (condoid) => ({ _id: await documents.writeFile(condoid, createPDF('Generated')), filetype: 'pdf' });
    c = await createCondominium();
    token = c.admin.token;
    users = [await createUser(), await createUser()];
    for (const [index, user] of users.entries()) {
      await api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token, body: { type: 'user', user: { email: user.email } } });
      await context.db.collection('users').updateOne({ username: user.username }, { $set: { 'contact.address': address, sharing: [new ObjectId(c.condo._id)] } });
    }
  });
  after(() => {
    Object.assign(contact, { sendDelivery: kept.sendDelivery, sendDeliveryCode: kept.sendDeliveryCode });
    Object.assign(documents, { renderPDF: kept.renderPDF, generatePDF: kept.generatePDF });
  });
  beforeEach(() => {
    emails = [];
  });
  afterEach(() => {
    globalThis.fetch = realfetch;
  });

  const upload = async (base = c.base) => {
    const body = new FormData();
    body.append('name', 'Letter');
    body.append('category', 'contracts');
    body.append('file', new Blob([createPDF('Letter')], { type: 'application/pdf' }), 'letter.pdf');
    return (await api('POST', base + '/document/upload', { token, body })).data._id;
  };
  const key = (index) => 'user:' + users[index]._id;
  const send = (values, base = c.base) => api('POST', base + '/mail', { token, body: { kind: 'other', channel: 'tracked', method: 'electronic', recipients: [key(0)], ...values } });
  const get = async (batch, base = c.base) => (await api('GET', base + '/mail', { token })).data.mailings.filter((mailing) => mailing.batch === batch);
  const reach = async (batch, state) => {
    await waitFor(async () => (await get(batch)).every((mailing) => mailing.state === state), 'Not ' + state);
    return get(batch);
  };
  const link = async (method, path, value, body = undefined) => {
    const response = await fetch(context.baseUrl + '/delivery' + path, { method, headers: { 'Delivery-Token': value, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const isPDF = response.headers.get('content-type')?.includes('pdf');
    return { status: response.status, data: isPDF ? Buffer.from(await response.arrayBuffer()) : await response.json().catch(() => undefined) };
  };
  const deliver = async () => {
    const { status, data } = await send({ document: await upload() });
    expect(status, JSON.stringify(data)).to.equal(200);
    const [mailing] = await reach(data.batch, 'notified');
    return { batch: data.batch, mailing, access: emails.at(-1).value.token };
  };
  const getCode = async (access) => {
    expect((await link('POST', '/code', access)).status).to.equal(200);
    return emails.at(-1).value;
  };
  const readProof = async ({ _id, proofs }, type) => {
    const response = await fetch(context.baseUrl + c.base + '/mail/' + _id + '/proof/' + proofs.find((proof) => proof.type === type)._id, { headers: { Authorization: 'Bearer ' + token } });
    return Buffer.from(await response.arrayBuffer());
  };
  const expectCode = ({ status, data }, code) => {
    expect(status, JSON.stringify(data)).to.equal(422);
    expect(data.code).to.equal(code);
  };

  it('Should deliver a letter, and tell the sender only once it is accepted', async () => {
    const { batch, mailing, access } = await deliver();
    expect(emails.map(({ key, to }) => [key, to])).to.eql([['delivery', users[0].email]]);
    expect(mailing.number).to.match(/^S\d{8}-[0-9A-F]{12}$/);
    expect(mailing).not.to.have.any.keys('auth', 'code', 'file');
    const { data: before } = await link('GET', '', access);
    expect(before).to.include({ state: 'notified', readable: false, number: mailing.number });
    expect(JSON.stringify(before)).not.to.contain('My HOA').and.not.to.contain('Letter');
    expectCode(await link('GET', '/letter', access), 'link_invalid');

    const code = await getCode(access);
    expectCode(await link('POST', '/answer', access, { code: code === '000000' ? '000001' : '000000', accept: true }), 'delivery_code');
    const { status, data } = await link('POST', '/answer', access, { code, accept: true });
    expect(status).to.equal(200);
    expect(data).to.include({ state: 'received', sender: 'My HOA', readable: true, proof: true });
    expectCode(await link('POST', '/answer', access, { code, accept: false }), 'delivery_closed');
    expect((await link('GET', '/letter', access)).data.equals(createPDF('Letter'))).to.equal(true);
    expect((await link('GET', '/proof', access)).status).to.equal(200);

    const [done] = await get(batch);
    expect(done.events.map(({ state }) => state)).to.eql(['deposited', 'notified', 'received']);
    expect(done.events[2]).to.include({ identity: 'code' });
    expect(done.proofs.map(({ type }) => type)).to.eql(['deposit', 'reception']);
    for (const { type } of done.proofs) {
      expect(await seal.checkSeal(await readProof(done, type))).to.equal(true);
    }
    expectCode(await api('DELETE', c.base + '/document/' + done.document, { token }), 'document_sent');
  });

  it('Should record a refusal, and stop the attempts to guess the code', async () => {
    const first = await deliver();
    const code = await getCode(first.access);
    expect((await link('POST', '/answer', first.access, { code, accept: false })).data).to.include({ state: 'refused', readable: false, sender: 'My HOA' });
    expectCode(await link('GET', '/letter', first.access), 'link_invalid');
    const second = await deliver();
    const right = await getCode(second.access);
    const wrong = right === '123456' ? '123457' : '123456';
    for (let index = 0; index < 5; ++index) {
      expectCode(await link('POST', '/answer', second.access, { code: wrong, accept: true }), 'delivery_code');
    }
    expectCode(await link('POST', '/answer', second.access, { code: right, accept: true }), 'delivery_code');
    // Only one of two answers given together is kept
    const next = await getCode(second.access);
    const answers = await Promise.all([true, false].map((accept) => link('POST', '/answer', second.access, { code: next, accept })));
    expect(answers.map(({ status }) => status).sort()).to.eql([200, 422]);
    expect((await get(second.batch))[0].proofs).to.have.length(2);
  });

  it('Should refuse the links of somebody else', async () => {
    const { access, mailing } = await deliver();
    expectCode(await link('GET', '', access.slice(0, -1) + (access.endsWith('0') ? '1' : '0')), 'link_invalid');
    expectCode(await link('GET', '', new ObjectId() + access.slice(24)), 'link_invalid');
    expectCode(await link('GET', '', ''), 'link_invalid');
    expect((await api('GET', c.base + '/mail', { token: users[0].token })).status).to.equal(401);
    expect((await api('GET', c.base + '/mail/' + mailing._id + '/letter', { token: users[0].token })).status).to.equal(401);
  });

  it('Should remind the recipient, then end after fifteen days', async () => {
    const { batch, mailing, access } = await deliver();
    const day = (count) => new Date(Date.now() + count * 86400000).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
    expect(mailing.deadline).to.equal(day(15));
    const setDeadline = (deadline) => context.db.collection('mailings').updateOne({ _id: new ObjectId(mailing._id) }, { $set: { deadline } });
    await mail.runHourly();
    expect(emails).to.have.length(1);
    await setDeadline(day(3));
    await mail.runHourly();
    await mail.runHourly();
    expect(emails.map(({ value }) => value.reminder)).to.eql([false, true]);
    await setDeadline(day(0));
    await mail.runHourly();
    expect((await get(batch))[0].state).to.equal('notified');
    await setDeadline(day(-1));
    expectCode(await link('POST', '/code', access), 'delivery_closed');
    expect((await link('GET', '', access)).data.state).to.equal('unclaimed');
    await mail.runHourly();
    const [ended] = await get(batch);
    expect(ended.state).to.equal('unclaimed');
    expect(ended.proofs.map(({ type }) => type)).to.eql(['deposit', 'unclaimed']);
  });

  it('Should make later a proof which failed', async () => {
    const { renderPDF } = documents;
    documents.renderPDF = async () => {
      throw new Error('No browser');
    };
    const { batch, mailing } = await deliver();
    documents.renderPDF = renderPDF;
    expect(mailing.proofs).to.eql([]);
    await mail.runHourly();
    expect((await get(batch))[0].proofs).to.eql([]);
    await context.db.collection('mailings').updateOne({ _id: new ObjectId(mailing._id) }, { $set: { 'events.0.date': new Date(Date.now() - 600000) } });
    await mail.runHourly();
    expect((await get(batch))[0].proofs.map(({ type }) => type)).to.eql(['deposit']);
  });

  it('Should say when the law wants a registered letter, and respect how people want to be written to', async () => {
    const document = await upload();
    expectCode(await send({ document, kind: 'formalnotice' }), 'mail_notregistered');
    expect((await send({ document, kind: 'formalnotice', acknowledged: true })).status).to.equal(200);
    const choose = (values) => api('PUT', c.base + '/mail/choice', { token, body: { key: key(1), date: '2026-01-05', ...values } });
    expect((await choose({ paper: true })).status).to.equal(200);
    expectCode(await send({ document, recipients: [key(1)] }), 'mail_paper');
    expect((await send({ document, recipients: [key(1)], channel: 'manual', method: 'registered' })).status).to.equal(200);
    expect((await choose({ paper: false })).status).to.equal(200);
    expect((await choose({ key: 'user:unknown', paper: true })).status).to.equal(404);
    expectCode(await send({ document, recipients: [] }), 'mail_recipients');
    expectCode(await send({ document, recipients: [key(0), 'user:' + new ObjectId()] }), 'mail_recipients');
    expectCode(await send({ document, channel: 'maileva', method: 'registered' }), 'mail_channel');
    expect((await send({ document: new ObjectId() })).status).to.equal(404);
  });

  it('Should follow the letters sent by hand', async () => {
    const { data } = await send({ document: await upload(), channel: 'manual', method: 'registered', kind: 'formalnotice' });
    const [{ _id, state }] = await get(data.batch);
    expect(state).to.equal('prepared');
    const set = (body) => api('PUT', c.base + '/mail/' + _id + '/state', { token, body });
    expectCode(await set({ state: 'received', date: '2026-01-10' }), 'mail_state');
    expect((await set({ state: 'deposited', date: '2026-01-10', number: '1A 234', price: 7.5 })).status).to.equal(200);
    expectCode(await set({ state: 'received', date: '2026-01-09' }), 'mail_date');
    expectCode(await set({ state: 'received', date: '2999-01-01' }), 'mail_date');
    expect((await set({ state: 'received', date: '2026-01-12' })).status).to.equal(200);
    expectCode(await set({ state: 'refused', date: '2026-01-13' }), 'mail_state');
    const scan = new FormData();
    scan.append('file', new Blob([createPDF('Scan')], { type: 'application/pdf' }), 'scan.pdf');
    expect((await api('POST', c.base + '/mail/' + _id + '/proof', { token, body: scan })).status).to.equal(200);
    const [done] = await get(data.batch);
    expect(done).to.include({ state: 'received', number: '1A 234', price: 7.5 });
    expect(done.proofs).to.have.length(1);
    expectCode(await api('PUT', c.base + '/mail/' + _id + '/cancel', { token }), 'mail_state');
  });

  it('Should send each co-owner their own convening letter, and propose the opponents for the minutes', async () => {
    const { data: assembly } = await api('POST', c.base + '/meeting/assembly', { token, body: { label: 'Yearly', type: 'ordinary', date: '2030-06-01T12:00:00Z', place: 'Town hall' } });
    const url = c.base + '/meeting/assembly/' + assembly._id;
    const { data: { _id: item } } = await api('POST', url + '/agenda/create', { token, body: { level: 0, label: 'Item', description: 'D', majority: 'simple', state: 'opened' } });
    await api('PUT', url + '/state', { token, body: { state: 'published' } });
    const { data: { convocation } } = await api('POST', url + '/convocation', { token });
    const { data: options } = await api('GET', c.base + '/mail/document/' + convocation, { token });
    expect(options).to.include({ kind: 'convocation', fixed: true });
    expect(options.selected).to.have.members([key(0), key(1)]);
    const owners = [];
    const { generatePDF } = documents;
    documents.generatePDF = (condoid, name, parameters) => {
      owners.push([name, String(parameters.owner)]);
      return generatePDF(condoid);
    };
    const { data } = await send({ document: convocation, kind: 'convocation', channel: 'manual', method: 'hand', recipients: options.selected });
    await mail.running;
    documents.generatePDF = generatePDF;
    expect(owners).to.have.deep.members(users.map(({ _id }) => ['convocationletter', _id]));
    expect((await api('GET', c.base + '/mail/' + (await get(data.batch))[0]._id + '/letter', { token })).status).to.equal(200);

    await api('PUT', url + '/state', { token, body: { state: 'opened' } });
    const { data: opened } = await api('GET', url, { token });
    const code = opened.participants.find(({ owner }) => owner === users[0]._id).code;
    await api('POST', url + '/participant/' + code + '/vote/' + item, { token, body: { vote: 'voted' } });
    await api('PUT', url + '/state', { token, body: { state: 'closed' } });
    const { data: { minutes } } = await api('POST', url + '/minutes', { token, body: {} });
    // The first one agreed, the other one was absent
    expect((await api('GET', c.base + '/mail/document/' + minutes, { token })).data.selected).to.eql([key(1)]);
  });

  it('Should use the account of the organisation with a provider, and never send twice', async () => {
    let posts = 0;
    let mode = 'ok';
    let letter = { _id: 'L1', price: { total: 7.2 }, events: [] };
    globalThis.fetch = async (url, options) => {
      if (!String(url).startsWith('https://')) {
        return realfetch(url, options);
      }
      if (options.method === 'POST') {
        posts++;
        if (mode === 'lost') {
          throw new Error('timeout');
        }
      }
      if (String(url).includes('amazonaws')) {
        return new Response(createPDF('Receipt'));
      }
      return mode === 'refused' ? new Response(JSON.stringify({ error: { message: 'Malformed api key' } }), { status: 401 }) : new Response(JSON.stringify(letter));
    };
    const url = '/hoa/' + c.hoa._id + '/mail';
    mode = 'refused';
    const bad = await api('PUT', url + '/mysendingbox', { token, body: { key: 'test_bad' } });
    expectCode(bad, 'mail_provider');
    expect(bad.data.details.reason).to.equal('Malformed api key');
    mode = 'ok';
    expect((await api('PUT', url + '/mysendingbox', { token, body: { key: 'test_good' } })).data).to.include({ test: true });
    expect((await api('PUT', url + '/unknown', { token, body: {} })).status).to.equal(404);
    const { data: connections } = await api('GET', url, { token });
    expect(JSON.stringify(connections)).not.to.contain('test_good');
    expect(JSON.stringify(await context.db.collection('mailconnections').find().toArray())).not.to.contain('test_good');

    const values = { document: await upload(), channel: 'mysendingbox', method: 'registered', kind: 'formalnotice' };
    const { data } = await send(values);
    expect((await reach(data.batch, 'deposited'))[0]).to.include({ price: 7.2, test: true, reference: 'L1' });
    letter = { ...letter, tracking_number: '1A', delivery_proof: { url: 'https://s3.amazonaws.com/a.pdf' }, events: [{ name: 'letter.distributed', created_at: new Date() }] };
    const { data: refreshed } = await api('PUT', c.base + '/mail/' + (await get(data.batch))[0]._id + '/refresh', { token });
    expect(refreshed).to.include({ state: 'received', number: '1A' });
    expect(refreshed.proofs.map(({ type }) => type)).to.eql(['reception']);

    mode = 'lost';
    posts = 0;
    const { data: lost } = await send(values);
    expect((await reach(lost.batch, 'failed'))[0].error).to.equal('mail_uncertain');
    await mail.runHourly();
    expect(posts).to.equal(1);
    mode = 'ok';
    letter = { _id: 'L2', events: [] };
    expect((await api('PUT', c.base + '/mail/' + (await get(lost.batch))[0]._id + '/retry', { token, body: {} })).status).to.equal(200);
    await reach(lost.batch, 'deposited');
    expect((await api('DELETE', url + '/mysendingbox', { token })).status).to.equal(200);
    expectCode(await send(values), 'mail_channel');
  });

  it('Should ask for the agreement of a tenant, only for a real registered letter', async () => {
    const s = await createSCI();
    const tenants = [{ firstname: 'Tina', lastname: 'Tenant', email: 'tina@example.com' }];
    await s.f('POST', '/lease', { property: s.property._id, type: 'empty', tenants, startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 500 });
    const condo = await context.db.collection('condominiums').findOne({ _id: new ObjectId(s.condo._id) });
    const tenant = (await mail.getPeople(condo)).find(({ group }) => group === 'tenant');
    expect(tenant).to.include({ name: 'Tina Tenant', email: 'tina@example.com' });
    const check = (channel) => () => mail.checkRecipient(tenant, { channel, method: 'electronic' });
    expect(check('ar24')).to.throw().with.property('code', 'mail_consent');
    expect(check('tracked')).not.to.throw();
    tenant.consent = true;
    expect(check('ar24')).not.to.throw();
  });

  it('Should give a user the letters they received, and forget the old ones', async () => {
    const { mailing } = await deliver();
    const { data } = await api('GET', '/user/export', { token: users[0].token });
    expect(JSON.stringify(data)).to.contain(mailing.number);
    await context.db.collection('mailings').updateOne({ _id: new ObjectId(mailing._id) }, { $set: { created: new Date('2015-01-01') } });
    expect((await container.get('privacy').applyRetention()).letters).to.equal(1);
    expect(await context.db.collection('mailings').countDocuments({ _id: new ObjectId(mailing._id) })).to.equal(0);
  });
});
