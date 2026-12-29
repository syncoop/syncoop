import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';
import { YEAR, createSCI } from '../sci.js';

/** Mollie and Stripe, with the payments they know. */
function createProviders() {
  const known = new Map();
  let count = 0;
  const { calls, stop } = useProviders((url, { method, body }) => {
    if (url.endsWith('/methods') || url.includes('sessions?limit')) return { body: {} };
    if (method === 'POST' && url.includes('mollie')) {
      const { metadata, amount } = JSON.parse(body);
      const id = 'tr_' + (++count);
      known.set(id, { id, status: 'open', metadata, amount });
      return { body: { id, _links: { checkout: { href: 'https://www.mollie.com/' + id } } } };
    }
    if (method === 'POST') {
      const id = 'cs_' + (++count);
      const values = Object.fromEntries(body);
      known.set(id, { status: 'open', payment_status: 'unpaid', client_reference_id: values.client_reference_id, currency: 'eur', amount_total: Number(values['line_items[0][price_data][unit_amount]']), created: Math.floor(Date.now() / 1000) });
      return { body: { id, url: 'https://checkout.stripe.com/' + id } };
    }
    return { body: known.get(url.split('/').at(-1).split('?')[0]) };
  });
  return {
    known, calls, stop,
    pay: (url, values = {}) => Object.assign(known.get(url.split('/').at(-1)), url.includes('mollie') ? { status: 'paid', paidAt: new Date().toISOString(), method: 'creditcard' }
      : { status: 'complete', payment_status: 'paid', payment_intent: { status: 'succeeded', latest_charge: { created: Math.floor(Date.now() / 1000), amount_refunded: 0, payment_method_details: { type: 'card' }, balance_transaction: { currency: 'eur', fee: 175 } } } }, values)
  };
}

