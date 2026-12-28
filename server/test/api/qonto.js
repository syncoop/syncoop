import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { useProviders } from '../connectors.js';
import { api } from '../helpers.js';
import { createPDF } from '../pdf.js';
import { YEAR, createSCI } from '../sci.js';
import { context } from '../setup.js';

const SIREN = '552100554';
const IBAN = 'FR7630006000011234567890189';
const KEY = { login: 'sci-1', key: 'first-key' };
const address = { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };

/** The bank and platform, with one organisation. */
function createQonto() {
  const state = {
    keys: ['first-key'], settings: { sending_status: 'enabled', receiving_status: 'enabled' }, accounts: [{ id: 'b1', iban: IBAN, currency: 'EUR', status: 'active', name: 'Main', balance: 1234.56 }], transactions: [], received: [], events: [], imported: [], sent: [], paid: [], rejected: [], refusal: false
  };
  const { calls, stop } = useProviders((address_, { method, body, headers }) => {
    const { hostname, pathname, searchParams } = new URL(address_);
    if (hostname.endsWith('amazonaws.com')) {
      expect(headers?.Authorization).to.equal(undefined);
      return { body: createPDF('Received') };
    }
    const [login, key] = headers.Authorization.split(':');
    if (login !== 'sci-1' || !state.keys.includes(key)) return { status: 401, body: { errors: [{ code: 'unauthorized', detail: 'Invalid credentials' }] } };
    const path = pathname.replace('/v2', '');
    if (path === '/organization') return { body: { organization: { legal_number: SIREN + '00013', bank_accounts: state.accounts } } };
    if (path === '/einvoicing/settings') return { body: state.settings };
    if (path === '/transactions') {
      expect(searchParams.get('bank_account_id')).to.equal('b1');
      const page = Number(searchParams.get('page'));
      return { body: { transactions: state.transactions.slice(page - 1, page), meta: { next_page: page < state.transactions.length ? page + 1 : null } } };
    }
    if (path === '/supplier_invoices') {
      expect(searchParams.getAll('filter[source][]')).to.eql(['e_invoicing']);
      return { body: { supplier_invoices: state.received, meta: { next_page: null } } };
    }
    if (path.endsWith('/reject')) return state.rejected.push(JSON.parse(body)), {};
    if (path.startsWith('/supplier_invoices/')) return { body: { supplier_invoice: { attachment_id: 'a1' } } };
    if (path === '/attachments/a1') return { body: { attachment: { url: 'https://qonto.s3.eu-central-1.amazonaws.com/a.pdf?X-Amz-Signature=1' } } };
    if (path === '/client_invoices/bulk') return state.imported.push(body), { body: { client_invoices: [{ invoice_id: 'i' + state.imported.length }] } };
    if (path.endsWith('/send_by_einvoice')) return state.refusal ? { status: 403, body: { errors: [{ code: 'forbidden', detail: 'Not in the directory' }] } } : (state.sent.push(path.split('/')[2]), {});
    if (path.endsWith('/mark_as_paid')) return state.paid.push(JSON.parse(body)), {};
    return method === 'GET' ? { body: { client_invoice: { einvoicing_lifecycle_events: state.events } } } : { status: 404 };
  });
  return { state, calls, stop };
}
const transaction = (id, side, amount, label, day, values = {}) => ({ id, side, amount, label, settled_at: YEAR + '-' + day + 'T23:30:00.000Z', emitted_at: YEAR + '-' + day + 'T10:00:00.000Z', ...values });

