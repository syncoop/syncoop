import { expect } from 'chai';
import { generateKeyPairSync, verify } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium } from '../helpers.js';
import { createPDF } from '../pdf.js';
import { context } from '../setup.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const people = [{ firstname: 'Zoë', lastname: 'Martin', email: 'family@test.com' }, { firstname: 'Jean', lastname: 'Martin', email: 'family@test.com' }];

describe('Signatures with DocuSign', () => {
  let c, token, providers, signature, envelope, sent;
  let agreed = false;

  before(async () => {
    const { default: container } = await import('../../container.js');
    signature = container.get('signature');
    c = await createCondominium();
    token = c.admin.token;
    providers = useProviders((url, { method = 'GET', body, headers }) => {
      if (url === 'https://account-d.docusign.com/oauth/token') {
        const [head, claims, sign] = body.get('assertion').split('.');
        expect(verify('RSA-SHA256', Buffer.from(head + '.' + claims), publicKey, Buffer.from(sign, 'base64url'))).to.equal(true);
        expect(JSON.parse(Buffer.from(claims, 'base64url'))).to.include({ iss: 'app', sub: 'me', aud: 'account-d.docusign.com', scope: 'signature impersonation' });
        return agreed ? { body: { access_token: 'T', expires_in: 3600 } } : { status: 400, body: { error: 'consent_required' } };
      }
      expect(headers.Authorization).to.equal('Bearer T');
      if (url.endsWith('/oauth/userinfo')) {
        return { body: { accounts: [{ account_id: 'other', base_uri: 'https://eu.docusign.net' }, { account_id: 'mine', is_default: true, base_uri: 'https://demo.docusign.net' }] } };
      }
      const path = url.replace('https://demo.docusign.net/restapi/v2.1/accounts/mine', '');
      if (method === 'POST' && path === '/envelopes') {
        sent = JSON.parse(body);
        envelope = { status: 'sent', recipients: { signers: sent.recipients.signers.map(({ email }) => ({ email, status: 'sent' })) } };
        return { status: 201, body: { envelopeId: 'E' } };
      }
      if (path.startsWith('/envelopes/E/documents/')) {
        return { body: createPDF('Signed by DocuSign') };
      }
      if (method === 'PUT') {
        if (envelope.status !== 'sent') {
          return { status: 400, body: { errorCode: 'ENDED', message: 'Ended' } };
        }
        envelope.status = 'voided';
      }
      return { body: envelope };
    });
  });
  after(() => providers.stop());

  const connect = (values = {}) => api('PUT', '/hoa/' + c.hoa._id + '/signature/docusign', { token, body: { client: 'app', user: 'me', pem: privateKey, test: true, ...values } });
  const ask = async () => {
    const body = new FormData();
    body.append('name', 'Contract');
    body.append('category', 'contracts');
    body.append('file', new Blob([createPDF('Contract')], { type: 'application/pdf' }), 'contract.pdf');
    const document = (await api('POST', c.base + '/document/upload', { token, body })).data._id;
    return api('POST', c.base + '/signatures', { token, body: { channel: 'docusign', signers: people, document } });
  };
  const get = async ({ _id }) => (await api('GET', c.base + '/signatures', { token })).data.requests.find((item) => item._id === _id);
  const check = async ({ _id }) => {
    await context.db.collection('signatures').updateOne({ _id: new ObjectId(_id) }, { $set: { checked: new Date(0) } });
    await signature.runHourly();
  };
  const countStatus = () => providers.calls.filter(({ url }) => url.includes('include=recipients')).length;

  it('Should ask for the agreement of the user, once', async () => {
    expectCode(await connect({ pem: 'x' }), 'signature_key');
    const refused = await connect();
    expectCode(refused, 'signature_consent');
    expect(refused.data.details.reason).to.match(/^https:\/\/account-d\.docusign\.com\/oauth\/auth\?.*client_id=app&redirect_uri=http/);
    agreed = true;
    expect((await connect()).data).to.deep.include({ saved: true, test: true });
  }).timeout(20000);

  it('Should send, and not ask for the state too often', async () => {
    const { status, data: request } = await ask();
    expect(status, JSON.stringify(request)).to.equal(200);
    expect(sent).to.deep.include({ status: 'sent', emailSubject: 'Contract' });
    expect(Number(sent.notification.expirations.expireAfter)).to.be.above(1);
    const [first, second] = sent.recipients.signers.map(({ tabs }) => tabs.signHereTabs[0]);
    expect(first.pageNumber).to.equal('2');
    expect(Number(second.yPosition)).to.be.above(Number(first.yPosition));
    const refresh = () => api('PUT', c.base + '/signatures/' + request._id + '/refresh', { token });
    const before = countStatus();
    await refresh();
    await refresh();
    expect(countStatus() - before).to.equal(1);
    Object.assign(envelope.recipients.signers[0], { status: 'completed' });
    await check(request);
    expect((await get(request)).signers.map(({ state }) => state)).to.eql(['signed', 'waiting']);
    Object.assign(envelope.recipients.signers[1], { status: 'completed' });
    envelope.status = 'completed';
    await check(request);
    expect(await get(request)).to.include({ state: 'signed', record: true });
    // One connection for all of it
    expect(providers.calls.filter(({ url }) => url.endsWith('/oauth/token')).length).to.be.below(5);
  }).timeout(20000);

  it('Should tell the refusals and the late ones, and cancel', async () => {
    const { data: refused } = await ask();
    Object.assign(envelope.recipients.signers[1], { status: 'declined', declinedReason: 'Not me' });
    envelope.status = 'declined';
    await check(refused);
    expect((await get(refused)).signers[1]).to.include({ state: 'refused', reason: 'Not me' });
    const { data: late } = await ask();
    Object.assign(envelope, { status: 'voided', voidedReason: 'Envelope has expired.' });
    await check(late);
    expect((await get(late)).state).to.equal('expired');
    const { data: canceled } = await ask();
    expect((await api('PUT', c.base + '/signatures/' + canceled._id + '/cancel', { token })).status).to.equal(200);
    expect(envelope.status).to.equal('voided');
    expect((await get(canceled)).state).to.equal('canceled');
  }).timeout(20000);
});