describe('Online payments', () => {
  let container, config, providers;
  before(async () => {
    ({ default: container } = await import('../../container.js'));
    ({ default: config } = await import('../../config.js'));
    providers = createProviders();
  });
  after(() => {
    providers.stop();
    config.chargePayments = false;
  });

  const visit = (token, method = 'GET', path = '', body = undefined) => fetchApi(method, '/pay' + path, token, body);
  const fetchApi = (method, path, token, body) => api(method, path, { headers: { 'Payment-Token': token }, body });
  const connect = (c, provider, key) => api('PUT', c.base + '/payments/accounts/' + provider, { token: c.admin.token, body: { key } });
  const getLinks = async (c) => (await api('GET', c.base + '/payments/links', { token: c.admin.token })).data;
  const runLater = (days = 2) => container.get('payment').runOften(Date.now() + days * 86400000);

  describe('of a condominium', () => {
    let c, books, owner, link, address;
    const start = (body) => visit(link.token, 'POST', '/start', { provider: 'stripe', amount: 100, language: 'fr', ...body });
    before(async () => {
      c = await createCondominium(new Date(Date.now() - 30 * 86400000));
      books = getBooks(c);
      owner = await createUser();
      await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
      await books.write('450-1', '701', 300);
    });

    it('Should work without any provider: only the bank transfer', async () => {
      const links = await getLinks(c);
      expect(links.map(({ num, due }) => [num, due])).to.eql([[1, 300]]);
      [link] = links;
      const { data } = await visit(link.token);
      expect(data).to.include({ name: 'My condominium', due: 300, payable: 300 }).and.deep.include({ providers: [], payments: [] });
      expectCode(await start(), 'connector_missing');
      // Nothing to show to the owner yet
      expect((await api('GET', c.base + '/payments/mine', { token: owner.token })).data).to.eql([]);
      expect(providers.calls).to.have.length(0);
    });

    it('Should only offer the providers when the operator allows it', async () => {
      const getOptions = async () => (await api('GET', c.base + '/payments/options', { token: c.admin.token })).data;
      expect(await getOptions()).to.eql({ online: false });
      expectCode(await connect(c, 'stripe', 'sk_live_123'), 'payment_off');
      config.chargePayments = true;
      expect(await getOptions()).to.eql({ online: true });
      await connect(c, 'stripe', 'sk_live_123');
      expect((await visit(link.token)).data.providers).to.have.length(1);
      config.chargePayments = false;
      expect((await visit(link.token)).data.providers).to.eql([]);
      expectCode(await start(), 'connector_missing');
      config.chargePayments = true;
    });

    it('Should keep the key of a provider secret', async () => {
      expectCode(await connect(c, 'stripe', 'pk_live_1'), 'mail_provider');
      expect((await connect(c, 'stripe', 'sk_live_123')).data).to.eql({ saved: true, test: false });
      const { data, text } = await api('GET', c.base + '/payments/accounts', { token: c.admin.token });
      expect(data.find(({ provider }) => provider === 'stripe')).to.deep.include({ test: false, broken: false, values: {} });
      expect(JSON.stringify(data) + (text || '')).to.not.include('sk_live');
      expect((await connect(c, 'other', 'x')).status).to.equal(404);
      const { credentials } = await context.db.collection('connectors').findOne({ condo: new ObjectId(c.condo._id) });
      expect(credentials).to.not.include('sk_live');
    });

    it('Should give their own link to the co-owners, and refuse the other ones', async () => {
      const { data } = await api('GET', c.base + '/payments/mine', { token: owner.token });
      expect(data).to.eql([{ target: c.estates[0]._id, num: 1, due: 300, token: link.token }]);
      expect((await api('GET', c.base + '/payments/links', { token: owner.token })).status).to.equal(401);
      for (const token of ['x', link.token.slice(0, -1) + (link.token.endsWith('0') ? '1' : '0'), c.estates[1]._id + link.token.slice(24)]) {
        expectCode(await visit(token), 'link_invalid');
      }
    });

    it('Should start a payment, of what is due at most', async () => {
      for (const amount of [0, 0.5, -5, 300.01, 'x']) {
        expectCode(await start({ amount }), 'payment_amount');
      }
      const { data } = await start();
      expect(data.url).to.match(/^https:\/\/checkout\.stripe\.com\//);
      address = data.url;
      // The same page again, instead of a second payment
      expect((await start()).data.url).to.equal(address);
      const [payment] = (await api('GET', c.base + '/payments', { token: c.admin.token })).data;
      expect(payment).to.include({ state: 'created', amount: 100 }).and.not.have.any.keys('url', 'payer');
      expectCode(await api('DELETE', c.base + '/payments/accounts/stripe', { token: c.admin.token }), 'payment_waiting');
      // Coming back does not prove anything
      expect((await visit(link.token, 'POST', '/check', { payment: payment._id })).data.state).to.equal('created');
      expect((await visit(link.token)).data.due).to.equal(300);
    });

    it('Should write a payment once in the books, with its fees', async () => {
      providers.pay(address);
      const [{ _id }] = (await api('GET', c.base + '/payments', { token: c.admin.token })).data;
      const checks = await Promise.all([1, 2, 3].map(() => visit(link.token, 'POST', '/check', { payment: _id })));
      expect(checks.map(({ data }) => data.state)).to.eql(['paid', 'paid', 'paid']);
      expect(await books.getBalances()).to.eql({ '450-1': -200, 701: 300, 461: -98.25, 662: -1.75 });
      expect((await visit(link.token)).data).to.deep.include({ due: 200 }).and.nested.include({ 'payments[0].amount': 100 });
      const notifications = await context.db.collection('notifications').find({ title: 'notif.payment', condo: new ObjectId(c.condo._id) }).toArray();
      expect(notifications).to.have.length(1);
      const entries = (await books.getEntries()).filter(({ linked }) => linked);
      expectCode(await books.call('DELETE', '/accounting/entry/' + entries[0]._id), 'entry_linked');
    });

    it('Should write a refund made with the provider, once', async () => {
      const session = providers.known.get(address.split('/').at(-1));
      session.payment_intent.latest_charge.amount_refunded = 4000;
      const before = providers.calls.length;
      await runLater();
      const sessionId = address.split('/').at(-1);
      expect(providers.calls.slice(before).filter(({ url }) => new URL(url).pathname.endsWith('/sessions/' + sessionId))).to.have.length(1);
      await runLater(4);
      expect(await books.getBalances()).to.eql({ '450-1': -240, 701: 300, 461: -58.25, 662: -1.75 });
      expect((await api('GET', c.base + '/payments', { token: c.admin.token })).data[0]).to.include({ state: 'paid', refunded: 40 });
    });

    it('Should receive the money of the provider in the bank account', async () => {
      const [{ _id: account }] = (await api('GET', c.base + '/bank', { token: c.admin.token })).data;
      const body = new FormData();
      const day = new Date().toISOString().slice(0, 10);
      body.append('file', new Blob(['Date;Libellé;Montant\n' + day + ';VIR STRIPE PAYMENTS;58,25']), 'file.csv');
      await api('POST', c.base + '/bank/account/' + account + '/import', { token: c.admin.token, body });
      const [item] = (await api('GET', c.base + '/bank/account/' + account + '/transactions', { token: c.admin.token })).data;
      expect(item.suggestion).to.eql({ choice: { type: 'payout' }, label: 'Stripe', sure: true });
      const match = (choice) => api('PUT', c.base + '/bank/transaction/' + item._id + '/match', { token: c.admin.token, body: { choice } });
      expect((await match({ type: 'payout', fee: -1 })).status).to.equal(400);
      expect((await match({ type: 'payout', fee: 1 })).status).to.equal(200);
      expect(await books.getBalances()).to.eql({ '450-1': -240, 701: 300, '512-01': -58.25, 662: -2.75, 461: 1 });
      expect((await api('PUT', c.base + '/bank/transaction/' + item._id + '/undo', { token: c.admin.token })).status).to.equal(200);
      expect((await match(item.suggestion.choice)).status).to.equal(200);
      expect(await books.getBalances()).to.eql({ '450-1': -240, 701: 300, '512-01': -58.25, 662: -1.75 });
    });

    it('Should not write what does not match, and tell it', async () => {
      const { url } = (await start({ amount: 50 })).data;
      providers.pay(url, { amount_total: 100 });
      const before = await books.getBalances();
      await runLater(1);
      const [payment] = (await api('GET', c.base + '/payments', { token: c.admin.token })).data;
      expect(payment).to.include({ state: 'created', error: 'payment_mismatch' });
      expect(await books.getBalances()).to.eql(before);
      await context.db.collection('onlinepayments').deleteOne({ _id: new ObjectId(payment._id) });
    });

    it('Should not write the payments of a test account', async () => {
      await connect(c, 'mollie', 'test_1');
      const { url } = (await start({ provider: 'mollie', amount: 50 })).data;
      providers.pay(url);
      const before = await books.getBalances();
      await runLater(1);
      const [payment] = (await api('GET', c.base + '/payments', { token: c.admin.token })).data;
      expect(payment).to.include({ state: 'paid', test: true }).and.not.have.property('booked');
      expect(await books.getBalances()).to.eql(before);
    });

    it('Should divide the fees at the closing, and stop the link with the owner', async () => {
      await books.age();
      const { status, data } = await books.call('PUT', '/accounting/exercise/' + (await context.db.collection('accountingexercices').findOne({ condo: new ObjectId(c.condo._id) }))._id + '/state', { state: 'closed' });
      expect(status, JSON.stringify(data)).to.equal(200);
      // Contested once the year is closed: in the current one
      const session = providers.known.get(address.split('/').at(-1));
      session.payment_intent.latest_charge.amount_refunded = 10000;
      await context.db.collection('onlinepayments').updateMany({}, { $set: { checked: new Date(0) } });
      await runLater(0);
      const [, payment] = (await api('GET', c.base + '/payments', { token: c.admin.token })).data;
      expect(payment.error, JSON.stringify(payment)).to.equal(undefined);
      expect(payment).to.include({ refunded: 100 });
      const buyer = await createUser();
      await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: buyer.email } } });
      expectCode(await visit(link.token), 'link_invalid');
    });
  });

  describe('of several lots', () => {
    it('Should restrict each payment link to the current holding when a joint owner joins', async () => {
      config.chargePayments = true;
      const c = await createCondominium();
      const token = c.admin.token;
      const owner = await createUser();
      const joint = await createUser();
      const [first, second] = c.estates;
      const path = c.base + '/estate/' + first._id;
      await connect(c, 'stripe', 'sk_live_123');
      const mine = async person => (await api('GET', c.base + '/payments/mine', { token: person.token })).data;
      const body = { estateids: [first._id, second._id], type: 'user', user: { email: owner.email } };
      expect((await api('POST', path + '/owner', { token, body })).status).to.equal(200);
      const [original] = await mine(owner);
      expect(original.token).to.equal((await getLinks(c))[0].token);
      const people = [{ key: 'user:' + owner._id }, { email: joint.email }];
      expect((await api('PUT', path + '/joint', { token, body: { people } })).status).to.equal(200);
      expectCode(await visit(original.token), 'link_invalid');
      const links = await mine(owner);
      expect(links).to.have.length(2);
      const shared = await mine(joint);
      expect(shared).to.have.length(1);
      expect(shared).to.eql(links.filter(item => item.target === first._id));
    });

    it('Should collect one payment for two lots, then invalidate the link on a partial sale', async () => {
      config.chargePayments = true;
      const c = await createCondominium(new Date(Date.now() - 30 * 86400000));
      const token = c.admin.token;
      const books = getBooks(c);
      const assign = async (rows) => api('POST', c.base + '/estate/' + rows[0]._id + '/owner', {
        token, body: { estateids: rows.map(row => row._id), type: 'user', user: { email: (await createUser()).email } }
      });
      expect((await assign(c.estates)).status).to.equal(200);
      await connect(c, 'stripe', 'sk_live_123');
      await books.write('450-1', '701', 300);
      await books.write('450-2', '701', 100);
      const links = await getLinks(c);
      expect(links).to.have.length(1);
      const [link] = links;
      expect(link.due).to.equal(400);
      const { data } = await visit(link.token, 'POST', '/start', { provider: 'stripe', amount: 200 });
      providers.pay(data.url);
      const [payment] = (await api('GET', c.base + '/payments', { token })).data;
      await visit(link.token, 'POST', '/check', { payment: payment._id });
      expect(await books.getBalances()).to.include({ '450-1': -150, '450-2': -50, 461: -198.25, 662: -1.75 });
      providers.known.get(data.url.split('/').at(-1)).payment_intent.latest_charge.amount_refunded = 4000;
      await runLater();
      expect(await books.getBalances()).to.include({ '450-1': -180, '450-2': -60 });
      await assign(c.estates.slice(1));
      expectCode(await visit(link.token), 'link_invalid');
    });
  });

  describe('of an SCI', () => {
    let c, link;
    before(async () => {
      config.chargePayments = true;
      c = await createSCI();
      const { data: lease } = await c.f('POST', '/lease', { property: c.property._id, tenants: [{ firstname: 'Tom', lastname: 'Tenant', email: 'tom@test.com' }], startdate: YEAR + '-12-01', callsfrom: YEAR + '-12-01', enddate: YEAR + '-12-31', paymentday: 1, deposit: 0, rent: 500, charges: 50 });
      expect(lease._id).to.be.a('string');
      await connect(c, 'mollie', 'live_1');
      [link] = await getLinks(c);
    });
    const getCodes = async () => {
      const { data: numbers } = await api('GET', c.base + '/accounting/numbers', { token: c.admin.token });
      const entries = await context.db.collection('accountingentries').find({ condo: new ObjectId(c.condo._id), state: 'confirmed' }).toArray();
      const result = {};
      entries.flatMap(({ splits }) => splits).forEach(({ accountnumber, debit = 0, credit = 0 }) => {
        const { code } = numbers.find(({ _id }) => _id === accountnumber.toString());
        result[code] = Math.round(((result[code] || 0) + credit - debit) * 100) / 100;
      });
      return Object.fromEntries(Object.entries(result).filter(([, amount]) => amount));
    };

    it('Should pay a rent, then receive the money without the fees', async () => {
      expect(link).to.include({ label: 'Tom Tenant', due: 550 });
      const { url } = (await visit(link.token, 'POST', '/start', { provider: 'mollie', amount: 550 })).data;
      providers.pay(url);
      await runLater(1);
      expect((await visit(link.token)).data).to.include({ due: 0, payable: 0 });
      expect(await getCodes()).to.include({ 467: -550 }).and.not.have.property('512-01');
      const { data: operations } = await c.f('GET', '/operations');
      const rent = operations.find(({ online }) => online);
      expectCode(await c.f('DELETE', '/operation/' + rent._id), 'operation_online');
      expectCode(await c.f('PUT', '/operation/' + rent._id, { amount: 1 }), 'operation_online');

      const [{ _id: account }] = (await api('GET', c.base + '/bank', { token: c.admin.token })).data;
      const body = new FormData();
      body.append('file', new Blob(['Date;Libellé;Montant\n' + new Date().toISOString().slice(0, 10) + ';STICHTING MOLLIE;543,20']), 'file.csv');
      await api('POST', c.base + '/bank/account/' + account + '/import', { token: c.admin.token, body });
      const [item] = (await api('GET', c.base + '/bank/account/' + account + '/transactions', { token: c.admin.token })).data;
      expect(item.suggestion).to.eql({ choice: { type: 'payout' }, label: 'Mollie', sure: false });
      const res = await api('PUT', c.base + '/bank/transaction/' + item._id + '/match', { token: c.admin.token, body: { choice: { type: 'payout', fee: 6.8 } } });
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
      expect(await getCodes()).to.include({ '512-01': -543.2, 627: -6.8 }).and.not.have.property('467');
      expect((await c.f('GET', '/categories')).data.map(({ key }) => key)).to.not.include('online_payout');
      expect((await api('PUT', c.base + '/bank/transaction/' + item._id + '/undo', { token: c.admin.token })).status).to.equal(200);
      expect(await getCodes()).to.include({ 467: -550 }).and.not.have.property('627');

      // A dispute, then it is won
      const payments = context.db.collection('onlinepayments');
      const filter = { condo: new ObjectId(c.condo._id) };
      for (const [refunded, due] of [[550, 550], [0, 0]]) {
        await payments.updateOne(filter, { $set: { refunded } });
        await container.get('payment').record(await payments.findOne(filter), false);
        expect((await visit(link.token)).data.due).to.equal(due);
      }
      expect(await getCodes()).to.include({ 467: -550 });
    });
  });
});
