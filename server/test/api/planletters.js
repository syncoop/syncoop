import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';
import { createPDF } from '../pdf.js';
import { context } from '../setup.js';

const address = { street: '2 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
const PLAN = {
  name: 'Premium', price: 50, person: 10, vat: 20, months: 12, iban: 'FR7630006000011234567890189', providers: {},
  letters: { provider: 'mysendingbox', credentials: { key: 'live_1', test: false }, person: 1.5, price: 9, pages: 1 },
  pro: { name: 'Pro', price: 200, entity: 20, person: 8 }, seller: { name: 'Operator', address: '1 rue du Test', siren: '552100554', vat: 'FR96552100554' }
};

describe('Letters and levels of the plans', () => {
  let config, c, token, keys, document, providers, mode;
  before(async () => {
    ({ default: config } = await import('../../config.js'));
    c = await createCondominium();
    token = c.admin.token;
    const users = [await createUser(), await createUser()];
    for (const [index, user] of users.entries()) {
      await api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token, body: { type: 'user', user: { email: user.email } } });
      await context.db.collection('users').updateOne({ username: user.username }, { $set: { 'contact.address': address, sharing: [new ObjectId(c.condo._id)] } });
    }
    await context.db.collection('hoas').updateOne({ _id: new ObjectId(c.hoa._id) }, { $set: { address } });
    config.plan = PLAN;
    let count = 0;
    providers = useProviders((url, { method }) => {
      if (method === 'POST' && mode === 'refused') {
        return { status: 400, body: { error: { message: 'No' } } };
      }
      return { body: { _id: 'L' + (method === 'POST' ? ++count : 0), price: { total: 6.5 }, events: [] } };
    });
    const body = new FormData();
    body.append('name', 'Letter');
    body.append('category', 'contracts');
    body.append('file', new Blob([createPDF('Letter')], { type: 'application/pdf' }), 'letter.pdf');
    document = (await api('POST', c.base + '/document/upload', { token, body })).data._id;
    keys = (await api('GET', c.base + '/mail', { token })).data.people.map(({ key }) => key);
  });
  after(() => {
    providers.stop();
    delete config.plan;
  });
  const plan = (base = c.base) => api('GET', base + '/plan', { token }).then(({ data }) => data);
  const order = (body, base = c.base) => api('POST', base + '/plan/order', { token, body: { accept: true, ...body } });
  const receive = async (body, base) => {
    const { data: { _id } } = await order(body, base);
    expect((await api('PUT', '/plan/order/' + _id + '/receive', { token, body: {} })).status).to.equal(200);
    return _id;
  };
  const send = (recipients = keys) => api('POST', c.base + '/mail', { token, body: { document, kind: 'other', channel: 'included', method: 'registered', recipients } });
  const reach = (batch, state) => waitFor(async () => {
    const list = (await api('GET', c.base + '/mail', { token })).data.mailings.filter((item) => item.batch === batch);
    return list.length > 0 && list.every((item) => item.state === state) && list;
  });
  const left = async (base) => (await plan(base)).mail.left;
  const hoa = () => '/hoa/' + c.hoa._id;

  it('distinguishes self-hosting from Premium SaaS and estimates one entity without authentication', async () => {
    const original = config.plan;
    const pricing = () => api('GET', '/plan/pricing');
    const estimate = body => api('POST', '/plan/estimate', { body });
    try {
      delete config.plan;
      expect((await pricing()).data).to.eql({ enabled: false, hosting: 'self-hosted' });
      expect((await estimate({ level: 'premium' })).status).to.equal(404);
      const { default: container } = await import('../../container.js');
      expect(await container.get('plan').isActive(c.condo)).to.equal(true);
      config.plan = { ...PLAN, pro: undefined, trialDays: 7 };
      const { data } = await pricing();
      expect(data.hosting).to.equal('saas');
      expect(data.offers.map(o => o.level)).to.eql(['premium']);
      expect(data.offers[0].trialDays).to.equal(7);
      expect(JSON.stringify(data)).not.to.include('test_1');
      expect((await estimate({ level: 'premium', people: 2 })).data).to.include({ price: 70, vat: 14, total: 84, letters: 3 });
      expect((await estimate({ level: 'premium', entities: 20 })).status).to.equal(400);
      expect((await estimate({ level: 'pro', activities: ['syndic'] })).status).to.equal(404);
      const created = await api('POST', '/hoa', { token, body: { name: 'New trial', address, processing: config.legal.processing } });
      const trial = await context.db.collection('organisationPolicies').findOne({ _id: new ObjectId(created.data._id) });
      expect(trial.trial - Date.now()).to.be.within(6 * 86400000, 7 * 86400000);
    } finally { config.plan = original; }
  });

  it('starts a trial only at creation and matches public estimates with actual quantities', async () => {
    const { default: container } = await import('../../container.js');
    const { getOrganisation } = await import('../../services/PlanService.js');
    const service = container.get('plan');
    const original = config.plan;
    try {
      config.plan = { ...PLAN, pro: { ...PLAN.pro, trialDays: 14, extras: { lot: 1.25, collaborator: 10, syndic: 25, letting: 40 } } };
      const { data: offer } = await api('GET', '/plan/pricing');
      expect(offer).to.include({ enabled: true, trialDays: 14 });
      expect(offer.offers.map(o => o.level)).to.eql(['premium', 'pro']);
      expect(offer).not.to.have.any.keys('providers', 'seller', 'iban');
      const created = await api('POST', '/hoa', { token, body: { name: 'Test trial', profile: 'professional', siren: '732829320', address, processing: config.legal.processing } });
      expect(created.status, JSON.stringify(created.data)).to.equal(200);
      const state = await api('GET', '/hoa/' + created.data._id + '/plan', { token });
      expect(Date.parse(state.data.trial) - Date.now()).to.be.within(13 * 86400000, 14 * 86400000);
      const target = getOrganisation({ _id: new ObjectId(c.hoa._id), profile: 'professional', users: [new ObjectId()] });
      const quote = await service.getQuote(target);
      const body = { activities: ['syndic'], people: quote.people, entities: 1, lot: 2, collaborator: 1 };
      const estimate = values => api('POST', '/plan/estimate', { body: values });
      expect((await estimate(body)).data).to.eql(quote);
      expect((await estimate({ ...body, level: 'pro' })).data).to.eql(quote);
      expect((await estimate({ level: 'premium', people: 2 })).data.total).to.equal(84);
      expect(quote.price).to.equal(200 + 20 + 8 * quote.people + 2.5 + 10 + 25);
      expect((await estimate({ ...body, lot: -1 })).status).to.equal(400);
      expect((await estimate({ ...body, price: 1 })).status).to.equal(400);
      expect((await service.getQuote(target, 'letters', 2)).price).to.equal(18);
    } finally { config.plan = original; }
  });

  it('Should check the configuration', async () => {
    const { getPlan } = await import('../../config.js');
    const env = { PLAN_PRICE: '50', PLAN_SELLER_NAME: 'a', PLAN_SELLER_ADDRESS: 'b', PLAN_SELLER_SIREN: 'c', PLAN_SELLER_VAT: 'd', PLAN_IBAN: 'x' };
    expect(getPlan(env)).to.deep.include({ person: 0, letters: undefined, pro: undefined });
    const pro = { ...env, PLAN_PRO_PRICE: '250', PLAN_PRO_PRICE_LOT: '1.25', PLAN_PRO_TRIAL_DAYS: '14' };
    expect(getPlan(pro).pro).to.deep.include({ extras: { lot: 1.25 }, trialDays: 14 });
    expect(() => getPlan({ ...pro, PLAN_PRO_TRIAL_DAYS: '-1' })).to.throw(/TRIAL/);
    expect(() => getPlan({ ...pro, PLAN_PRO_PRICE_LOT: '0.001' })).to.throw(/PRICE_LOT/);
    const letters = { PLAN_MAIL_PROVIDER: 'mysendingbox', PLAN_MAIL_KEY: 'test_1' };
    // The operator would lose money with the large condominiums
    expect(() => getPlan({ ...env, ...letters })).to.throw(/PLAN_PRICE_PERSON/);
    expect(getPlan({ ...env, ...letters, PLAN_LETTERS_PERSON: '0', PLAN_LETTER_PRICE: '9' }).letters).to.deep.include({ person: 0, price: 9, pages: 10, credentials: { key: 'test_1', test: true } });
    expect(getPlan({ ...env, ...letters, PLAN_PRICE_PERSON: '15', PLAN_PRO_PRICE: '200' })).to.deep.include({ person: 15, pro: { name: 'Pro', price: 200, entity: 0, person: 15 } });
    for (const values of [{ PLAN_MAIL_PROVIDER: 'ar24' }, { PLAN_MAIL_PROVIDER: 'maileva' }, { PLAN_PRO_PRICE: 'x' }, { ...letters, PLAN_LETTER_PAGES: '0', PLAN_LETTERS_PERSON: '0' }]) {
      expect(() => getPlan({ ...env, ...values }), JSON.stringify(values)).to.throw(/PLAN_/);
    }
  });

  it('Should depend on the number of people, with the letters added', async () => {
    expect(keys).to.have.length(2);
    expect(await plan()).to.deep.include({ level: 'premium', people: 2, letters: 3, price: 70, total: 84, mail: { price: 9, pages: 1, total: 0, left: 0 } });
    expectCode(await send(), 'mail_channel');
    expectCode(await order({ kind: 'letters', letters: 2 }), 'plan_required');
    for (const letters of [-1, 1.5, '2', 1e6]) {
      expect((await order({ letters })).status, String(letters)).to.equal(400);
    }
    expect((await order({ kind: 'letters' })).status).to.equal(400);
    expectCode(await order({ letters: 1, total: 84 }), 'plan_price');
    await receive({ letters: 1, total: 94.8 });
    expect(await left()).to.equal(4);
  }).timeout(60000);

  it('Should send with the account of the operator, never more than what is left', async () => {
    expect((await api('GET', c.base + '/mail/document/' + document, { token })).data.channels.find(({ channel }) => channel === 'included')).to.include({ left: 4, units: 1, test: false });
    const { data } = await send();
    const [letter] = await reach(data.batch, 'deposited');
    // What it costs is only for the operator
    expect(letter).to.include({ channel: 'mysendingbox', included: true, units: 1 }).and.not.have.any.keys('price', 'fund');
    expect(await left()).to.equal(2);
    expect((await api('GET', '/plan/orders', { token })).data.find(({ used }) => used > 0)).to.include({ used: 2, cost: 13 });
    const both = await Promise.all([send(), send()]);
    expect(both.map(({ status }) => status).sort()).to.eql([200, 422]);
    await reach(both.find(({ status }) => status === 200).data.batch, 'deposited');
    expect(await left()).to.equal(0);
    // Some more, until the end of the plan
    await receive({ kind: 'letters', letters: 3, total: 32.4 });
    const { orders: [added, first], until } = await plan();
    expect(added).to.include({ kind: 'letters', letters: 3, to: first.to });
    expect(until).to.equal(first.to);
    expect(await left()).to.equal(3);
  }).timeout(60000);

  it('Should give back the letters which failed, and count the long ones several times', async () => {
    mode = 'refused';
    const { data } = await send();
    const [failed, other] = await reach(data.batch, 'failed');
    expect(await left()).to.equal(3);
    mode = undefined;
    expect((await api('PUT', c.base + '/mail/' + failed._id + '/retry', { token, body: {} })).status).to.equal(200);
    await reach(data.batch, 'failed').catch(() => undefined);
    expect(await left()).to.equal(2);
    expect((await api('PUT', c.base + '/mail/' + other._id + '/cancel', { token, body: {} })).status).to.equal(200);
    expect(await left()).to.equal(2);
    await context.db.collection('planorders').updateMany({ kind: 'letters' }, { $set: { letters: 2 } });
    expectCode(await send(), 'plan_letters');
  }).timeout(60000);

  it('Should cover everything of an organisation with its own plan', async () => {
    const other = (await api('POST', hoa() + '/condominium', { token, body: { condo: { name: 'Second', region: 'fr', unit_surface: 'meter', unit_money: 'euro' }, estatesets: [{ type: 'building', address }], nbestates: 0, exercise: { fromdate: new Date() } } })).data;
    const base = '/condominium/' + other._id;
    expect(await plan(base)).to.include({ enabled: true }).and.not.have.any.keys('until', 'shared');
    const pro = await plan(hoa());
    expect(pro).to.deep.include({ level: 'pro', people: 2, entities: 2, letters: 3, price: 256, orders: [] });
    expectCode(await order({ siren: '12' }, hoa()), 'plan_siren');
    expect((await order({ category: 'x' }, hoa())).status).to.equal(400);
    config.plan = { ...PLAN, pro: { ...PLAN.pro, extras: { lot: 1.25 } } };
    expectCode(await order({ total: pro.total }, hoa()), 'plan_price');
    const orderid = await receive({ siren: '552 100 554', total: 310.2 }, hoa());
    config.plan = PLAN;
    const { default: container } = await import('../../container.js');
    const coverage = () => container.get('plan').portfolio({ _id: new ObjectId(c.hoa._id) }, [{ _id: new ObjectId(c.condo._id) }]);
    const portfolio = await coverage();
    expect(portfolio.pro).to.equal(true);
    expect(portfolio.shared).to.be.a('date');
    expect(portfolio).not.to.have.property('orders');
    const state = await plan(hoa());
    expect(state.orders[0].extras).to.eql([{ key: 'lot', count: 2, unit: 1.25 }]);
    expect(state.orders[0]).to.include({ price: 258.5, vat: 51.7, total: 310.2 });
    expect(state.orders[0]).to.deep.include({ level: 'pro', state: 'paid' });
    expect(state.orders[0].buyer).to.include({ siren: '552100554' });
    expect((await plan(base)).shared).to.equal(state.until);
    expect((await api('GET', base + '/bank/sync', { token })).data.allowed).to.equal(true);
    expect(await left(base)).to.equal(3);
    expect((await api('GET', hoa() + '/plan/order/' + orderid + '/invoice', { token })).data).to.match(/^%PDF/);
    // Neither from another buyer, nor for the other managers
    expect((await api('GET', hoa() + '/plan/order/' + (await plan()).orders[0]._id + '/invoice', { token })).status).to.equal(400);
    expect((await api('GET', hoa() + '/plan', { token: (await createUser()).token })).status).to.equal(401);
    expect(await context.db.collection('notifications').countDocuments({ route: hoa() + '/plan', title: 'notif.plan_paid' })).to.equal(1);
    expect((await api('PUT', '/plan/order/' + orderid + '/refund', { token })).status).to.equal(200);
    expect((await coverage()).shared).to.equal(undefined);
    expect((await api('GET', base + '/bank/sync', { token })).data.allowed).to.equal(false);
  }).timeout(60000);
});
