import { expect } from 'chai';

const iso = (value) => new Date(value).toISOString();

describe('Payment providers and invoice platforms', () => {
  let stripe, mollie, paypal, superpdp, b2brouter, cii;
  let calls;
  const realfetch = globalThis.fetch;
  before(async () => {
    [stripe, mollie, paypal] = await Promise.all(['stripe', 'mollie', 'paypal'].map((name) => import('../../modules/' + name + '/index.js')));
    [superpdp, b2brouter, cii] = await Promise.all(['modules/superpdp/index', 'modules/b2brouter/index', 'services/einvoice/cii'].map((name) => import('../../' + name + '.js')));
  });
  afterEach(() => {
    globalThis.fetch = realfetch;
  });
  const answer = (handler) => {
    calls = [];
    globalThis.fetch = async (url, options = {}) => {
      calls.push({ url: String(url), ...options });
      const { status = 200, body } = await handler(String(url), options);
      return new Response(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body), { status });
    };
  };
  const payment = { id: 'p1', amount: 120.5, label: 'Lot 1', name: 'Condo', returnUrl: 'https://a.test/back', cancelUrl: 'https://a.test/back', language: 'fr' };

  it('Should create a payment with Stripe, once', async () => {
    answer(() => ({ body: { id: 'cs_1', url: 'https://checkout.stripe.com/x' } }));
    expect(await stripe.default.create({ key: 'sk_test_1' }, payment)).to.eql({ reference: 'cs_1', url: 'https://checkout.stripe.com/x' });
    const [{ url, body, headers }] = calls;
    expect(url).to.equal('https://api.stripe.com/v1/checkout/sessions');
    expect(headers).to.include({ 'Idempotency-Key': 'p1', Authorization: 'Bearer sk_test_1' });
    expect(Object.fromEntries(body)).to.include({ mode: 'payment', client_reference_id: 'p1', 'line_items[0][price_data][unit_amount]': '12050', 'line_items[0][price_data][currency]': 'eur', 'payment_intent_data[metadata][syncoop]': 'p1' });
    expect([...body.keys()]).to.not.include('customer_email');
    expect(stripe.default.isTest({ key: 'rk_test_1' })).to.equal(true);
    expect(stripe.default.isTest({ key: 'sk_live_1' })).to.equal(false);
    expect(() => stripe.default.checkFields({ key: 'pk_live_1' })).to.throw();
  });

  it('Should read the state, the fees and the disputes of Stripe', async () => {
    const session = { status: 'complete', payment_status: 'paid', client_reference_id: 'p1', amount_total: 12050, currency: 'eur', created: 1000 };
    const charge = { created: 2000, amount_refunded: 0, disputed: true, payment_method_details: { type: 'card' }, balance_transaction: { currency: 'eur', fee: 206 } };
    answer((url) => ({ body: url.includes('/disputes') ? { data: [{ balance_transactions: [{ amount: -12050, fee: 2000 }] }] } : { ...session, payment_intent: { id: 'pi_1', status: 'succeeded', latest_charge: charge } } }));
    const status = await stripe.default.getStatus({ key: 'sk_test_1' }, 'cs_1');
    expect(status).to.deep.include({ state: 'paid', id: 'p1', amount: 120.5, currency: 'EUR', refunded: 120.5, fee: 22.06, method: 'card' });
    expect(calls[1].url).to.include('payment_intent=pi_1');
    expect(stripe.readSession({ ...session, payment_status: 'unpaid', payment_intent: { status: 'processing' } }).state).to.equal('pending');
    expect(stripe.readSession({ ...session, payment_status: 'unpaid', payment_intent: { status: 'requires_payment_method' } }).state).to.equal('failed');
    expect(stripe.readSession({ ...session, status: 'open', payment_status: 'unpaid' }).state).to.equal('created');
    // A dispute which was won
    expect(stripe.readSession({ ...session, payment_intent: { latest_charge: charge } }, [{ balance_transactions: [{ amount: -12050, fee: 2000 }, { amount: 12050, fee: 0 }] }]).refunded).to.equal(0);
  });

  it('Should use Mollie, and give its refusal', async () => {
    answer(() => ({ body: { id: 'tr_1', _links: { checkout: { href: 'https://www.mollie.com/x' } } } }));
    expect(await mollie.default.create({ key: 'test_1' }, payment)).to.eql({ reference: 'tr_1', url: 'https://www.mollie.com/x' });
    expect(JSON.parse(calls[0].body)).to.deep.include({ amount: { currency: 'EUR', value: '120.50' }, metadata: { syncoop: 'p1' }, locale: 'fr_FR' });
    const paid = { status: 'paid', metadata: { syncoop: 'p1' }, amount: { value: '120.50', currency: 'EUR' }, paidAt: '2026-05-01T10:00:00Z', method: 'creditcard', amountRefunded: { value: '20.10' }, amountChargedBack: { value: '0.20' } };
    expect(mollie.readPayment(paid)).to.deep.include({ state: 'paid', id: 'p1', amount: 120.5, refunded: 20.3 }).and.not.have.property('fee');
    expect(mollie.readPayment({ ...paid, status: 'open' }).state).to.equal('created');
    answer(() => ({ status: 401, body: { detail: 'Missing key' } }));
    expect(await mollie.default.check({ key: 'live_1' }).catch((error) => error)).to.deep.include({ code: 'mail_provider', details: { reason: 'Missing key' } });
  });

  it('Should capture an order approved with PayPal, once', async () => {
    const credentials = { test: true, client: 'c', secret: 's' };
    const unit = { custom_id: 'p1', amount: { value: '120.50', currency_code: 'EUR' } };
    const capture = { status: 'COMPLETED', create_time: '2026-05-01T10:00:00Z', amount: unit.amount, seller_receivable_breakdown: { paypal_fee: { value: '3.84', currency_code: 'EUR' } } };
    let status = 'APPROVED';
    const handler = (url, { method }) => {
      if (url.endsWith('/token')) return { body: { access_token: 't' } };
      if (method === 'POST') status = 'COMPLETED';
      return { body: { id: 'o1', status, create_time: '2026-05-01T09:00:00Z', purchase_units: [{ ...unit, ...(status === 'COMPLETED' && { payments: { captures: [capture] } }) }] } };
    };
    answer(handler);
    expect(await paypal.default.getStatus(credentials, 'o1', 'p1')).to.deep.include({ state: 'paid', id: 'p1', amount: 120.5, fee: 3.84, refunded: 0 });
    const captures = calls.filter(({ url }) => url.endsWith('/capture'));
    expect(captures).to.have.length(1);
    expect(captures[0].headers['PayPal-Request-Id']).to.equal('capture-p1');
    expect(calls[0].url).to.equal('https://api-m.sandbox.paypal.com/v1/oauth2/token');
    answer((url, options) => (url.endsWith('/capture') ? { status: 422, body: { details: [{ issue: 'INSTRUMENT_DECLINED', description: 'Declined' }] } } : handler(url, { ...options, method: 'GET' })));
    status = 'APPROVED';
    expect(await paypal.default.getStatus(credentials, 'o1', 'p1')).to.include({ state: 'failed', reason: 'Declined' });
    expect(paypal.readOrder({ status: 'CREATED', create_time: iso(Date.now()), purchase_units: [unit] }).state).to.equal('created');
    expect(paypal.readOrder({ status: 'CREATED', create_time: '2026-01-01T00:00:00Z', purchase_units: [unit] }).state).to.equal('expired');
    expect(paypal.readOrder({ status: 'COMPLETED', purchase_units: [{ ...unit, payments: { captures: [{ ...capture, status: 'PARTIALLY_REFUNDED' }], refunds: [{ status: 'COMPLETED', amount: { value: '20' } }] } }] })).to.include({ state: 'paid', refunded: 20 });
  });

  const seller = { name: 'SCI A & B', siren: '552100554', address: { street: '1 rue A', postalcode: '67000', city: 'Strasbourg', country: 'FR' } };
  const invoice = {
    number: '2026-0001', date: '2026-12-01', duedate: '2026-12-05', from: '2026-12-01', to: '2026-12-31', seller, buyer: { name: 'Shop', siren: '732829320' }, rate: 20, vat: 220.07, iban: 'FR7630006000011234567890189',
    lines: [{ label: 'Loyer', amount: 1000.33 }, { label: 'Charges', amount: 100 }]
  };

  it('Should write an invoice with everything the platforms ask', () => {
    const xml = cii.buildInvoice(invoice);
    for (const text of ['<ram:ID>S1</ram:ID>', '<ram:ID>urn:cen.eu:en16931:2017</ram:ID>', '<ram:TypeCode>380</ram:TypeCode>', 'SCI A &amp; B', '<ram:ID schemeID="0002">552100554</ram:ID>', '<ram:URIID schemeID="0225">732829320</ram:URIID>', '<ram:ID schemeID="VA">FR' + cii.getVatNumber('552100554').slice(2) + '</ram:ID>',
      '<ram:SubjectCode>PMT</ram:SubjectCode>', '<ram:SubjectCode>PMD</ram:SubjectCode>', '<ram:SubjectCode>AAB</ram:SubjectCode>', '<ram:BasisAmount>1100.33</ram:BasisAmount>', '<ram:GrandTotalAmount>1320.40</ram:GrandTotalAmount>', '<ram:IBANID>FR7630006000011234567890189</ram:IBANID>', '20261205']) {
      expect(xml).to.include(text);
    }
  });

  it('Should write a credit note with positive amounts, without the empty lines', () => {
    const xml = cii.buildInvoice({ ...invoice, vat: -10.1, lines: [{ label: 'Loyer', amount: 0 }, { label: 'Charges', amount: -50.5 }], preceding: { number: '2026-0000', date: '2026-11-01' } });
    expect(xml).to.include('<ram:TypeCode>381</ram:TypeCode>').and.include('<ram:GrandTotalAmount>60.60</ram:GrandTotalAmount>').and.include('<ram:IssuerAssignedID>2026-0000</ram:IssuerAssignedID>').and.not.include('>-');
    expect(xml.match(/IncludedSupplyChainTradeLineItem>/g)).to.have.length(2);
  });

  it('Should use SUPER PDP', async () => {
    const credentials = { client: 'c', secret: 's' };
    const received = { id: 7, en_invoice: { number: 'F1', issue_date: '2026-10-01', payment_due_date: '2026-10-31', type_code: '380', seller: { name: 'EDF', legal_registration_identifier: { value: '552081317' } }, totals: { total_with_vat: '120.00', total_vat_amount: { value: '20.00' } } } };
    answer((url) => {
      if (url.endsWith('/token')) return { body: { access_token: 't' } };
      if (url.endsWith('/companies/me')) return { body: { env: 'production', number: '552100554' } };
      if (url.includes('direction=in')) return { body: { data: [received], has_after: false } };
      return { body: { id: 5, events: [{ id: 2, status_code: 'fr:210', status_text: 'Refused', created_at: '2026-10-02T00:00:00Z', details: [{ reason: 'TX_TVA_ERR', notes: [{ contents: [{ content: 'Wrong rate' }] }] }] }, { id: 1, status_code: 'fr:200', created_at: '2026-10-01T00:00:00Z' }, { id: 3, status_code: 'ppf:x', created_at: '2026-10-03T00:00:00Z' }] } };
    });
    expect(await superpdp.default.check(credentials, '552100554')).to.eql({ test: false });
    expect((await superpdp.default.check(credentials, '111111111').catch((error) => error)).code).to.equal('mail_provider');
    expect(await superpdp.default.send(credentials, { id: 'e1', xml: '<a/>' })).to.eql({ reference: '5' });
    expect(calls.at(-1)).to.deep.include({ url: 'https://api.superpdp.tech/v1.beta/invoices?external_id=e1', body: '<a/>' });
    expect(await superpdp.default.getStatus(credentials, '5')).to.deep.include({ state: 'refused', reason: 'TX_TVA_ERR - Wrong rate' });
    const [found] = await superpdp.default.getReceived(credentials, ['3', '6']);
    expect(calls.at(-1).url).to.include('starting_after_id=6');
    expect(found).to.deep.include({ reference: '7', number: 'F1', total: 120, vat: 20, credit: false }).and.nested.include({ 'partner.name': 'EDF', 'partner.siren': '552081317' });
    await superpdp.default.collect(credentials, '5', { amount: 60, date: new Date('2026-10-05'), rate: 20 });
    expect(JSON.parse(calls.at(-1).body)).to.eql({ invoice_id: 5, status_code: 'fr:212', details: [{ reported_data: [{ type_code: 'MEN', amount: '60.00', currency_code: 'EUR', date: '2026-10-05', value_percent: '20.00' }] }] });
  });

  it('Should use B2Brouter', async () => {
    const credentials = { test: true, key: 'k', account: '9' };
    answer((url) => {
      if (url.includes('ReceivedInvoice')) return { body: { invoices: [{ id: 1 }, { id: 2 }], meta: { total_count: 2 } } };
      if (url.endsWith('/invoices/2')) return { body: { invoice: { id: 2, number: 'F2', date: '2026-10-01', total: 120, subtotal: 100, contact: { name: 'EDF', tin_value: 'FR1' }, state: 'received' } } };
      return { status: 201, body: { invoice: { id: 5, state: 'sending' } } };
    });
    expect(await b2brouter.default.send(credentials, { xml: '<a/>' })).to.include({ reference: '5', state: 'sending' });
    expect(calls[0].url).to.equal('https://api-staging.b2brouter.net/accounts/9/invoices/import?issued=true&send_after_import=true');
    expect(await b2brouter.default.getReceived(credentials, ['1'])).to.have.length(1);
    expect(calls.filter(({ url }) => /invoices\/\d/.test(url))).to.have.length(1);
    expect(b2brouter.readState({ state: 'refused', refuse_reason: 'Wrong', state_updated_at: '2026-10-01T00:00:00Z' })).to.deep.include({ state: 'refused', reason: 'Wrong' });
    answer(() => ({ status: 422, body: { errors: [{ message: 'BT-10 missing' }] } }));
    expect((await b2brouter.default.send(credentials, { xml: '<a/>' }).catch((error) => error)).details.reason).to.equal('BT-10 missing');
  });
});
