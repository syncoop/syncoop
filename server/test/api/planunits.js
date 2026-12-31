import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium } from '../helpers.js';
import { createSCI } from '../sci.js';

describe('Portfolio subscriptions', () => {
  let config, beforePlan, getPlan, c;
  const env = {
    PLAN_PRICE: '60', PLAN_PRO_PRICE: '228', PLAN_FREE_UNITS: '5', PLAN_INCLUDED_UNITS: '15', PLAN_PRICE_UNIT: '6',
    PLAN_PRO_INCLUDED_UNITS: '50', PLAN_PRO_PRICE_COLLABORATOR: '60', PLAN_INCLUDE_ANNEXES: 'false',
    PLAN_SELLER_NAME: 'Test', PLAN_SELLER_ADDRESS: 'Paris', PLAN_SELLER_SIREN: '000000000', PLAN_SELLER_VAT: 'FR00000000000', PLAN_IBAN: 'test'
  };
  before(async () => {
    ({ default: config, getPlan } = await import('../../config.js'));
    beforePlan = config.plan;
    c = await createCondominium();
  });
  beforeEach(() => { config.plan = getPlan(env); });
  after(() => { config.plan = beforePlan; });
  const call = (method, path, body) => api(method, path, { token: c.admin.token, body });
  const org = () => '/hoa/' + c.hoa._id;
  const estimate = body => api('POST', '/plan/estimate', { body }).then(r => r.data);

  it('applies allowances once, independent of contacts and entities, using the best mix', async () => {
    for (const [lot, rental, price] of [[5, 0, 60], [5, 10, 60], [5, 11, 66], [50, 0, 270]]) {
      const result = await estimate({ level: 'premium', lot, rental, people: 500 });
      expect(result.price).to.equal(price);
      expect(result.units).to.eql({ lot, rental, included: 15 });
    }
    const pro = { level: 'pro', activities: ['syndic', 'management'], entities: 8, people: 123 };
    expect((await estimate({ ...pro, lot: 50 })).price).to.equal(228);
    expect((await estimate({ ...pro, lot: 40, rental: 20, collaborator: 1 })).price).to.equal(312);
    expect((await estimate({ ...pro, rental: 51 })).price).to.equal(237.6);
    expect(() => getPlan({ ...env, PLAN_FREE_UNITS: '-1' })).to.throw(/FREE_UNITS/);
    expect(() => getPlan({ ...env, PLAN_PRICE_UNIT: '0.005' })).to.throw(/PRICE_UNIT/);
  });

  it('shares five free units across structures, rolls back overflow and invoices Premium only once', async () => {
    const body = nbestates => ({ condo: { name: 'Another', region: 'fr', unit_surface: 'meter', unit_money: 'euro' },
      estatesets: [{ type: 'building', address: { street: '1 rue du test', postalcode: '67000', city: 'Strasbourg', country: 'FR' } }],
      nbestates, exercise: { fromdate: new Date().toISOString() } });
    const create = n => call('POST', org() + '/condominium', body(n));
    const overflow = await create(4);
    expect(overflow.data.code, JSON.stringify(overflow.data)).to.equal('plan_units');
    const second = await create(3);
    expect(second.status, JSON.stringify(second.data)).to.equal(200);
    const plan = () => call('GET', org() + '/plan').then(r => r.data);
    expect((await plan()).units).to.eql({ lot: 5, rental: 0, included: 15 });
    const add = type => call('POST', c.base + '/estate', { type, num: 3, area: 30, fraction: 5, resident: 0, estateset: c.estateset._id });
    expect((await add('appartment')).data.code).to.equal('plan_units');
    expect((await add('cellar')).status).to.equal(200);
    expect((await call('POST', c.base + '/plan/order', { accept: true })).data.code).to.equal('plan_organisation');
    const order = await call('POST', org() + '/plan/order', { accept: true, total: 72 });
    expect(order.status, JSON.stringify(order.data)).to.equal(200);
    const received = await call('PUT', '/plan/order/' + order.data._id + '/receive', {});
    expect(received.status, JSON.stringify(received.data)).to.equal(200);
    expect((await plan()).orders[0]).to.include({ level: 'premium', organisation: true, state: 'paid' });
    expect((await call('GET', org() + '/plan/order/' + order.data._id + '/invoice')).data).to.match(/^%PDF/);
    expect((await call('GET', c.base + '/plan')).data.shared).to.be.a('string');
    expect((await create(11)).status).to.equal(200);
    expect((await plan()).price).to.equal(66);
    expect((await plan()).orders[0].total).to.equal(72);
  }).timeout(90000);

  it('rolls back a whole import and keeps a linked property from counting twice', async () => {
    const first = await createCondominium();
    const { token } = first.admin;
    const form = new FormData();
    form.append('file', new Blob(['Lot;Tantièmes;Nom\n3;50;Martin\n4;50;Jean\n5;50;Roy\n6;50;Bert']), 'lots.csv');
    const result = await api('POST', first.base + '/import', { token, body: form });
    expect(result.data.code, JSON.stringify(result.data)).to.equal('plan_units');
    expect((await api('GET', first.base + '/estates', { token })).data).to.have.length(2);
    const sci = await createSCI({ admin: first.admin, hoa: first.hoa });
    const usage = async () => (await api('GET', '/hoa/' + first.hoa._id + '/plan', { token })).data.units;
    expect(await usage()).to.include({ lot: 2, rental: 1 });
    const properties = context.db.collection('sciproperties');
    const key = { _id: new ObjectId(sci.property._id) };
    await properties.updateOne(key, { $set: { link: { condo: new ObjectId(first.condo._id), estate: new ObjectId(first.estates[0]._id) } } });
    expect(await usage()).to.include({ lot: 2, rental: 0 });
    await properties.updateOne(key, { $unset: { link: '' }, $set: { saledate: new Date('2020-01-01') } });
    expect(await usage()).to.include({ lot: 2, rental: 0 });
  });

  it('keeps records accessible after the Pro trial, without allowing new mandates or visits', async () => {
    const org = await createCondominium();
    const { token } = org.admin;
    const root = '/hoa/' + org.hoa._id;
    const profile = { name: 'Agency', profile: 'professional', siren: '732829320' };
    expect((await api('POST', root + '/properties', { token, body: profile })).status).to.equal(200);
    const visit = () => api('POST', root + '/office/record', { token, body: { kind: 'visit', condo: org.condo._id, date: '2026-02-01', title: 'Visit', done: false } });
    expect((await visit()).data.code).to.equal('plan_required');
    const trial = date => context.db.collection('organisationPolicies').updateOne({ _id: new ObjectId(org.hoa._id) }, { $set: { trial: new Date(date) } });
    await trial('2099-01-01');
    expect((await visit()).status).to.equal(200);
    await trial('2020-01-01');
    expect((await visit()).data.code).to.equal('plan_required');
    const state = (await api('GET', root + '/office', { token })).data;
    expect(state).to.include({ readOnly: true, write: false });
    expect(state.items).to.have.length(1);
    delete config.plan;
    expect((await visit()).status).to.equal(200);
  });

  it('enforces a shared limit on SCI buildings and concurrent additions', async () => {
    const sci = await createSCI();
    const property = n => ({ label: 'Unit ' + n, type: 'dwelling' });
    config.plan.freeUnits = 2;
    const add = n => sci.f('POST', '/property', property(n));
    const result = await Promise.all([add(1), add(2)]);
    expect(result.filter(r => r.status === 200)).to.have.length(1);
    expect(result.find(r => r.status !== 200).data.code).to.equal('plan_units');
    const rejected = await sci.f('POST', '/building', { label: 'Block', lots: [property(3), property(4)] });
    expect(rejected.data.code, JSON.stringify(rejected.data)).to.equal('plan_units');
    const state = await api('GET', '/hoa/' + sci.hoa._id + '/plan', { token: sci.admin.token });
    expect(state.data.units.rental).to.equal(2);
  });
});
