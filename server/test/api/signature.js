import { expect } from 'chai';
import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument } from '@cantoo/pdf-lib';
import { ObjectId } from 'mongodb';
import { extractText } from 'unpdf';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { createPDF } from '../pdf.js';

/** What the browser sends. */
function draw(width = 500, lines = true) {
  const canvas = createCanvas(width, 200);
  const pen = canvas.getContext('2d');
  if (lines) {
    pen.lineWidth = 3;
    pen.moveTo(40, 150);
    pen.lineTo(180, 40);
    pen.lineTo(300, 160);
    pen.stroke();
  }
  return 'data:image/png;base64,' + canvas.toBuffer('image/png').toString('base64');
}

describe('Electronic signatures', () => {
  let c, token, member, container, contact, documents, seal, signature;
  const kept = {};
  let emails = [];
  const realfetch = globalThis.fetch;
  const image = draw();

  before(async () => {
    ({ default: container } = await import('../../container.js'));
    seal = await import('../../services/mail/seal.js');
    contact = container.get('externalcontact');
    documents = container.get('document');
    signature = container.get('signature');
    for (const [name, key] of [['sendSignature', 'signature'], ['sendSignatureCode', 'code']]) {
      kept[name] = contact[name];
      contact[name] = async ({ email }, value) => {
        emails.push({ key, to: email, value });
        return {};
      };
    }
    kept.generatePDF = documents.generatePDF;
    documents.generatePDF = async (condoid) => ({ _id: await documents.writeFile(condoid, createPDF('Generated')), filetype: 'pdf' });
    c = await createCondominium();
    token = c.admin.token;
    member = await createUser();
    for (const estate of c.estates) {
      await api('POST', c.base + '/estate/' + estate._id + '/owner', { token, body: { type: 'user', user: { email: estate === c.estates[0] ? member.email : c.admin.email } } });
    }
  });
  after(() => {
    Object.assign(contact, { sendSignature: kept.sendSignature, sendSignatureCode: kept.sendSignatureCode });
    documents.generatePDF = kept.generatePDF;
  });
  beforeEach(() => {
    emails = [];
  });
  afterEach(() => {
    globalThis.fetch = realfetch;
  });

  const upload = async (content = createPDF('Contract')) => {
    const body = new FormData();
    body.append('name', 'Contract');
    body.append('category', 'contracts');
    body.append('file', new Blob([content], { type: 'application/pdf' }), 'contract.pdf');
    return (await api('POST', c.base + '/document/upload', { token, body })).data._id;
  };
  const people = [{ role: 'Buyer', firstname: 'Zoë', lastname: 'Łukasz', email: 'zoe@test.com' }, { firstname: 'Paul', lastname: 'Martin', email: 'paul@test.com' }];
  const ask = (values) => api('POST', c.base + '/signatures', { token, body: { channel: 'own', signers: people, ...values } });
  const start = async () => {
    const { status, data } = await ask({ document: await upload() });
    expect(status, JSON.stringify(data)).to.equal(200);
    return data;
  };
  const get = async ({ _id, document }) => (await api('GET', c.base + '/signatures?document=' + document, { token })).data.requests.find((request) => request._id === _id);
  const link = async (method, path, value, body = undefined) => {
    const response = await fetch(context.baseUrl + '/sign' + path, { method, headers: { 'Signature-Token': value, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const isPDF = response.headers.get('content-type')?.includes('pdf');
    return { status: response.status, data: isPDF ? Buffer.from(await response.arrayBuffer()) : await response.json().catch(() => undefined) };
  };
  const getCode = async (access) => {
    expect((await link('POST', '/code', access)).status).to.equal(200);
    return emails.at(-1).value;
  };
  const read = async (path) => Buffer.from(await (await fetch(context.baseUrl + c.base + path, { headers: { Authorization: 'Bearer ' + token } })).arrayBuffer());
  const getText = async (content) => (await extractText(new Uint8Array(content), { mergePages: true })).text;
  const expectCode = ({ status, data }, code) => {
    expect(status, JSON.stringify(data)).to.equal(422);
    expect(data.code).to.equal(code);
  };

  it('Should sign a document on a device and with a link, then seal it', async () => {
    const request = await start();
    expect(request).to.include({ state: 'waiting', channel: 'own', late: false });
    expect(request).not.to.have.any.keys('codes', 'file');
    expect(emails.map(({ key, to }) => [key, to])).to.eql([['signature', 'zoe@test.com'], ['signature', 'paul@test.com']]);
    const access = emails[1].value.token;
    expectCode(await ask({ document: request.document }), 'document_signing');
    expectCode(await api('DELETE', c.base + '/document/' + request.document, { token }), 'document_signing');

    const path = c.base + '/signatures/' + request._id + '/signer/' + request.signers[0].key;
    expectCode(await api('POST', path, { token, body: { image, agreed: false } }), 'signature_agreed');
    for (const wrong of [undefined, draw(500, false), draw(2000), 'data:image/png;base64,AAAA']) {
      expectCode(await api('POST', path, { token, body: { image: wrong, agreed: true } }), 'signature_image');
    }
    expect((await api('POST', path, { token: member.token, body: { image, agreed: true } })).status).to.equal(401);
    const first = await api('POST', path, { token, body: { image, agreed: true } });
    expect(first.data.signers[0]).to.include({ state: 'signed', method: 'device', witness: 'John Doe' }).and.not.have.any.keys('image');
    expectCode(await api('POST', path, { token, body: { image, agreed: true } }), 'signature_closed');

    const { data: before } = await link('GET', '', access);
    expect(before).to.deep.include({ name: 'Contract', sender: 'My HOA', state: 'waiting', readable: true });
    expect(JSON.stringify(before)).not.to.contain('zoe@test.com');
    expect((await link('GET', '/document', access)).data.equals(createPDF('Contract'))).to.equal(true);
    const code = await getCode(access);
    expectCode(await link('POST', '', access, { image, agreed: true, code: code === '000000' ? '000001' : '000000' }), 'delivery_code');
    const { status, data } = await link('POST', '', access, { image, agreed: true, code });
    expect(status, JSON.stringify(data)).to.equal(200);
    expect(data).to.include({ state: 'signed', readable: true });
    expect(emails.filter(({ value }) => value.kind === 'done')).to.have.length(2);

    const signed = await read('/document/' + request.document + '/download');
    expect(await seal.checkSeal(signed)).to.equal(true);
    expect((await link('GET', '/document', access)).data.equals(signed)).to.equal(true);
    const text = await getText(signed);
    expect(text).to.contain('Contract').and.contain('Zoë Lukasz').and.contain('Paul Martin').and.contain('John Doe').and.contain('paul@test.com').and.contain(request.hash.slice(0, 20));
    expect((await PDFDocument.load(signed)).getPageCount()).to.equal(2);
    expect((await read('/signatures/' + request._id + '/original')).equals(createPDF('Contract'))).to.equal(true);
    // The drawings are only in the document
    expect(JSON.stringify(await context.db.collection('signatures').findOne({ hash: request.hash, state: 'signed' }))).not.to.contain('"image"');
    expect((await get(request)).state).to.equal('signed');
    expectCode(await ask({ document: request.document }), 'document_signing');
    expectCode(await api('DELETE', c.base + '/document/' + request.document, { token }), 'document_signing');
    // A document with a signature is not signed again
    expectCode(await ask({ document: await upload(signed) }), 'signature_signed');
  });

  it('Should make one document when the last two people sign together', async () => {
    const request = await start();
    const results = await Promise.all(request.signers.map(({ key }) => api('POST', c.base + '/signatures/' + request._id + '/signer/' + key, { token, body: { image, agreed: true } })));
    expect(results.map(({ status }) => status)).to.eql([200, 200]);
    expect((await get(request)).state).to.equal('signed');
    expect((await PDFDocument.load(await read('/document/' + request.document + '/download'))).getPageCount()).to.equal(2);
  });

  it('Should refuse, cancel and end a request', async () => {
    const refused = await start();
    const access = emails[0].value.token;
    expectCode(await link('GET', '', access.slice(0, -1) + (access.endsWith('0') ? '1' : '0')), 'link_invalid');
    expect((await link('POST', '/refusal', access, { code: await getCode(access), reason: 'Wrong price' })).data).to.deep.include({ state: 'refused' });
    expect((await get(refused)).signers[0]).to.include({ state: 'refused', reason: 'Wrong price' });
    expectCode(await link('POST', '/code', emails[1].value.token), 'signature_closed');
    // It can start again
    const { data: again } = await ask({ document: refused.document });
    expect((await api('PUT', c.base + '/signatures/' + again._id + '/cancel', { token })).status).to.equal(200);
    expectCode(await api('PUT', c.base + '/signatures/' + again._id + '/cancel', { token }), 'signature_state');
    expectCode(await link('GET', '', emails.at(-1).value.token), 'link_invalid');

    const late = await start();
    emails = [];
    const change = (deadline) => context.db.collection('signatures').updateOne({ hash: late.hash, state: 'waiting', name: 'Contract' }, { $set: { deadline } });
    await change(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));
    await signature.runHourly();
    await signature.runHourly();
    expect(emails.map(({ value }) => value.kind)).to.eql(['reminder', 'reminder']);
    await change('2020-01-01');
    await signature.runHourly();
    expect((await get(late)).state).to.equal('expired');
  });

  it('Should make the signed document later when the time stamp is not available', async () => {
    const request = await start();
    const modules = container.get('module');
    const getFirst = modules.getFirst;
    modules.getFirst = async () => { throw new Error('No answer'); };
    try {
      for (const { key } of request.signers) {
        expect((await api('POST', c.base + '/signatures/' + request._id + '/signer/' + key, { token, body: { image, agreed: true } })).status).to.equal(200);
      }
    } finally {
      modules.getFirst = getFirst;
    }
    expect((await get(request)).state).to.equal('completing');
    await context.db.collection('signatures').updateOne({ state: 'completing' }, { $set: { claimed: new Date(0) } });
    await signature.runHourly();
    expect((await get(request)).state).to.equal('signed');
  });

  it('Should sign with a provider', async () => {
    const calls = [];
    let status = 'ongoing';
    globalThis.fetch = async (url, options) => {
      const address = String(url);
      if (!address.includes('yousign.app')) {
        return realfetch(url, options);
      }
      const path = address.replace(/^https:\/\/api(-sandbox)?\.yousign\.app\/v3/, '');
      calls.push({ path, method: options.method, body: options.body });
      expect(options.headers.Authorization).to.equal('Bearer secret');
      if (path.includes('/documents/download')) {
        return new Response(createPDF('Signed by the provider'));
      }
      const signers = people.map((_, index) => ({ id: 's' + index }));
      const answer = path.endsWith('/documents') ? { id: 'doc' } : path.includes('/signers/') ? { status: status === 'done' ? 'signed' : 'notified', info: { email: people[Number(path.at(-1))].email } } : { id: 'ref', status, signers };
      return Response.json(answer);
    };
    const connect = await api('PUT', '/hoa/' + c.hoa._id + '/signature/yousign', { token, body: { key: 'secret', test: true } });
    expect(connect.data, JSON.stringify(connect.data)).to.include({ saved: true, test: true });
    const document = await upload();
    expect((await api('GET', c.base + '/signatures/document/' + document, { token })).data.channels.map(({ channel }) => channel)).to.eql(['own', 'yousign']);
    expectCode(await ask({ document, channel: 'yousign', signers: [{ firstname: 'Zoë' }] }), 'signature_people');
    calls.length = 0;
    const { status: code, data: request } = await ask({ document, channel: 'yousign' });
    expect(code, JSON.stringify(request)).to.equal(200);
    expect(request).to.include({ state: 'waiting', test: true });
    expect(calls.map(({ method, path }) => method + ' ' + path)).to.eql(['POST /signature_requests', 'POST /signature_requests/ref/documents', 'POST /signature_requests/ref/signers', 'POST /signature_requests/ref/signers', 'POST /signature_requests/ref/activate']);
    const fields = calls.slice(2, 4).map(({ body }) => JSON.parse(body).fields[0]);
    expect(fields[0]).to.include({ type: 'signature', document_id: 'doc', page: 2 });
    expect(JSON.parse(calls[0].body).expiration_date).to.match(/^\d{4}-\d{2}-\d{2}$/);
    expect(fields[1].y).to.be.greaterThan(fields[0].y + fields[0].height);
    expect((await api('PUT', c.base + '/signatures/' + request._id + '/refresh', { token })).data.state).to.equal('waiting');
    expectCode(await api('POST', c.base + '/signatures/' + request._id + '/signer/' + request.signers[0].key, { token, body: { image, agreed: true } }), 'signature_closed');
    status = 'done';
    await context.db.collection('signatures').updateOne({ reference: 'ref' }, { $set: { checked: new Date(0) } });
    await signature.runHourly();
    const done = await get(request);
    expect(done.state).to.equal('signed');
    expect(done.signers.map(({ state, method }) => [state, method])).to.eql([['signed', 'provider'], ['signed', 'provider']]);
    // Nothing is really signed with a test account
    expect(await getText(await read('/document/' + document + '/download'))).to.contain('Contract');

    const account = '/hoa/' + c.hoa._id + '/signature/yousign';
    await api('PUT', account, { token, body: { key: 'secret', test: false } });
    status = 'ongoing';
    const { data: real } = await ask({ document, channel: 'yousign' });
    expect(real).to.include({ state: 'waiting' }).and.not.have.any.keys('test');
    status = 'done';
    calls.length = 0;
    await Promise.all([1, 2, 3].map(() => api('PUT', c.base + '/signatures/' + real._id + '/refresh', { token })));
    expect(calls.filter(({ path }) => path.includes('/documents/download'))).to.have.length(1);
    expect(await getText(await read('/document/' + document + '/download'))).to.contain('Signed by the provider');
    expectCode(await ask({ document }), 'document_signing');

    // Without the account, a request is not stuck
    status = 'ongoing';
    const lost = (await ask({ document: await upload(), channel: 'yousign' })).data;
    const late = (await ask({ document: await upload(), channel: 'yousign' })).data;
    await api('DELETE', account, { token });
    expect((await api('PUT', c.base + '/signatures/' + lost._id + '/cancel', { token })).status).to.equal(200);
    expect(await get(lost)).to.include({ state: 'canceled', error: 'signature_untold' });
    await context.db.collection('signatures').updateOne({ _id: new ObjectId(late._id) }, { $set: { deadline: '2020-01-01', checked: new Date(0) } });
    await signature.runHourly();
    expect((await get(late)).state).to.equal('expired');
    await api('PUT', account, { token, body: { key: 'secret', test: true } });
  });

  it('Should go on after a stop, and end what cannot be read anymore', async () => {
    const stop = (request, values) => context.db.collection('signatures').updateOne({ _id: new ObjectId(request._id) }, { $set: values });
    const request = await start();
    const path = c.base + '/signatures/' + request._id + '/signer/';
    await api('POST', path + request.signers[0].key, { token, body: { image, agreed: true } });
    const { signers: [{ image: drawing }] } = await context.db.collection('signatures').findOne({ _id: new ObjectId(request._id) });
    // The server stopped just after the last signature
    await stop(request, { 'signers.1.state': 'signed', 'signers.1.date': new Date(), 'signers.1.method': 'device', 'signers.1.image': drawing, deadline: '2020-01-01' });
    const refused = await start();
    await stop(refused, { 'signers.0.state': 'refused' });
    const lost = await start();
    await stop(lost, { state: 'completing', claimed: new Date(0), 'signers.0.image': 'x', 'signers.1.image': 'x' });
    await signature.runHourly();
    expect((await get(request)).state).to.equal('signed');
    expect((await get(refused)).state).to.equal('refused');
    expect(await get(lost)).to.include({ state: 'failed', error: 'signature_unreadable' });
    expect((await ask({ document: lost.document })).status).to.equal(200);
  });

  it('Should tell when the provider refuses', async () => {
    globalThis.fetch = async (url, options) => (String(url).includes('yousign.app') ? Response.json({ detail: 'No credit' }, { status: 403 }) : realfetch(url, options));
    const document = await upload();
    expectCode(await ask({ document, channel: 'yousign' }), 'mail_provider');
    const [request] = (await api('GET', c.base + '/signatures?document=' + document, { token })).data.requests;
    expect(request).to.include({ state: 'failed', reason: 'No credit' });
    expect((await ask({ document })).status).to.equal(200);
  });

  describe('Assembly', () => {
    let path, sheet;
    const change = (state) => api('PUT', path + '/state', { token, body: { state } });
    const getSheet = async () => (await api('GET', path + '/sheet', { token })).data;

    before(async () => {
      const { data } = await api('POST', c.base + '/meeting/assembly', { token, body: { label: 'Assembly', type: 'ordinary', date: new Date().toISOString(), place: 'Hall' } });
      path = c.base + '/meeting/assembly/' + data._id;
      sheet = path + '/sheet';
      await api('POST', path + '/agenda/create', { token, body: { level: 0, label: 'Item', description: 'Item', majority: 'simple', state: 'opened' } });
      await change('published');
    });

    it('Should sign the attendance sheet on a screen, or on paper, but not both', async () => {
      expect((await api('POST', path + '/attendancesheet', { token })).status).to.equal(200);
      expectCode(await api('PUT', sheet, { token, body: { electronic: true } }), 'sheet_paper');
      const { attendancesheet } = (await api('GET', path, { token })).data;
      await api('DELETE', c.base + '/document/' + attendancesheet, { token });
      expect((await api('PUT', sheet, { token, body: { electronic: true } })).status).to.equal(200);
      expectCode(await api('POST', path + '/attendancesheet', { token }), 'sheet_electronic');

      // Nobody signs from home before the assembly
      expectCode(await api('POST', sheet + '/own', { token: member.token, body: { image } }), 'sheet_later');
      await change('opened');
      const { data } = await api('POST', sheet + '/own', { token: member.token, body: { image } });
      expect(data).to.eql({ signed: true });
      expectCode(await api('POST', sheet + '/own', { token: member.token, body: { image } }), 'sheet_already');
      expectCode(await api('PUT', sheet, { token, body: { electronic: false } }), 'sheet_signed');
      expect((await api('GET', sheet, { token: member.token })).status).to.equal(401);
      await api('PUT', sheet, { token, body: { electronic: true } });
      expectCode(await api('POST', sheet + '/own', { token: member.token, body: { image } }), 'sheet_already');
      // They did not sign for those they represent since then
      const { data: { participants } } = await api('GET', path, { token });
      const { code: absent } = participants.find(({ owner }) => owner === c.admin._id);
      const setAttendance = (body) => api('POST', path + '/participant/' + absent + '/attendance', { token, body });
      expect((await setAttendance({ type: 'user', user: { email: member.email } })).status).to.equal(200);
      expect((await getSheet()).people.map(({ person, signature: found }) => [person, !!found])).to.eql([[member._id, false]]);
      expect((await api('POST', sheet + '/own', { token: member.token, body: { image } })).status).to.equal(200);
      await setAttendance({ type: 'absent' });
      const { people: list } = await getSheet();
      const own = list.find(({ person }) => person === member._id);
      expect(own).to.include({ attends: true, votes: 400 });
      expect(own.signature).to.include({ method: 'session' }).and.not.have.any.keys('image');
      const other = list.find(({ person }) => person === c.admin._id);
      expect(other.attends).to.equal(false);
      expect((await api('POST', sheet + '/sign', { token, body: { person: other.person, image } })).status).to.equal(200);
      expect((await api('DELETE', sheet + '/' + other.person, { token })).status).to.equal(200);
      expect((await api('POST', sheet + '/sign', { token, body: { person: other.person, image } })).status).to.equal(200);

      expectCode(await api('POST', sheet + '/finish', { token, body: { name: 'John Doe', image } }), 'sheet_opened');
      const { data: assembly } = await api('GET', path, { token });
      for (const { code } of assembly.participants) {
        await api('POST', path + '/participant/' + code + '/vote/' + assembly.agenda[0]._id, { token, body: { vote: 'voted' } });
      }
      await change('closed');
      expectCode(await api('POST', sheet + '/finish', { token, body: { name: '', image } }), 'sheet_president');
      const finished = await api('POST', sheet + '/finish', { token, body: { name: 'John Doe', image } });
      expect(finished.status, JSON.stringify(finished.data)).to.equal(200);
      expect(await seal.checkSeal(await read('/document/' + finished.data.attendancesheet + '/download'))).to.equal(true);
      expect((await api('GET', sheet + '?images=true', { token })).data.president.image).to.match(/^data:image\/png;base64,.{50}/);
      expectCode(await api('POST', sheet + '/sign', { token, body: { person: other.person, image } }), 'sheet_closed');
      expectCode(await api('GET', c.base + '/signatures/document/' + finished.data.attendancesheet, { token }), 'signature_document');
    });

    it('Should propose the names of the bureau, then those who sign the minutes', async () => {
      const { data } = await api('GET', path + '/names', { token });
      expect(data).to.eql({ names: [{ name: 'John Doe', group: 'present' }], managers: ['John Doe'] });
      const { data: { minutes } } = await api('POST', path + '/minutes', { token, body: { president: 'John Doe', secretary: 'Someone Else', scrutineers: '', electronic: true } });
      expect((await api('GET', path, { token })).data.electronic).to.equal(true);
      const { data: options } = await api('GET', c.base + '/signatures/document/' + minutes, { token });
      expect(options.signers.map(({ role, firstname, lastname }) => [role, firstname, lastname])).to.eql([['president', 'John', 'Doe'], ['secretary', 'Someone', 'Else']]);
      expect(options.signers[0].email).to.match(/@test\.com$/);
    });
  });
});
