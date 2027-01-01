import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium } from '../helpers.js';
import { createPDF } from '../pdf.js';
import { context } from '../setup.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

const SIREN = '552100554';
const address = { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };

/** SUPER PDP, with what it received and what is waiting for the condominium. */
function createPlatform() {
  const state = { sent: [], events: new Map(), received: [], posted: [], refusal: undefined };
  const { calls, stop } = useProviders((url, { method, body }) => {
    if (url.endsWith('/oauth2/token')) return { body: { access_token: 't' } };
    if (url.endsWith('/companies/me')) return { body: { env: 'production', number: SIREN } };
    if (url.includes('/invoices?external_id')) {
      if (state.refusal) return { status: 400, body: { message: state.refusal } };
      state.sent.push(body);
      return { body: { id: 100 + state.sent.length } };
    }
    if (url.endsWith('/invoice_events')) {
      state.posted.push(JSON.parse(body));
      return { body: {} };
    }
    if (url.includes('direction=in')) {
      const after = Number(new URL(url).searchParams.get('starting_after_id'));
      return { body: { data: state.received.filter(({ id }) => id > after), has_after: false } };
    }
    if (url.includes('format=factur-x')) return { body: createPDF('Invoice') };
    return method === 'GET' ? { body: { events: state.events.get(url.split('/').at(-1)) || [] } } : {};
  });
  return { state, calls, stop };
}

const connect = (c, body = { client: 'c', secret: 's' }, provider = 'superpdp') => api('PUT', c.base + '/einvoices/accounts/' + provider, { token: c.admin.token, body });
const getInvoice = (id, values = {}) => ({
  id, en_invoice: { number: 'F' + id, issue_date: new Date().toISOString().slice(0, 10), type_code: '380', seller: { name: 'EDF', legal_registration_identifier: { value: '552081317' } }, totals: { total_with_vat: '120.00', total_vat_amount: { value: '20.00' } }, ...values }
});

