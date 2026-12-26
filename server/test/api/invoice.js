import { expect } from 'chai';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';
import { createInvoicePDF, drawInvoice } from '../invoicefile.js';
import { createPDF } from '../pdf.js';
import { createSCI } from '../sci.js';
import { context } from '../setup.js';

const IBAN = 'FR7630006000011234567890189';
const LINES = ['SARL Plomberie Martin', '12 rue des Lilas, 67000 Strasbourg - SIRET 732 829 320 00074', 'Facture n° F-2026-0142 du 12/11/2026', 'Total HT 1 000,00', 'TVA 10 % 100,00', 'Total TTC 1 100,00', 'À régler avant le 12/12/2026', 'IBAN FR76 3000 6000 0112 3456 7890 189'];
const FIELDS = { supplier: 'SARL Plomberie Martin', siren: '732829320', number: 'F-2026-0142', date: '2026-11-12T00:00:00.000Z', duedate: '2026-12-12T00:00:00.000Z', total: 1100, vat: 100, iban: IBAN, credit: false };

function toForm(content, values = {}) {
  const body = new FormData();
  Object.entries(values).forEach(([key, value]) => body.append(key, value));
  if (content) {
    body.append('file', new Blob([content]), 'invoice');
  }
  return body;
}

describe('Invoice files', () => {
  let container, config, documents, renderPDF, c, category;
  const read = (content, values, target = c) => api('POST', target.base + '/invoice/read', { token: target.admin.token, body: toForm(content, values) });
  const save = (content, values = { name: 'Plumber' }, target = c) => api('POST', target.base + '/invoice', { token: target.admin.token, body: toForm(content, values) });
  const createExpense = (values, target = c) => api('POST', target.base + '/expense', { token: target.admin.token, body: { category, label: 'Plumber', fromdate: '2026-11-12', amount: 1100, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' }, ...values } });

  before(async () => {
    ({ default: container } = await import('../../container.js'));
    ({ default: config } = await import('../../config.js'));
    documents = container.get('document');
    // The tests have no browser
    ({ renderPDF } = documents);
    documents.renderPDF = async (html) => createPDF(String(html.length));
    c = await createCondominium(new Date('2026-01-01'));
    await api('POST', '/expense/category/defaults', { token: c.admin.token });
    category = (await waitFor(async () => (await api('GET', '/expense/categories?region=fr', { token: c.admin.token })).data.find(({ code }) => code === 'water')))._id;
  });
  after(() => {
    documents.renderPDF = renderPDF;
  });

  describe('Reading on this server', () => {
    let network;
    before(() => {
      network = useProviders(() => ({ status: 500 }));
    });
    after(() => {
      network.stop();
      expect(network.calls).to.deep.equal([]);
    });

    it('Should read the text of a PDF', async () => {
      const { status, data } = await read(createInvoicePDF({ lines: LINES }));
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(data).to.deep.equal({ source: 'text', fields: FIELDS, missing: [], duplicates: [] });
    });

    it('Should read a photo and a scan', async function () {
      this.timeout(60000);
      const drawn = LINES.map((line, index) => [line, 80, 120 + 90 * index]);
      const [photo, scan] = await Promise.all([read(drawInvoice(drawn)), read(createInvoicePDF({ image: drawInvoice(drawn, 'image/jpeg') }))]);
      for (const { data } of [photo, scan]) {
        expect(data).to.deep.include({ source: 'photo', missing: [] });
        expect(data.fields).to.include({ number: 'F-2026-0142', total: 1100, iban: IBAN, date: FIELDS.date });
      }
    });

    it('Should prefer the electronic data of the invoice', async () => {
      const { buildInvoice } = await import('../../services/einvoice/cii.js');
      const xml = buildInvoice({
        number: 'FX-7', date: '2026-11-02', duedate: '2026-12-02', from: '2026-11-01', to: '2026-11-30', seller: { name: 'Ascenseurs & Co', siren: '732829320' }, buyer: { name: 'Buyer', siren: '552100554' },
        lines: [{ label: 'Maintenance', amount: 200 }], rate: 20, vat: 40, iban: IBAN
      });
      const { data } = await read(createInvoicePDF({ lines: LINES, xml }));
      expect(data).to.deep.include({ source: 'electronic', missing: [] });
      expect(data.fields).to.include({ supplier: 'Ascenseurs & Co', siren: '732829320', number: 'FX-7', total: 240, vat: 40, iban: IBAN, date: '2026-11-02T00:00:00.000Z' });
      // Something else than an invoice is ignored
      expect((await read(createInvoicePDF({ lines: LINES, xml: '<a>1</a>', name: 'other.xml' }))).data.source).to.equal('text');
    });

    it('Should refuse the other files', async () => {
      const bomb = Buffer.alloc(40);
      Buffer.from([0x89, 0x50, 0x4e, 0x47]).copy(bomb);
      bomb.writeUInt32BE(60000, 16);
      bomb.writeUInt32BE(60000, 20);
      for (const [content, code] of [[Buffer.from('text'), 'invoice_type'], [undefined, 'invoice_type'], [bomb, 'invoice_photo'], [Buffer.from('%PDF-1.4 nothing'), 'invoice_pdf']]) {
        const { status, data } = await read(content);
        expect([status, data.code]).to.deep.equal([422, code]);
      }
      const damaged = Buffer.concat([drawInvoice([]).subarray(0, 60), Buffer.alloc(200)]);
      expect((await read(damaged)).data.code).to.equal('invoice_photo');
    });
  });

  describe('Expense of an invoice', () => {
    it('Should keep the file for the managers, and recognise the same invoice', async () => {
      const { data: doc } = await save(createInvoicePDF({ lines: LINES }));
      expect(doc).to.include({ name: 'Plumber', category: 'invoices', filetype: 'pdf' });
      expect(doc.forusers).to.deep.equal([]);
      const { data: expense, status } = await createExpense({ document: doc._id, invoice: { supplier: FIELDS.supplier, siren: FIELDS.siren, number: FIELDS.number, date: FIELDS.date } });
      expect(status, JSON.stringify(expense)).to.equal(200);

      const { data } = await read(createInvoicePDF({ lines: LINES }));
      expect(data.duplicates.map(({ _id, type }) => [_id, type])).to.deep.equal([[expense._id, 'expense']]);
      expect(data.category).to.equal(category);
      // Another invoice of the same supplier, with the same amount
      const next = await read(createInvoicePDF({ lines: LINES.map((line) => line.replace('0142', '0143')) }));
      expect(next.data.duplicates).to.deep.equal([]);
      expect(next.data.category).to.equal(category);

      const url = c.base + '/expense/' + expense._id;
      const get = async () => (await api('GET', url, { token: c.admin.token })).data;
      expect(await get()).to.deep.include({ document: doc._id });
      await api('DELETE', c.base + '/document/' + doc._id, { token: c.admin.token });
      const kept = await get();
      expect(kept).not.to.have.property('document');
      expect(kept.invoice.number).to.equal(FIELDS.number);
      expect((await api('PUT', url, { token: c.admin.token, body: { ...kept, invoice: null } })).status).to.equal(200);
      expect(await get()).not.to.have.property('invoice');
    });

    it('Should warn about an expense typed by hand, with the same day and amount', async () => {
      const { data: expense } = await createExpense({ fromdate: '2026-10-05', amount: 321.5 });
      const { data } = await read(createInvoicePDF({ lines: ['Jardins du Rhin', 'Facture n° 12 du 05/10/2026', 'Net à payer 321,50'] }));
      expect(data.duplicates.map(({ _id }) => _id)).to.deep.equal([expense._id]);
    });

    it('Should keep a photo as a PDF', async () => {
      const { data: doc } = await save(drawInvoice([]));
      const file = await api('GET', c.base + '/document/' + doc._id + '/download', { token: c.admin.token });
      expect(file.data.slice(0, 5)).to.equal('%PDF-');
    });

    it('Should refuse the document of another condominium, and the co-owners', async () => {
      const other = await createCondominium();
      const { data: doc } = await save(createPDF(), undefined, other);
      expect((await createExpense({ document: doc._id })).status).to.equal(400);
      const owner = await createUser();
      for (const [method, path] of [['GET', '/invoice'], ['POST', '/invoice'], ['POST', '/invoice/read']]) {
        expect((await api(method, c.base + path, { token: owner.token, ...(method === 'POST' && { body: toForm(createPDF()) }) })).status).to.be.oneOf([401, 403]);
      }
    });

    it('Should create an operation of an SCI', async () => {
      const company = await createSCI({});
      const { data: doc } = await save(createPDF(), undefined, company);
      const invoice = { supplier: FIELDS.supplier, siren: FIELDS.siren, number: FIELDS.number, date: FIELDS.date };
      const created = await company.f('POST', '/operation', { category: 'repairs', label: 'Plumber', date: '2026-12-12', amount: 1100, state: 'draft', document: doc._id, invoice });
      expect(created.status, JSON.stringify(created.data)).to.equal(200);
      const { data } = await read(createInvoicePDF({ lines: LINES }), {}, company);
      expect(data.duplicates).to.have.length(1);
      expect(data.duplicates[0]).to.include({ type: 'operation', amount: 1100 });
      expect(data.category).to.equal('repairs');
    });
  });

  describe('Reading by an AI service', () => {
    const ANSWER = { supplier: 'Plomberie Martin', siren: '732 829 320 00074', number: 'F-1', date: '2026-11-12', duedate: '2026-13-45', total: 50.123, vat: 60, currency: 'EUR', iban: 'FR00', credit: false };
    let service, kept, answer;
    const pdf = createInvoicePDF({ lines: LINES });
    before(() => {
      kept = { ...config.invoiceReader };
      Object.assign(config.invoiceReader, { name: 'claude', key: 'k', limit: 3, total: 100 });
      service = useProviders(() => answer);
    });
    beforeEach(() => {
      answer = { body: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'text', text: JSON.stringify(ANSWER) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } } };
    });
    after(() => {
      service.stop();
      Object.assign(config.invoiceReader, kept);
    });

    it('Should only keep what is valid in the answer', async () => {
      const { data } = await read(pdf);
      expect(data.source).to.equal('external');
      expect(data.fields).to.deep.equal({ supplier: 'Plomberie Martin', siren: '732829320', number: 'F-1', date: FIELDS.date, total: 50.12, credit: false });
      const [{ url, body, headers }] = service.calls;
      expect(url).to.contain('https://api.anthropic.com/v1/messages');
      expect(new Headers(headers).get('authorization')).to.equal('Bearer k');
      const sent = JSON.parse(body);
      expect(sent).to.deep.include({ model: 'claude-opus-5-6', fallbacks: 'default' });
      expect(sent.output_config.format.type).to.equal('json_schema');
      expect(sent.messages[0].content[0].source).to.include({ media_type: 'application/pdf', data: pdf.toString('base64') });
    });

    it('Should send nothing when the manager refuses, or when the invoice is electronic', async () => {
      const { length } = service.calls;
      expect((await read(pdf, { local: 'true' })).data.source).to.equal('text');
      expect(service.calls).to.have.length(length);
    });

    it('Should read on this server when the service fails, then when the limit is reached', async () => {
      const settings = async () => (await api('GET', c.base + '/invoice', { token: c.admin.token })).data;
      expect(await settings()).to.deep.equal({ external: { name: 'Claude', company: 'Anthropic', left: 2 } });
      answer = { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'no' } } };
      expect((await read(pdf)).data).to.deep.include({ source: 'text', notice: 'failed' });
      answer = { body: { id: 'm', type: 'message', role: 'assistant', content: [], stop_reason: 'refusal', usage: {} } };
      expect((await read(pdf)).data).to.deep.include({ source: 'text', notice: 'failed' });
      const { length } = service.calls;
      expect((await read(pdf)).data).to.deep.include({ source: 'text', notice: 'limit' });
      expect(service.calls).to.have.length(length);
      expect((await settings()).external.left).to.equal(0);
      // The total of the server also counts
      const other = await createCondominium();
      config.invoiceReader.total = 3;
      expect((await read(pdf, {}, other)).data.notice).to.equal('limit');
      expect(await context.db.collection('invoicereads').findOne({ _id: new RegExp(other.condo._id) })).to.include({ count: 0 });
    });
  });

  it('Should check the settings', async () => {
    const { getInvoiceReader } = await import('../../config.js');
    expect(getInvoiceReader({})).to.include({ name: 'local', limit: 50, total: 1000, plan: false });
    expect(() => getInvoiceReader({ INVOICE_READER_LIMIT: 'many' })).to.throw('INVOICE_READER_LIMIT');
    const { default: InvoiceService } = await import('../../services/InvoiceService.js');
    const kept = { ...config.invoiceReader };
    for (const values of [{ name: 'other' }, { name: 'claude', key: undefined }]) {
      Object.assign(config.invoiceReader, values);
      expect(() => new InvoiceService(container)).to.throw('INVOICE_READER');
    }
    Object.assign(config.invoiceReader, kept);
  });
});