describe('Qonto', () => {
  let container, documents, renderPDF, qonto, state, c;
  const f = (method, path, body = undefined) => api(method, c.base + path, { token: c.admin.token, body });
  const ok = async (method, path, body) => {
    const { status, data } = await f(method, path, body);
    expect(status, method + ' ' + path + ' ' + JSON.stringify(data)).to.equal(200);
    return data;
  };
  const getAccounts = async () => (await ok('GET', '/bank')).map(({ sync, iban }) => ({ sync, iban }));

  before(async () => {
    ({ default: container } = await import('../../container.js'));
    documents = container.get('document');
    ({ renderPDF } = documents);
    documents.renderPDF = async () => createPDF('Invoice');
    qonto = createQonto();
    ({ state } = qonto);
    c = await createSCI({ company: { siren: SIREN, vat: 'quarter', address } });
  });
  after(async () => {
    documents.renderPDF = renderPDF;
    qonto.stop();
    // Hourly invoice jobs in later suites visit every connected company.
    if (c) {
      await context.db.collection('connectors').deleteOne({ condo: new ObjectId(c.condo._id), kind: 'einvoice', provider: 'qonto' });
    }
  });

  it('Should refuse a wrong key, or the one of another company or of other accounts', async () => {
    expectCode(await f('PUT', '/bank/providers/qontobank', { ...KEY, key: 'wrong' }), 'mail_provider');
    const other = await createSCI();
    expectCode(await api('PUT', other.base + '/bank/providers/qontobank', { token: other.admin.token, body: KEY }), 'mail_provider');
    const [{ _id }] = await ok('GET', '/bank');
    await ok('PUT', '/bank/account/' + _id, { label: 'Bank', iban: 'DE89370400440532013000' });
    expectCode(await f('PUT', '/bank/providers/qontobank', KEY), 'bank_other');
    await ok('PUT', '/bank/account/' + _id, { label: 'Bank' });
    // Without an IBAN here, nobody knows which one it is
    state.accounts.push({ ...state.accounts[0], id: 'b2', iban: 'FR1420041010050500013M02606' });
    expectCode(await f('PUT', '/bank/providers/qontobank', KEY), 'bank_iban');
    state.accounts.pop();
    expect((await ok('GET', '/bank/sync')).keys).to.eql([{ provider: 'qontobank', name: 'Qonto', usable: false }]);
    expect(await context.db.collection('connectors').countDocuments({ condo: new ObjectId(c.condo._id) })).to.equal(0);
  });

  it('Should read the account with the key only, whatever the plan', async () => {
    state.transactions = [
      transaction('t1', 'credit', 550, 'Tom Tenant', '03-01', { reference: 'RENT MARCH', income: { counterparty_account_number: IBAN, counterparty_account_number_format: 'IBAN' } }), transaction('t2', 'debit', 85.4, 'WATER', '03-04')
    ];
    expect(await ok('PUT', '/bank/providers/qontobank', KEY)).to.eql({ saved: true, linked: 1 });
    const [{ sync, iban }] = await getAccounts();
    expect(iban).to.equal(IBAN);
    expect(sync).to.include({ provider: 'qontobank', bank: 'Qonto' }).and.not.have.property('error');
    const [{ _id, bank }] = await ok('GET', '/bank');
    expect(bank.balance).to.equal(1234.56);
    const list = await ok('GET', '/bank/account/' + _id + '/transactions');
    // The days are the ones in France
    expect(list.map(({ amount, label, date, valuedate }) => [amount, label, date.slice(5, 10), valuedate.slice(5, 10)]).sort((a, b) => b[0] - a[0])).to.eql([[550, 'Tom Tenant RENT MARCH', '03-02', '03-01'], [-85.4, 'WATER', '03-05', '03-04']]);
    expect(await ok('POST', '/bank/account/' + _id + '/sync')).to.include({ created: 0, known: 2 });
  });

  it('Should use the same key for the invoices, without sending it back', async () => {
    const accounts = await ok('GET', '/einvoices/accounts');
    const found = accounts.find(({ provider }) => provider === 'qonto');
    expect(found).to.deep.include({ shared: true, choice: false, values: { login: 'sci-1' } }).and.not.have.property('connected');
    expect(JSON.stringify(accounts)).to.not.include('first-key');
    state.settings = { sending_status: 'disabled', receiving_status: 'disabled' };
    expectCode(await f('PUT', '/einvoices/accounts/qonto', { login: 'sci-1' }), 'mail_provider');
    state.settings = { sending_status: 'enabled', receiving_status: 'enabled' };
    expect(await ok('PUT', '/einvoices/accounts/qonto', { login: 'sci-1' })).to.eql({ saved: true, test: false });
  });

  it('Should stop when the key is refused, tell it once, and start again with a new one', async () => {
    state.keys = ['new'];
    const count = () => context.db.collection('notifications').countDocuments({ condo: new ObjectId(c.condo._id), title: 'notif.bankended' });
    await container.get('bank').synchronizeAll();
    const [{ sync }] = await getAccounts();
    expect(sync.error).to.equal('bank_key');
    const told = await count();
    expect(told).to.be.greaterThan(0);
    await container.get('bank').synchronizeAll();
    expect(await count()).to.equal(told);
    // Given for the invoices, it is also the one of the bank
    await ok('PUT', '/einvoices/accounts/qonto', { login: 'sci-1', key: 'new' });
    await container.get('bank').synchronizeAll();
    expect((await getAccounts())[0].sync).to.not.have.property('error');
  });

  describe('for the invoices', () => {
    let lease, call;
    const read = () => ok('POST', '/einvoices/read');
    const getSent = async () => (await ok('GET', '/einvoices?direction=out'))[0];
    before(async () => {
      const { data: shop } = await c.f('POST', '/property', { label: 'Shop', type: 'commercial', address });
      ({ data: lease } = await c.f('POST', '/lease', { property: shop._id, tenants: [{ firstname: 'Tom', lastname: 'Tenant' }], business: { name: 'Boutique & Co', siren: '732829320' }, startdate: YEAR + '-01-01', callsfrom: YEAR + '-01-01', enddate: YEAR + '-01-31', paymentday: 1, deposit: 0, rent: 1000, charges: 100, vat: 20 }));
      ({ calls: [call] } = (await c.f('GET', '/lease/' + lease._id)).data);
    });

    it('Should give a Factur-X file, that this application can read', async () => {
      const response = await fetch(context.baseUrl + c.base + '/einvoices/call/' + call._id + '?format=pdf', { headers: { Authorization: 'Bearer ' + c.admin.token } });
      expect(response.headers.get('content-type')).to.include('application/pdf');
      const content = Buffer.from(await response.arrayBuffer());
      const [{ usePDF }, { readElectronic }] = await Promise.all([import('../../services/invoice/pdf.js'), import('../../services/invoice/electronic.js')]);
      expect(await usePDF(content, (pdf) => readElectronic(pdf, {}))).to.include({ number: call.number, siren: SIREN, total: 1320, vat: 220 });
      const { headers } = await f('GET', '/einvoices/call/' + call._id);
      expect(headers.get('content-type')).to.include('application/xml');
    });

    it('Should not add the invoice twice when it could not be sent', async () => {
      state.refusal = true;
      expect(await ok('POST', '/einvoices/call/' + call._id)).to.include({ state: 'failed', reason: 'Not in the directory', reference: 'i1' });
      state.refusal = false;
      expect(await ok('POST', '/einvoices/call/' + call._id)).to.include({ state: 'sending', reference: 'i1' });
      expect([state.imported.length, state.sent]).to.eql([1, ['i1']]);
      const file = Buffer.from(await state.imported[0].get('client_invoices').arrayBuffer());
      expect(file.subarray(0, 5).toString()).to.equal('%PDF-');
      expectCode(await f('POST', '/einvoices/call/' + call._id), 'einvoice_sent');
    });

    it('Should follow it, and tell when it is entirely paid', async () => {
      const at = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
      state.events = [{ status_code: 202, timestamp: at(5) }, { status_code: 200, timestamp: at(10) }, { status_code: 214, timestamp: at(1) }];
      await read();
      expect(await getSent()).to.include({ state: 'delivered' });
      await c.operate('rent', 500, { lease: lease._id, date: YEAR + '-01-10' });
      await read();
      expect(state.paid).to.eql([]);
      await c.operate('rent', 820, { lease: lease._id, date: YEAR + '-01-12' });
      await read();
      await read();
      expect(state.paid).to.eql([{ paid_at: YEAR + '-01-12' }]);
      state.events.push({ status_code: 210, timestamp: at(0), reason: 'DOUBLON', reason_message: 'Twice' });
      await read();
      expect(await getSent()).to.include({ state: 'refused', reason: 'DOUBLON - Twice' });
    });

    it('Should only receive the electronic invoices which are complete', async () => {
      const received = (id, values = {}) => ({ id, is_einvoice: true, invoice_number: 'F' + id, issue_date: YEAR + '-03-01', due_date: YEAR + '-03-31', total_amount: { value: '120.00' }, total_tax_amount: { value: '20.00' }, supplier_name: 'EDF', seller: { name: 'EDF SA', tin: '55208131766522', vat_number: 'FR03552081317' }, iban: null, ...values });
      state.received = [received('r1'), received('r2', { total_amount: null }), received('r3', { is_einvoice: false }), received('r4', { is_credit_note: true, total_amount: { value: '-12.00' }, total_tax_amount: { value: '-2.00' } })];
      expect(await read()).to.eql({ received: 2 });
      expect(await read()).to.eql({ received: 0 });
      const list = await ok('GET', '/einvoices?direction=in');
      const [invoice, credit] = ['r1', 'r4'].map((reference) => list.find((item) => item.reference === reference));
      expect(invoice).to.deep.include({ number: 'Fr1', total: 120, vat: 20, credit: false, partner: { name: 'EDF SA', siren: '552081317', vat: 'FR03552081317' } });
      expect(credit).to.include({ credit: true, total: 12, vat: 2 });
      expect((await f('GET', '/einvoices/' + invoice._id + '/file')).headers.get('content-type')).to.include('application/pdf');
      await ok('PUT', '/einvoices/' + credit._id + '/refuse', { code: 'DOUBLON', text: 'Déjà reçue' });
      expect(state.rejected).to.eql([{ supplier_invoice: { declined_note: 'Déjà reçue', declined_reason_code: 'DOUBLON' } }]);
    });
  });

  it('Should forget the key with the last account, and keep the one of the invoices', async () => {
    const [{ _id }] = await ok('GET', '/bank');
    await ok('DELETE', '/bank/account/' + _id + '/connection');
    expect((await ok('GET', '/bank/sync')).keys[0].usable).to.equal(false);
    expect((await ok('GET', '/einvoices/accounts')).find(({ provider }) => provider === 'qonto')).to.have.property('connected');
    await ok('PUT', '/bank/providers/qontobank', { login: 'sci-1' });
    await ok('DELETE', '/bank/providers/qontobank');
    expect((await getAccounts())[0]).to.eql({ iban: IBAN, sync: undefined });
  });
});