describe('Electronic invoices', () => {
  let container, platform;
  before(async () => {
    ({ default: container } = await import('../../container.js'));
    platform = createPlatform();
  });
  after(() => platform.stop());

  describe('of an SCI', () => {
    let c, lease, call;
    const f = (method, path = '', body = undefined) => api(method, c.base + '/einvoices' + path, { token: c.admin.token, body });
    const run = () => container.get('einvoice').runHourly();
    before(async () => {
      c = await createSCI({ company: { siren: SIREN, vat: 'quarter', address } });
      const { data: shop } = await c.f('POST', '/property', { label: 'Shop', type: 'commercial', address });
      // Both January payments must already be in the past, even when the suite runs on January 1.
      ({ data: lease } = await c.f('POST', '/lease', { property: shop._id, tenants: [{ firstname: 'Tom', lastname: 'Tenant' }], business: { name: 'Boutique & Co', siren: '732829320' }, startdate: YEAR + '-01-01', callsfrom: YEAR + '-01-01', enddate: YEAR + '-01-31', paymentday: 1, deposit: 0, rent: 1000, charges: 100, vat: 20 }));
      ({ calls: [call] } = (await c.f('GET', '/lease/' + lease._id)).data);
      expect(call).to.include({ vat: 220, number: YEAR + '-0001' });
    });

    it('Should give the file without any platform, and send nothing', async () => {
      const { data, headers } = await f('GET', '/call/' + call._id);
      expect(headers.get('content-type')).to.include('application/xml');
      expect(data).to.include('<ram:GrandTotalAmount>1320.00</ram:GrandTotalAmount>').and.include('Boutique &amp; Co').and.include('FR').and.include(YEAR + '-0001');
      expectCode(await f('POST', '/call/' + call._id), 'connector_missing');
      expectCode(await f('POST', '/read'), 'connector_missing');
      await run();
      expect(platform.calls).to.have.length(0);
      const { data: other } = await c.f('POST', '/lease', { property: c.property._id, tenants: [{ firstname: 'A', lastname: 'B' }], startdate: NEXT + '-01-01', callsfrom: NEXT + '-01-01', enddate: NEXT + '-01-31', paymentday: 1, deposit: 0, rent: 500, charges: 0 });
      const [{ _id }] = (await c.f('GET', '/lease/' + other._id)).data.calls;
      expectCode(await f('GET', '/call/' + _id), 'einvoice_data');
    });

    it('Should only use one platform, of the same company', async () => {
      expect((await connect(c)).data).to.eql({ saved: true, test: false });
      expectCode(await connect(c, { key: 'k', account: '1' }, 'b2brouter'), 'einvoice_platform');
      const other = await createSCI();
      expectCode(await connect(other), 'mail_provider');
    });

    it('Should send an invoice once, and again when it was rejected', async () => {
      platform.state.refusal = 'BR-FR-05';
      expect((await f('POST', '/call/' + call._id)).data).to.include({ state: 'failed', reason: 'BR-FR-05' });
      platform.state.refusal = undefined;
      const results = await Promise.all([f('POST', '/call/' + call._id), f('POST', '/call/' + call._id)]);
      expect(results.map(({ status }) => status).sort()).to.eql([200, 422]);
      expect(platform.state.sent).to.have.length(1);
      const { data } = await f('GET', '?direction=out');
      expect(data).to.have.length(1);
      expect(data[0]).to.include({ state: 'sending', reference: '101', total: 1320, vat: 220, number: YEAR + '-0001' });
      expectCode(await c.f('DELETE', '/lease/' + lease._id), 'invoice_issued');
    });

    it('Should follow it, and declare its payments', async () => {
      platform.state.events.set('101', [{ id: 1, status_code: 'fr:200', status_text: 'Submitted', created_at: new Date().toISOString() }]);
      await f('POST', '/read');
      expect((await f('GET', '?direction=out')).data[0]).to.include({ state: 'sent' });
      expect(platform.state.posted).to.eql([]);
      expect((await c.operate('rent', 500, { lease: lease._id, date: YEAR + '-01-10' })).status).to.equal(200);
      await f('POST', '/read');
      await f('POST', '/read');
      expect((await c.operate('rent', 820, { lease: lease._id, date: YEAR + '-01-12' })).status).to.equal(200);
      await f('POST', '/read');
      expect(platform.state.posted.map(({ status_code: code, details: [{ reported_data: [{ amount, date }] }] }) => [code, amount, date])).to.eql([['fr:212', '500.00', YEAR + '-01-10'], ['fr:212', '820.00', YEAR + '-01-12']]);
      platform.state.events.get('101').push({ id: 2, status_code: 'fr:210', created_at: new Date().toISOString(), details: [{ reason: 'DOUBLON' }] });
      await f('POST', '/read');
      const [invoice] = (await f('GET', '?direction=out')).data;
      expect(invoice).to.include({ state: 'refused', reason: 'DOUBLON' });
      expect(invoice.events.map(({ code }) => code)).to.eql(['fr:200', 'fr:210']);
      expect(await context.db.collection('notifications').countDocuments({ title: 'notif.einvoice_refused', condo: new ObjectId(c.condo._id) })).to.equal(1);
    });

    it('Should receive an invoice, then expect its payment', async () => {
      platform.state.received = [getInvoice(7), getInvoice(8, { type_code: '381' })];
      expect((await f('POST', '/read')).data).to.eql({ received: 2 });
      expect((await f('POST', '/read')).data).to.eql({ received: 0 });
      const list = (await f('GET', '?direction=in')).data;
      const [invoice, credit] = ['7', '8'].map((reference) => list.find((item) => item.reference === reference));
      expect(invoice).to.deep.include({ number: 'F7', total: 120, vat: 20, partner: { name: 'EDF', siren: '552081317' } });
      expect((await f('GET', '/' + invoice._id + '/file')).headers.get('content-type')).to.include('application/pdf');
      expectCode(await f('POST', '/' + credit._id + '/record', { values: { category: 'utilities' } }), 'einvoice_credit');
      expect((await f('POST', '/' + invoice._id + '/record', { values: { category: 'nothing' } })).status).to.equal(400);
      expect((await api('GET', c.base + '/document', { token: c.admin.token })).data.filter(({ category }) => category === 'invoices')).to.eql([]);
      const recorded = await f('POST', '/' + invoice._id + '/record', { values: { category: 'utilities' } });
      expect(recorded.status, JSON.stringify(recorded.data)).to.equal(200);
      expectCode(await f('POST', '/' + invoice._id + '/record', {}), 'einvoice_done');
      const operation = (await c.f('GET', '/operations')).data.find(({ category }) => category === 'utilities');
      expect(operation).to.include({ state: 'draft', amount: 120, vat: 20, label: 'EDF - F7' }).and.have.property('document');
      expectCode(await f('PUT', '/' + credit._id + '/refuse', { code: 'x', text: 'y' }), undefined);
      expect((await f('PUT', '/' + credit._id + '/refuse', { code: 'DOUBLON', text: 'Déjà reçue' })).status).to.equal(200);
      expect(platform.state.posted.at(-1)).to.deep.include({ invoice_id: 8, status_code: 'fr:210' });
    });

    it('Should send the next rents by itself when it was asked', async () => {
      const sent = platform.state.sent.length;
      const today = new Date().toISOString().slice(0, 10);
      const { data: shop } = await c.f('POST', '/property', { label: 'Office', type: 'commercial', address });
      const { data: office } = await c.f('POST', '/lease', { property: shop._id, tenants: [{ firstname: 'Tom', lastname: 'Tenant' }], business: { name: 'Office', siren: '732829320' }, startdate: today, callsfrom: today, enddate: today, paymentday: new Date().getUTCDate() > 28 ? 28 : new Date().getUTCDate(), deposit: 0, rent: 1000, charges: 0, vat: 20 });
      await run();
      expect(platform.state.sent.length).to.equal(sent);
      // Another lease which cannot be sent does not stop this one, and the managers are told once
      expectCode(await c.f('PUT', '/lease/' + lease._id, { ...lease, business: { name: 'Nobody' }, einvoice: true }), 'einvoice_data');
      await context.db.collection('scirentcalls').updateMany({ lease: new ObjectId(lease._id) }, { $set: { duedate: new Date() } });
      await context.db.collection('einvoices').deleteMany({ lease: new ObjectId(lease._id) });
      await context.db.collection('scileases').updateOne({ _id: new ObjectId(lease._id) }, { $set: { einvoice: true }, $unset: { 'business.siren': '' } });
      const refusals = () => context.db.collection('notifications').countDocuments({ condo: new ObjectId(c.condo._id), title: 'notif.einvoice_refused', label: { $regex: 'Boutique' } });
      const told = await refusals();
      expect((await c.f('PUT', '/lease/' + office._id, { ...office, einvoice: true })).status).to.equal(200);
      await run();
      await run();
      expect(platform.state.sent.length).to.equal(sent + 1);
      expect(await refusals()).to.equal(told + 1);
      expect((await api('DELETE', c.base + '/einvoices/accounts/superpdp', { token: c.admin.token })).status).to.equal(200);
    });
  });

  describe('of a condominium', () => {
    it('Should record a received invoice as an expense of a condominium', async () => {
      const c = await createCondominium(new Date(Date.now() - 30 * 86400000));
      const books = getBooks(c);
      const category = await books.getCategory();
      await connect(c);
      platform.state.received = [getInvoice(17), getInvoice(18)];
      const f = (method, path = '', body = undefined) => api(method, c.base + '/einvoices' + path, { token: c.admin.token, body });
      expect((await f('POST', '/read')).data).to.eql({ received: 2 });
      expect((await api('GET', c.base + '/tasks', { token: c.admin.token })).data.suggestions).to.deep.include({ type: 'einvoices', count: 2 });
      const [first, second] = (await f('GET')).data;
      const recorded = await f('POST', '/' + first._id + '/record', { values: { category } });
      expect(recorded.status, JSON.stringify(recorded.data)).to.equal(200);
      const [kept] = (await api('GET', c.base + '/expenses', { token: c.admin.token })).data;
      expect(kept.invoice).to.include({ supplier: 'EDF', siren: '552081317' });
      expect(kept).to.have.property('document');
      expect(await books.getBalances()).to.include({ 401: 120 });
      // Already in the books: only its document
      expect((await f('POST', '/' + second._id + '/record', {})).status).to.equal(200);
      expect(await books.getBalances()).to.include({ 401: 120 });
      expect((await api('GET', c.base + '/document', { token: c.admin.token })).data.filter(({ category: kind }) => kind === 'invoices')).to.have.length(2);
    });
  });

  describe('of an organisation', () => {
    it('issues a closed rental mandate once and reconciles actual collections without changing cash', async () => {
      const c = await createSCI();
      const condo = c.condo._id;
      const base = '/hoa/' + c.hoa._id;
      const token = c.admin.token;
      const request = (path, body, method = body ? 'POST' : 'GET') => api(method, base + path, { token, body });
      const agency = (body, path = '') => request('/office/agency' + path, body);
      const post = async (kind, data) => {
        const res = await agency([{ kind, data }]);
        expect(res.status, JSON.stringify(res.data)).to.equal(200);
      };
      expect((await request('/properties', { name: 'Agence', address, profile: 'professional', siren: SIREN })).status).to.equal(200);
      expect((await request('/einvoices/accounts/superpdp', { client: 'c', secret: 's' }, 'PUT')).status).to.equal(200);
      await post('settings', { brand: 'Agence', activities: ['management'] });
      await post('contact', { condo, label: 'Client', email: 'client@example.org' });
      const contact = (await agency()).data.rows[0]._id;
      await post('mandate', { condo, property: c.property._id, contact, label: 'M1', date: '2024-01-01', end: '2099-12-31', basisPoints: 1000, vatRate: 2000 });
      const mandate = (await agency()).data.rows.find(r => r.kind === 'mandate')._id;
      await post('receipt', { mandate, date: '2024-01-10', label: 'Rent', amount: 120000, charges: 0 });
      const fee = { number: 'AG1', fees: 12000, name: 'Client', address, siren: '732829320', duedate: NEXT + '-12-31' };
      const path = '/fees/2024-01';
      const issue = values => agency({ ...fee, ...values }, path + '/' + mandate);
      expect((await issue()).status).to.equal(400);
      await post('close', { mandate, month: '2024-01', sequence: 1, bank: 120000 });
      expect((await issue({ fees: 10000 })).status).to.equal(400);
      const sent = await issue();
      expect(sent.status, JSON.stringify(sent.data)).to.equal(200);
      expect((await issue({ number: 'AG2' })).status).to.equal(400);
      const summary = async () => (await agency(undefined, path)).data[0];
      const { invoice } = await summary();
      expect(invoice.number).to.equal('AG1');
      await context.db.collection('einvoices').updateOne({ _id: new ObjectId(invoice._id) }, { $set: { state: 'sent' } });
      await post('collect', { mandate, date: '2024-02-01', amount: 12000, label: 'Bank' });
      const collection = (await agency()).data.movements.find(m => m.kind === 'collect')._id;
      const match = { invoice: invoice._id, collection, mandate, action: 'link' };
      expect((await summary()).available).to.eql([collection]);
      await post('matchFee', match);
      expect((await summary()).available).to.eql([]);
      expect((await summary()).invoice.matches).to.eql([{ collection, amount: 12000 }]);
      expect((await agency([{ kind: 'matchFee', data: match }])).status).to.equal(400);
      const reverse = { mandate, original: collection, label: 'Correction', date: '2024-02-02' };
      expect((await agency([{ kind: 'reverse', data: reverse }])).status).to.equal(400);
      await post('matchFee', { ...match, action: 'unlink' });
      await post('reverse', reverse);
      expect((await agency()).data.movements).to.have.length(3);
      await post('serviceFee', { mandate, date: '2024-02-03', label: 'Visit', serviceRef: 'visit', amount: 12000 });
      await post('close', { mandate, month: '2024-02', sequence: 4, bank: 120000 });
      const individual = { ...fee, individual: true, number: 'AG2' };
      const local = () => agency(individual, '/fees/2024-02/' + mandate);
      expect((await local()).status).to.equal(400);
      delete individual.siren;
      const documents = container.get('document');
      const original = documents.renderPDF;
      const sentCount = platform.state.sent.length;
      try {
        documents.renderPDF = async html => {
          expect(html).to.include('AG2').and.not.include('SIREN : undefined').and.not.include('40 €');
          return createPDF('AG2');
        };
        const issued = await local();
        expect(issued.data, JSON.stringify(issued.data)).to.include({ state: 'issued', number: 'AG2' });
        expect((await local()).status).to.equal(400);
        const pdf = await request('/einvoices/' + issued.data.invoice + '/file');
        expect(pdf.data).to.match(/^%PDF/);
        expect(platform.state.sent).to.have.length(sentCount);
      } finally { documents.renderPDF = original; }
    });

    it('keeps professional management fees and suppliers separate from the managed entity', async () => {
      const c = await createCondominium();
      const base = '/hoa/' + c.hoa._id;
      const token = c.admin.token;
      const f = (method, path, body) => api(method, base + '/einvoices' + path, { token, body });
      const set = body => api('POST', base + '/properties', { token, body: { name: 'Syndic', address, profile: 'professional', ...body } });
      expect((await f('GET', '')).status).to.equal(404);
      expect((await set({})).status).not.to.equal(200);
      expect((await set({ siren: SIREN })).status).to.equal(200);
      expect((await f('PUT', '/accounts/superpdp', { client: 'c', secret: 's' })).status).to.equal(200);
      const fee = { number: 'HON-1', label: 'Honoraires', amount: 100, rate: 20, from: '2025-01-01', to: '2025-01-31', duedate: NEXT + '-12-31', name: 'Client', siren: '732829320', address };
      const sent = await f('POST', '/fees', fee);
      expect(sent.data).to.include({ number: fee.number, total: 120, vat: 20, direction: 'out' });
      expect(sent.data.reference).to.exist;
      expectCode(await f('POST', '/fees', fee), 'einvoice_sent');
      // A period can only be sent once, even with a different invoice number.
      const unit = new ObjectId(c.condo._id);
      await context.db.collection('condominiums').updateOne({ _id: unit }, { $set: { siren: '732829320' } });
      const { insertedId: document } = await context.db.collection('documents').insertOne({ condo: unit, name: 'Minutes' });
      const office = (path, body) => api(body ? 'POST' : 'GET', base + '/office' + path, { token, body });
      const record = { condo: String(unit), kind: 'mandate', title: 'Agency', date: '2025-01-01', end: '2025-12-31', annual: 1200, rate: 20, visits: 1, interval: 1, documents: [String(document)], prior: 'AG 2024-12-01 #3' };
      expect((await office('/record', record)).status).to.equal(200);
      const selected = (await office('')).data.fees.slice(0, 2).map(({ key, version }) => ({ key, version }));
      const batch = { selected, prefix: 'HON-', first: 2, due: fee.duedate };
      const result = await office('/issue', batch);
      expect(result.data, JSON.stringify(result.data)).to.eql({ count: 2 });
      expect((await office('/issue', { ...batch, first: 4 })).status).to.equal(400);
      expect((await office('')).data.invoices).to.have.length(2);
      platform.state.received = [getInvoice(99991)];
      await f('POST', '/read');
      expect((await f('GET', '')).data.some(item => item.number === 'F99991')).to.equal(true);
      expect((await api('GET', c.base + '/einvoices', { token })).data).to.eql([]);
      expect((await set({ siren: '732829320' })).status).not.to.equal(200);
    });
  });
});
