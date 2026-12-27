import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium } from '../helpers.js';
import { createPDF } from '../pdf.js';
import { context } from '../setup.js';

const PLAN = {
  name: 'Premium', price: 50, person: 0, vat: 20, months: 12, iban: 'FR7630006000011234567890189', providers: {},
  signatures: { provider: 'yousign', credentials: { key: 'operator', test: false }, count: 2, people: 2 },
  pro: { name: 'Pro', price: 200, entity: 20, person: 0 }, seller: { name: 'Operator', address: '1 rue du Test', siren: '552100554', vat: 'FR96552100554' }
};
const people = (count) => Array.from({ length: count }, (_, index) => ({ firstname: 'Jane', lastname: 'Number ' + index, email: 'jane' + index + '@test.com' }));

describe('Signatures included in the plans', () => {
  let config, c, token, providers, refused;
  before(async () => {
    ({ default: config } = await import('../../config.js'));
    c = await createCondominium();
    token = c.admin.token;
    config.plan = PLAN;
    let count = 0;
    providers = useProviders((url, { method }) => {
      if (refused) {
        return { status: 400, body: { detail: 'No' } };
      }
      return { body: method === 'GET' ? { status: 'ongoing', signers: [] } : { id: 'S' + ++count } };
    });
  });
  after(() => {
    providers.stop();
    delete config.plan;
  });
  const plan = (base = c.base) => api('GET', base + '/plan', { token }).then(({ data }) => data);
  const upload = async () => {
    const body = new FormData();
    body.append('name', 'Contract');
    body.append('category', 'contracts');
    body.append('file', new Blob([createPDF('Contract')], { type: 'application/pdf' }), 'contract.pdf');
    return (await api('POST', c.base + '/document/upload', { token, body })).data._id;
  };
  const ask = async (count, channel = 'included') => api('POST', c.base + '/signatures', { token, body: { channel, signers: people(count), document: await upload() } });
  const buy = async (base) => {
    const { data: { _id } } = await api('POST', base + '/plan/order', { token, body: { accept: true } });
    expect((await api('PUT', '/plan/order/' + _id + '/receive', { token, body: {} })).status).to.equal(200);
    return _id;
  };

  it('Should check the configuration', async () => {
    const { getPlan } = await import('../../config.js');
    const env = { PLAN_PRICE: '50', PLAN_SELLER_NAME: 'a', PLAN_SELLER_ADDRESS: 'b', PLAN_SELLER_SIREN: 'c', PLAN_SELLER_VAT: 'd', PLAN_IBAN: 'x', PLAN_SIGN_PROVIDER: 'yousign', PLAN_SIGN_KEY: 'k' };
    expect(getPlan(env).signatures).to.eql({ provider: 'yousign', credentials: { key: 'k', test: false }, count: 5, people: 10 });
    expect(getPlan({ ...env, PLAN_SIGN_PROVIDER: 'docage', PLAN_SIGN_USERNAME: 'a@test.com' }).signatures.credentials).to.eql({ username: 'a@test.com', key: 'k', test: false });
    // An organisation without a price for each condominium would get signatures without a limit
    for (const values of [{ PLAN_SIGN_KEY: '' }, { PLAN_SIGN_PROVIDER: 'other' }, { PLAN_SIGN_PROVIDER: 'docage' }, { PLAN_SIGNATURES: '0' }, { PLAN_SIGNATURE_PEOPLE: 'x' }, { PLAN_PRO_PRICE: '200' }]) {
      expect(() => getPlan({ ...env, ...values }), JSON.stringify(values)).to.throw(/PLAN_/);
    }
  });

  it('Should only be offered with a paid plan', async () => {
    expect(await plan()).to.deep.include({ signatures: 2, sign: { people: 2, total: 0, left: 0 } });
    expectCode(await ask(1), 'signature_channel');
    await buy(c.base);
    expect((await plan()).sign).to.eql({ people: 2, total: 2, left: 2 });
    const { data } = await api('GET', c.base + '/signatures/document/' + await upload(), { token });
    expect(data.channels.map(({ channel }) => channel)).to.eql(['own', 'included']);
    expect(data.channels[1]).to.deep.include({ name: 'Yousign', left: 2, people: 2 });
    expect(JSON.stringify(data)).not.to.include('operator');
  });

  it('Should send with the account of the operator, and never more than what is left', async () => {
    refused = true;
    expect((await ask(1)).status).to.equal(422);
    refused = false;
    // It never left: it does not count
    expect((await plan()).sign.left).to.equal(2);
    expectCode(await ask(5), 'plan_signatures');
    const { status, data } = await ask(3);
    expect(status, JSON.stringify(data)).to.equal(200);
    expect(data).to.deep.include({ channel: 'yousign', included: true, state: 'waiting', units: 2 });
    expect(data).not.to.have.property('fund');
    expect(providers.calls.at(-1).headers.Authorization).to.equal('Bearer operator');
    expect((await plan()).sign.left).to.equal(0);
    expectCode(await ask(1), 'signature_channel');
    const [order] = (await api('GET', '/plan/orders', { token })).data;
    expect(order).to.deep.include({ signed: 2, signatures: 2 });
    // The provider still counts it: canceling does not give it back, neither does the cleaning of the old requests, nor the removal of the condominium
    expect((await api('PUT', c.base + '/signatures/' + data._id + '/cancel', { token })).status).to.equal(200);
    await context.db.collection('signatures').updateOne({ _id: new ObjectId(data._id) }, { $set: { ended: new Date(Date.now() - 700 * 86400000) } });
    const { default: container } = await import('../../container.js');
    await container.get('privacy').applyRetention();
    expect((await plan()).sign.left).to.equal(0);
  }).timeout(30000);

  it('Should be shared by what an organisation manages', async () => {
    const base = '/hoa/' + c.hoa._id;
    const { signatures, entities } = await plan(base);
    expect(signatures).to.equal(2 * entities);
    await buy(base);
    expect((await plan()).sign.left).to.equal(signatures);
    const results = await Promise.all(Array.from({ length: signatures + 1 }, () => ask(1)));
    expect(results.filter(({ status }) => status === 200)).to.have.length(signatures);
    expect((await plan(base)).sign.left).to.equal(0);
  }).timeout(30000);
});
