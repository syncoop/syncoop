import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium } from '../helpers.js';
import { createPDF } from '../pdf.js';
import { context } from '../setup.js';

const people = [{ firstname: 'Zoë', lastname: "D'Arc", email: 'zoe@test.com' }, { firstname: 'Jean', lastname: 'Dupont', email: 'jean@test.com' }];

describe('Signatures with Docage', () => {
  let c, token, providers, signature;
  let organization = 0;
  let proof = true;
  let transaction;
  const PDF = { body: createPDF('Signed by Docage') };

  before(async () => {
    const { default: container } = await import('../../container.js');
    signature = container.get('signature');
    c = await createCondominium();
    token = c.admin.token;
    providers = useProviders((url, { method = 'GET', headers, body }) => {
      expect(headers.Authorization).to.equal('Basic ' + Buffer.from('me@test.com:secret').toString('base64'));
      const path = url.replace('https://api.docage.com', '');
      if (path === '/Organizations') {
        return { body: [{ Id: 'O', OrganizationStatus: organization }] };
      }
      if (path === '/Organizations/O') {
        return { body: { Id: 'O', OrganizationStatus: organization } };
      }
      if (path.startsWith('/Transactions/CreateFull')) {
        const { TransactionMembers: members } = JSON.parse(body.get('Transaction'));
        transaction = { Id: 'T', ParentOrganizationId: 'O', GlobalStatus: 0, TransactionFiles: [{ Id: 'F' }], TransactionMembers: members.map((_, index) => ({ Email: JSON.parse(body.get('Signer' + index)).Email, SignatureStatus: 0 })) };
        return { body: transaction };
      }
      if (path === '/Transactions/T') {
        transaction = method === 'DELETE' ? null : transaction;
        return { body: transaction };
      }
      if (path.startsWith('/Transactions/LaunchTransaction')) {
        transaction.GlobalStatus = 2;
      }
      if (path.startsWith('/Transactions/DownloadProofFile')) {
        return proof ? PDF : { status: 400, body: 'Not ready' };
      }
      return path.startsWith('/TransactionFiles/Download/F2') ? PDF : { body: '' };
    });
  });
  after(() => providers.stop());

  const connect = (test) => api('PUT', '/hoa/' + c.hoa._id + '/signature/docage', { token, body: { username: 'me@test.com', key: 'secret', test } });
  const upload = async () => {
    const body = new FormData();
    body.append('name', 'Contract');
    body.append('category', 'contracts');
    body.append('file', new Blob([createPDF('Contract')], { type: 'application/pdf' }), 'contract.pdf');
    return (await api('POST', c.base + '/document/upload', { token, body })).data._id;
  };
  const ask = async (signers = people) => api('POST', c.base + '/signatures', { token, body: { channel: 'docage', signers, document: await upload() } });
  const get = async ({ _id }) => (await api('GET', c.base + '/signatures', { token })).data.requests.find((item) => item._id === _id);
  const check = async ({ _id }) => {
    await context.db.collection('signatures').updateOne({ _id: new ObjectId(_id) }, { $set: { checked: new Date(0) } });
    await signature.runHourly();
  };
  const getPaths = () => providers.calls.map(({ method = 'GET', url }) => method + ' ' + url.replace('https://api.docage.com', '').split('?')[0]);

  it('Should know that an account only makes tests', async () => {
    expect((await connect(false)).data).to.deep.include({ saved: true, test: true });
    organization = 2;
    expect((await connect(false)).data).to.deep.include({ saved: true, test: false });
    // It changed since: nobody must believe that they signed
    organization = 0;
    providers.calls.length = 0;
    expectCode(await ask(), 'signature_demo');
    expect(getPaths()).to.eql(['POST /Transactions/CreateFullTransaction', 'GET /Organizations/O', 'GET /Transactions/T', 'DELETE /Transactions/T']);
    organization = 2;
    expectCode(await ask([people[0], { ...people[1], email: 'ZOE@test.com' }]), 'signature_same_email');
  }).timeout(20000);

  it('Should send, follow, and wait for the record', async () => {
    providers.calls.length = 0;
    const { status, data: request } = await ask();
    expect(status, JSON.stringify(request)).to.equal(200);
    const { body } = providers.calls[0];
    const values = JSON.parse(body.get('Transaction'));
    expect(values).to.include({ Name: 'Contract', Language: 0, IsTest: false });
    expect(values.EndDate).to.match(/^\d{4}-\d{2}-\d{2}T/);
    expect(values.TransactionMembers[0]).to.include({ MemberRole: 0, SignMode: 1, LastName: "D'Arc" });
    const places = [0, 1].map((index) => JSON.parse(body.get('Signer' + index + ',Document')));
    expect(places[0].Pages).to.equal('2');
    const [first, second] = places.map(({ Coordinates }) => Coordinates.split(',').map(Number));
    // From the bottom: the second person is lower
    expect(first[1]).to.be.above(second[1] + second[3]);
    expect(first[1] + first[3]).to.be.below(842);
    expect(second[1]).to.be.above(0);

    transaction.TransactionMembers[0].SignatureStatus = 5;
    await check(request);
    expect((await get(request)).signers.map(({ state }) => state)).to.eql(['signed', 'waiting']);
    transaction.TransactionMembers[1].SignatureStatus = 5;
    transaction.GlobalStatus = 3;
    transaction.TransactionFiles.push({ Id: 'F2', IsSignedVersion: true });
    proof = false;
    await check(request);
    expect((await get(request)).state).to.equal('waiting');
    proof = true;
    await check(request);
    expect(await get(request)).to.include({ state: 'signed', record: true });
  }).timeout(20000);

  it('Should tell who refused, and cancel', async () => {
    const { data: refused } = await ask();
    transaction.GlobalStatus = 4;
    Object.assign(transaction.TransactionMembers[1], { SignatureStatus: 6, RefusalReason: 'Not me' });
    await check(refused);
    const done = await get(refused);
    expect(done.state).to.equal('refused');
    expect(done.signers[1]).to.include({ state: 'refused', reason: 'Not me' });
    const { data: canceled } = await ask();
    providers.calls.length = 0;
    expect((await api('PUT', c.base + '/signatures/' + canceled._id + '/cancel', { token })).status).to.equal(200);
    expect(getPaths()).to.include('PUT /Transactions/Abort/T');
  }).timeout(20000);
});
