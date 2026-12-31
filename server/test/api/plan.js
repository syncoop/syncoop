import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { createSCI } from '../sci.js';
import { context } from '../setup.js';

const DAY = 86400000;
const PLAN = {
  name: 'Premium', price: 100, vat: 20, months: 12, iban: 'FR7630006000011234567890189', providers: { stripe: { key: 'sk_live_1' }, mollie: { key: 'test_1' } },
  seller: { name: 'Operator', address: '1 rue du Test\n67000 Strasbourg', siren: '552100554', vat: 'FR96552100554' }
};

describe('Plan of the service', () => {
  let container, config, providers, sessions, c, category;
  before(async () => {
    ({ default: container } = await import('../../container.js'));
    ({ default: config } = await import('../../config.js'));
    c = await createCondominium(new Date(Date.now() - 30 * DAY));
    await api('POST', '/expense/category/defaults', { token: c.admin.token });
    category = (await context.db.collection('expensecategories').findOne({ region: 'fr', code: 'services' }))._id.toString();
    sessions = [];
    providers = useProviders((url, { method, body }) => {
      if (method === 'POST') {
        const values = url.includes('mollie') ? JSON.parse(body) : Object.fromEntries(body);
        const id = 'x_' + sessions.length;
        sessions.push(url.includes('mollie') ? { id, status: 'open', metadata: values.metadata, amount: values.amount }
          : { id, status: 'open', payment_status: 'unpaid', client_reference_id: values.client_reference_id, currency: 'eur', amount_total: Number(values['line_items[0][price_data][unit_amount]']), created: Math.floor(Date.now() / 1000) });
        return { body: url.includes('mollie') ? { id, _links: { checkout: { href: 'https://www.mollie.com/' + id } } } : { id, url: 'https://checkout.stripe.com/' + id } };
      }
      return { body: sessions.find(({ id }) => id === url.split('/').at(-1).split('?')[0]) };
    });
  });
  after(() => {
    providers.stop();
    delete config.plan;
  });
  const f = (method, path = '', body = undefined, target = c) => api(method, target.base + '/plan' + path, { token: target.admin.token, body });
  const admin = (method, path, body) => api(method, '/plan' + path, { token: c.admin.token, body });
  const order = async (body = {}, target = c) => (await f('POST', '/order', { accept: true, ...body }, target)).data;
  const getOrder = async (target = c) => (await f('GET', '', undefined, target)).data.orders[0];
  const pay = (refunded = 0) => Object.assign(sessions.at(-1), { status: 'complete', payment_status: 'paid', payment_intent: { status: 'succeeded', latest_charge: { created: Math.floor(Date.now() / 1000), amount_refunded: refunded, payment_method_details: { type: 'card' } } } });
  const runLater = (days = 1) => container.get('payment').runOften(Date.now() + days * DAY);

  it('Should not exist without configuration', async () => {
    expect(config.plan).to.equal(undefined);
    expect((await f('GET')).data).to.eql({ enabled: false });
    expectCode(await f('POST', '/order', { accept: true }), 'plan_off');
    expect((await api('GET', c.base + '/bank/sync', { token: c.admin.token })).data).to.include({ enabled: false, allowed: true });
  });

  it('Should check the configuration of the operator', async () => {
    const { getPlan } = await import('../../config.js');
    const env = { PLAN_PRICE: '9.9', PLAN_SELLER_NAME: 'a', PLAN_SELLER_ADDRESS: 'b', PLAN_SELLER_SIREN: 'c', PLAN_SELLER_VAT: 'd', PLAN_IBAN: 'FR76 1' };
    expect(getPlan({})).to.equal(undefined);
    expect(getPlan(env)).to.deep.include({ price: 9.9, vat: 20, months: 12, iban: 'FR761', providers: {} });
    for (const values of [{ PLAN_PRICE: 'x' }, { PLAN_MONTHS: '1.5' }]) {
      expect(() => getPlan({ ...env, ...values }), JSON.stringify(values)).to.throw(/PLAN_/);
    }
    expect(getPlan({ ...env, PLAN_VAT: '0', PLAN_SELLER_VAT: '' }).vat).to.equal(0);
  });

  it('Should use legal notice details only for missing seller fields', async () => {
    const { getPlan } = await import('../../config.js');
    const env = {
      PLAN_PRICE: '60', PLAN_IBAN: 'test', PLAN_SELLER_NAME: ' ', PLAN_SELLER_ADDRESS: '',
      VITE_LEGAL_COMPANY: 'Operator', VITE_LEGAL_ADDRESS: PLAN.seller.address,
      VITE_LEGAL_REGISTRATION: 'RCS Strasbourg 552 100 554', VITE_LEGAL_VAT: PLAN.seller.vat
    };
    expect(getPlan(env).seller).to.deep.include(PLAN.seller);
    expect(getPlan({ ...env, PLAN_SELLER_NAME: 'Billing', VITE_LEGAL_REGISTRATION: '55210055400013' }).seller)
      .to.deep.include({ ...PLAN.seller, name: 'Billing' });
    expect(getPlan({ ...env, PLAN_SELLER_SIREN: 'override', PLAN_SELLER_ADDRESS: 'Paris', PLAN_SELLER_VAT: 'vat' }).seller)
      .to.deep.include({ siren: 'override', address: 'Paris', vat: 'vat' });
    try {
      config.plan = getPlan(env);
      expect((await f('GET')).data).to.include({ checkout: true, seller: 'Operator' });
      config.plan = getPlan({ ...env, VITE_LEGAL_REGISTRATION: 'RCS Paris 123456789' });
      expect((await f('GET')).data.checkout).to.equal(false);
    } finally {
      delete config.plan;
    }
  });

  it('Should publish prices without accepting orders until billing is ready', async () => {
    const { getPlan } = await import('../../config.js');
    const env = { PLAN_PRICE: '60', PLAN_SELLER_NAME: 'Test', PLAN_SELLER_ADDRESS: 'Paris', PLAN_SELLER_SIREN: '123', PLAN_SELLER_VAT: 'FR123' };
    try {
      for (const values of [{ PLAN_PRICE: '60' }, env, { ...env, PLAN_IBAN: 'test', PLAN_SELLER_VAT: '' }]) {
        config.plan = getPlan(values);
        expect((await api('GET', '/plan/pricing')).data).to.include({ enabled: true, checkout: false });
        expect((await api('POST', '/plan/estimate', { body: { level: 'premium' } })).data.total).to.equal(72);
        expectCode(await f('POST', '/order', { accept: true }), 'plan_checkout');
        const state = (await f('GET')).data;
        expect(state.checkout).to.equal(false);
        expect(state.orders).to.be.empty;
      }
      config.plan = getPlan({ ...env, PLAN_IBAN: 'test' });
      expect((await f('GET')).data.checkout).to.equal(true);
    } finally {
      delete config.plan;
    }
  });

  it('Should be paid with a bank transfer, that the operator confirms', async () => {
    config.plan = PLAN;
    expect((await f('GET')).data).to.deep.include({ enabled: true, price: 100, vat: 20, total: 120, iban: PLAN.iban, orders: [] }).and.not.have.property('until');
    expect((await api('GET', c.base + '/bank/sync', { token: c.admin.token })).data.allowed).to.equal(false);
    expectCode(await api('POST', c.base + '/bank/account/' + (await api('GET', c.base + '/bank', { token: c.admin.token })).data[0]._id + '/connection', { token: c.admin.token, body: { bank: 'x' } }), 'plan_required');
    expectCode(await f('POST', '/order', {}), 'plan_accept');
    expect((await f('POST', '/order', { accept: true, category: new ObjectId().toString() })).status).to.equal(400);
    const { _id, reference } = await order({ category });
    expect(reference).to.match(/^PLAN[A-Z2-9]{8}$/);
    expectCode(await f('POST', '/order', { accept: true }), 'plan_waiting');
    const stranger = await createUser();
    expect((await api('PUT', '/plan/order/' + _id + '/receive', { token: stranger.token, body: {} })).status).to.equal(401);
    expect((await api('GET', '/plan/orders', { token: stranger.token })).status).to.equal(401);
    expectCode(await admin('PUT', '/order/' + _id + '/receive', { date: '2020-01-01' }), 'plan_date');
    const both = await Promise.all([1, 2].map(() => admin('PUT', '/order/' + _id + '/receive', {})));
    expect(both.map(({ status }) => status).sort()[0]).to.equal(200);
    expect(both.filter(({ status }) => status === 200)).to.have.length(1);
    const { data } = await f('GET');
    const [paid] = data.orders;
    expect(paid).to.include({ state: 'paid', method: 'transfer', total: 120 }).and.not.have.any.keys('error', 'user');
    expect(paid.invoice).to.include({ number: 'P' + new Date().getUTCFullYear() + '-0001', filed: true });
    expect(data.until.slice(0, 4)).to.equal(String(new Date().getUTCFullYear() + 1));
    const expense = await context.db.collection('expenses').findOne({ _id: new ObjectId(paid.item) });
    expect(expense.amount).to.equal(120);
    expect(await getBooks(c).getBalances()).to.include({ 401: 120 });
    const documents = await context.db.collection('documents').find({ condo: new ObjectId(c.condo._id), category: 'invoices' }).toArray();
    expect(documents.map(({ name }) => name)).to.eql(['Facture Operator ' + paid.invoice.number]);
    expect((await api('GET', '/plan/order/' + _id + '/invoice', { token: c.admin.token })).data).to.match(/^%PDF/);
    expect((await admin('GET', '/order/' + _id + '/credit')).status).to.equal(404);
    expect((await api('GET', c.base + '/bank/sync', { token: c.admin.token })).data.allowed).to.equal(true);
  }).timeout(60000);

  it('Should continue after the current period, once paid with a provider, and end with a refund', async () => {
    const { _id } = await order();
    const { data } = await f('POST', '/order/' + _id + '/pay', { provider: 'stripe', language: 'fr' });
    expect(data.url).to.match(/^https:\/\/checkout\.stripe\.com/);
    expectCode(await f('POST', '/order/' + _id + '/pay', { provider: 'paypal' }), 'connector_missing');
    const payment = await context.db.collection('onlinepayments').findOne({ kind: 'plan', provider: 'stripe' });
    expect(payment.amount).to.equal(120);
    expect((await f('POST', '/check', { payment: payment._id })).data.state).to.equal('created');
    // It is not a payment of the charges
    expect((await api('GET', c.base + '/payments', { token: c.admin.token })).data).to.eql([]);
    expect((await api('PUT', c.base + '/payments/' + payment._id + '/refresh', { token: c.admin.token })).status).to.equal(404);
    pay();
    await Promise.all([1, 2].map(() => f('POST', '/check', { payment: payment._id })));
    const [second, first] = (await f('GET')).data.orders;
    expect(second).to.include({ state: 'paid', method: 'stripe', from: first.to }).and.not.have.property('item');
    expect(second.invoice.number).to.match(/-0002$/);
    expect(await getBooks(c).getBalances()).to.include({ 401: 120 });
    pay(12000);
    await runLater();
    await runLater(4);
    const refunded = await getOrder();
    expect(refunded).to.include({ state: 'refunded' });
    expect(refunded.credit).to.include({ filed: true }).and.property('number').to.match(/-0003$/);
    expect((await f('GET')).data.until).to.equal(first.to);
  }).timeout(60000);

  it('Should not give the plan for a test payment, and tell the operator what is paid twice', async () => {
    const { _id } = await order();
    await f('POST', '/order/' + _id + '/pay', { provider: 'mollie' });
    Object.assign(sessions.at(-1), { status: 'paid', paidAt: new Date().toISOString(), method: 'creditcard' });
    await runLater();
    expect((await getOrder()).state).to.equal('waiting');
    // The page stays open while the transfer arrives
    await f('POST', '/order/' + _id + '/pay', { provider: 'stripe' });
    await admin('PUT', '/order/' + _id + '/receive', {});
    pay();
    await runLater();
    await runLater(4);
    expect(await context.db.collection('onlinepayments').countDocuments({ kind: 'plan', error: 'plan_twice' })).to.equal(1);
    expect(await context.db.collection('notifications').countDocuments({ title: 'notif.plan_error', user: new ObjectId(c.admin._id) })).to.equal(1);
    expect((await admin('PUT', '/order/' + _id + '/refund')).status).to.equal(200);
    expectCode(await admin('PUT', '/order/' + _id + '/refund'), 'plan_done');
  }).timeout(60000);

  it('Should expect the payment of an SCI on its bank account, and remind the end once', async () => {
    const s = await createSCI({ company: { vat: 'quarter', siren: '732829320' } });
    expect((await f('POST', '/order', { accept: true, category: 'purchase' }, s)).status).to.equal(400);
    const canceled = await order({ category: 'management' }, s);
    expect((await f('PUT', '/order/' + canceled._id + '/cancel', {}, s)).status).to.equal(200);
    const { _id } = await order({ category: 'management' }, s);
    await admin('PUT', '/order/' + _id + '/receive', {});
    const paid = await getOrder(s);
    const { data: operations } = await s.f('GET', '/operations');
    expect(operations.find((item) => item._id === paid.item)).to.include({ state: 'draft', amount: 120, vat: 20, category: 'management' }).and.have.property('document');
    const later = new Date(new Date(paid.to).getTime() - 5 * DAY);
    await container.get('plan').runOften(later);
    await container.get('plan').runOften(later);
    expect(await context.db.collection('notifications').countDocuments({ title: 'notif.plan_end', condo: new ObjectId(s.condo._id) })).to.equal(1);
    expect((await admin('GET', '/orders')).data.find((item) => item._id === _id)).to.include({ condoname: s.condo.name, state: 'paid' });
  }).timeout(60000);

  it('Renews a consenting Stripe customer once and supports cancellation', async () => {
    const target = await createCondominium();
    const { _id } = await order({}, target);
    const start = () => f('POST', '/order/' + _id + '/pay', { provider: 'stripe', recurring: true }, target);
    expectCode(await start(), 'plan_price');
    config.plan = { ...PLAN, autoRenew: true };
    expect((await start()).status).to.equal(200);
    expect(providers.calls.at(-1).body.get('payment_intent_data[setup_future_usage]')).to.equal('off_session');
    const session = pay();
    session.customer = 'cus_test';
    session.payment_intent.payment_method = 'pm_test';
    await f('POST', '/check', { payment: session.client_reference_id }, target);
    const first = await getOrder(target);
    expect(first.autoRenew).to.equal(true);
    let intent, confirmations = 0;
    const mock = useProviders((url, { method, body }) => {
      if (url.includes('/checkout/sessions/')) return { body: session };
      if (method === 'POST' && url.endsWith('/payment_intents')) {
        intent = { id: 'pi_test', amount_received: Number(body.get('amount')), currency: 'eur', created: session.created, metadata: { syncoop: body.get('metadata[syncoop]') } };
      }
      if (url.endsWith('/confirm')) {
        confirmations++;
        intent.status = 'succeeded';
      }
      return { body: intent };
    });
    try {
      const plan = container.get('plan');
      await plan.renewDue(new Date(first.to));
      await plan.renewDue(new Date(first.to));
      const second = await getOrder(target);
      expect(second).to.include({ previous: first._id, state: 'paid', autoRenew: true, total: 120 });
      expect((await f('PUT', '/order/' + second._id + '/stop', {}, target)).status).to.equal(200);
      await plan.renewDue(new Date(second.to));
      expect(confirmations).to.equal(1);
      expect((await getOrder(target)).autoRenew).to.equal(false);
    } finally {
      mock.stop();
      config.plan = PLAN;
    }
  }).timeout(60000);

  for (const reason of ['price change', 'decline']) {
    it('Does not extend the plan after a ' + reason, async () => {
      const target = await createCondominium();
      config.plan = { ...PLAN, autoRenew: true };
      const { _id } = await order({}, target);
      await f('POST', '/order/' + _id + '/pay', { provider: 'stripe', recurring: true }, target);
      const session = pay();
      session.customer = 'cus_test';
      session.payment_intent.payment_method = 'pm_test';
      await f('POST', '/check', { payment: session.client_reference_id }, target);
      const first = await getOrder(target);
      expect(first.autoRenew).to.equal(true);
      let intent;
      const mock = useProviders((url, { method, body }) => {
        if (url.includes('/checkout/sessions/')) return { body: session };
        if (method === 'POST' && url.endsWith('/payment_intents')) {
          intent = { id: 'pi_decline', status: 'requires_payment_method', metadata: { syncoop: body.get('metadata[syncoop]') } };
        }
        return { body: intent };
      });
      try {
        const plan = container.get('plan');
        const date = new Date(first.to);
        config.plan.autoRenew = false;
        await plan.renewDue(date);
        expect(mock.calls).to.have.length(0);
        config.plan.autoRenew = true;
        if (reason === 'price change') config.plan.price++;
        await Promise.all([plan.renewDue(date), plan.renewDue(date)]);
        const { orders } = (await f('GET', '', undefined, target)).data;
        expect(orders.filter(o => o.state === 'paid')).to.have.length(1);
        expect(orders.some(o => o.autoRenew)).to.equal(false);
        if (reason === 'price change') {
          expect(mock.calls).to.have.length(0);
        } else {
          expect(mock.calls.filter(call => call.url.endsWith('/confirm'))).to.have.length(1);
          expect(orders[0].state).to.equal('waiting');
          expect((await f('PUT', '/order/' + orders[0]._id + '/cancel', {}, target)).status).to.equal(200);
        }
      } finally {
        mock.stop();
        config.plan = PLAN;
      }
    }).timeout(60000);
  }

  for (const scenario of ['mollie', 'paypal', 'stripe', 'lost response', 'revoked mandate']) {
    const provider = scenario.includes(' ') ? 'mollie' : scenario;
    it('Uses the original provider and avoids duplicate charges: ' + scenario, async () => {
      const target = await createCondominium();
      const credentials = { mollie: { key: 'live_mock' }, paypal: { client: 'mock', secret: 'mock' }, stripe: { key: 'sk_live_mock', sepa: true } };
      config.plan = { ...PLAN, autoRenew: true, providers: { [provider]: credentials[provider] } };
      const records = {};
      let first, charge, initialId, submissions = 0;
      const mock = useProviders((url, { method, body }) => {
        const path = new URL(url).pathname;
        if (path.endsWith('/token')) return { body: { access_token: 'mock' } };
        if (path.endsWith('/customers')) return { body: { id: 'c1' } };
        if (path.endsWith('/mandates/m1')) return { body: { id: 'm1', status: scenario === 'revoked mandate' ? 'invalid' : 'valid' } };
        if (method === 'GET') return { body: records[path.split('/').at(-1)] };
        if (path.endsWith('/confirm')) return { body: {} };
        const data = provider === 'stripe' ? Object.fromEntries(body) : JSON.parse(body);
        const id = first ? 'pi_second' : 'first';
        if (!first) first = data;
        else { charge = data; submissions++; }
        if (charge && scenario === 'lost response') throw new Error('Simulated network interruption');
        if (provider === 'mollie') {
          records[id] = { ...data, id, status: 'paid', mandateId: 'm1', paidAt: new Date().toISOString(), _links: { checkout: { href: 'https://www.mollie.com/test' } } };
          initialId ||= data.metadata.syncoop;
        } else if (provider === 'paypal') {
          const unit = data.purchase_units[0];
          initialId ||= unit.custom_id;
          records[id] = { id, status: 'COMPLETED', payment_source: { paypal: { attributes: { vault: { status: 'VAULTED', id: 'v1' } } } },
            purchase_units: [{ ...unit, payments: { captures: [{ status: 'COMPLETED', amount: unit.amount, create_time: new Date().toISOString() }] } }],
            links: [{ rel: 'approve', href: 'https://www.paypal.com/test' }] };
        } else {
          initialId ||= data.client_reference_id;
          records[id] = { id, url: 'https://checkout.stripe.com/test', payment_status: 'paid', customer: 'cus_mock',
            client_reference_id: initialId, amount_total: 12000, amount_received: 12000, currency: 'eur', created: Math.floor(Date.now() / 1000),
            payment_intent: { payment_method: { id: 'pm_mock', type: 'sepa_debit' } }, status: 'succeeded', metadata: { syncoop: data['metadata[syncoop]'] } };
        }
        return { body: records[id] };
      });
      try {
        const { _id } = await order({}, target);
        expect((await f('POST', '/order/' + _id + '/pay', { provider, recurring: true }, target)).status).to.equal(200);
        expect((await f('POST', '/check', { payment: initialId }, target)).data.state).to.equal('paid');
        const date = new Date((await getOrder(target)).to);
        const plan = container.get('plan');
        await Promise.all([plan.renewDue(date), plan.renewDue(date)]);
        if (scenario.includes(' ')) {
          const pending = await getOrder(target);
          expect(pending.state).to.equal('waiting');
          expect(submissions).to.equal(scenario === 'lost response' ? 1 : 0);
          const cancel = await f('PUT', '/order/' + pending._id + '/cancel', {}, target);
          if (scenario === 'lost response') expectCode(cancel, 'plan_done');
          else expect(cancel.status).to.equal(200);
          return;
        }
        expect(submissions).to.equal(1);
        expect(await getOrder(target)).to.include({ previous: _id, state: 'paid', method: provider, autoRenew: true });
        if (provider === 'mollie') {
          expect(first.sequenceType).to.equal('first');
          expect(charge).to.include({ sequenceType: 'recurring', mandateId: 'm1', customerId: 'c1' });
        } else if (provider === 'paypal') {
          expect(first.payment_source.paypal.attributes.vault.store_in_vault).to.equal('ON_SUCCESS');
          expect(charge.payment_source.paypal.vault_id).to.equal('v1');
        } else {
          expect(first['payment_method_types[1]']).to.equal('sepa_debit');
          expect(charge['payment_method_types[0]']).to.equal('sepa_debit');
        }
      } finally {
        mock.stop();
        config.plan = PLAN;
      }
    }).timeout(60000);
  }
});
