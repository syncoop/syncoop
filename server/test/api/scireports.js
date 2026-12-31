import { expect } from 'chai';
import { expectCode } from '../books.js';
import { api } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

const tenants = [{ firstname: 'Tom', lastname: 'Tenant', email: 'tom@example.com' }];

describe('VAT and reports of an SCI', () => {
  let s;
  let shop;
  let lease;

  before(async () => {
    s = await createSCI({ regime: 'is', company: { vat: 'quarter' } });
    shop = (await s.f('POST', '/property', { label: 'Shop', type: 'commercial', purchasedate: YEAR - 2 + '-01-01' })).data;
  });

  it('Should only add the VAT where it is possible', async () => {
    const values = { tenants, startdate: YEAR + '-01-01', rent: 1000, charges: 100, deposit: 0, vat: 20 };
    expectCode(await s.f('POST', '/lease', { ...values, property: s.property._id }), 'vat_dwelling');
    expect((await s.f('POST', '/lease', { ...values, property: shop._id, vat: 7 })).status).to.equal(400);
    expect((await s.f('POST', '/lease', { ...values, property: shop._id, business: { name: 'Shop Ltd', siren: '12' } })).status).to.equal(400);
    const created = await s.f('POST', '/lease', { ...values, property: shop._id, business: { name: 'Shop Ltd', siren: '552100554' } });
    expect(created.status, JSON.stringify(created.data)).to.equal(200);
    lease = created.data;
    const { data: { calls, business } } = await s.f('GET', '/lease/' + lease._id);
    expect(business).to.deep.equal({ name: 'Shop Ltd', siren: '552100554' });
    const { data: { tenants: same, business: kept } } = await s.f('PUT', '/lease/' + lease._id, { ...lease, note: 'Changed' }).then(() => s.f('GET', '/lease/' + lease._id));
    expect([same.length, kept.name]).to.deep.equal([1, 'Shop Ltd']);
    expect(calls[0]).to.include({ rent: 1000, charges: 100, vat: 220, total: 1320, number: YEAR + '-0001' });
    expect(calls[1].number).to.equal(YEAR + '-0002');
    expectCode(await s.operate('insurance', 120, { vat: 20 }), 'vat_company');
    const other = await createSCI();
    expectCode(await other.operate('repairs', 120, { vat: 20 }), 'vat_company');
  });

  it('Should declare what was paid', async () => {
    await s.operate('rent', 1320, { lease: lease._id, date: YEAR + '-01-10' });
    await s.operate('rent', 660, { lease: lease._id, date: YEAR + '-02-10' });
    await s.operate('repairs', 120, { property: shop._id, vat: 20, date: YEAR + '-02-11' });
    const { data } = await s.f('GET', '/vat/' + YEAR + '-02');
    expect(data).to.include({ period: YEAR + '-01', done: false, over: true });
    expect(data.lines).to.include({ A1: 1650, '08': 1650, '08t': 330, 16: 330, 19: 0, 20: 20, 22: 0, 23: 20, 27: 0, 28: 310 });
    expect((await s.f('POST', '/vat/' + YEAR + '-01')).status).to.equal(200);
    expectCode(await s.f('POST', '/vat/' + YEAR + '-01'), 'vat_period');
    const drafts = (await s.f('GET', '/operations?state=draft')).data.filter(({ category }) => category === 'vat_payment');
    expect(drafts.map(({ amount }) => amount)).to.deep.equal([310]);
    // Works give a credit, used by the next return
    await s.operate('works', 2400, { property: shop._id, vat: 400, date: YEAR + '-04-10' });
    await s.f('POST', '/vat/' + YEAR + '-04');
    expect((await s.f('GET', '/vat/' + YEAR + '-04')).data.lines).to.include({ 19: 400, 27: 400, 28: 0 });
    expect((await s.f('GET', '/vat/' + YEAR + '-07')).data.lines).to.include({ 22: 400, 27: 400 });
    const list = (await s.f('GET', '/vat')).data;
    expectCode(await s.f('DELETE', '/vat/' + list.find(({ period }) => period === YEAR + '-01')._id), 'vat_used');
    expect((await s.f('DELETE', '/vat/' + list.find(({ period }) => period === YEAR + '-04')._id)).status).to.equal(200);
    expect((await s.f('GET', '/vat/' + YEAR + '-04')).data.done).to.equal(false);
  });

  it('Should fill in the boxes of the tax forms', async () => {
    await s.f('POST', '/asset', { label: 'Works', property: shop._id, component: 'fittings', value: 2000, years: 10, startdate: YEAR + '-01-01' });
    const [exercise] = (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data;
    const { data: { a, b, tax } } = await s.f('GET', '/statements/' + exercise._id + '/forms');
    expect(b).to.include({ 218: 13200, 232: 13200, 242: 100, 254: 200, 264: 300, 270: 12900 });
    expect(b[306]).to.equal(Math.round(tax.tax));
    expect(b[310]).to.equal(b[270] - b[306]);
    expect(a).to.include({ '028': 2000, '030': 200, 136: b[310] });
    expect(a[110] - a[112]).to.be.closeTo(a[180], 3);
    const ir = await createSCI();
    const [year] = (await api('GET', ir.base + '/accounting/exercises', { token: ir.admin.token })).data;
    expectCode(await ir.f('GET', '/statements/' + year._id + '/forms'), 'sci_regime');
  });

  it('Should give what each property brings', async () => {
    const { data: { properties, total } } = await s.f('GET', '/profitability/' + YEAR);
    const found = properties.find(({ property }) => property === shop._id);
    expect(found).to.include({ rents: 1650, expenses: 100, net: 1550, invested: 2000, grossyield: 82.5, netyield: 77.5, occupancy: 100 });
    expect(properties.find(({ property }) => property === s.property._id)).to.include({ rents: 0, occupancy: 0 });
    expect(total.net).to.equal(1550);
    const report = (await s.f('GET', '/performance?from=' + YEAR + '-02-01&to=' + YEAR + '-02-28')).data;
    expect(report.total).to.include({ rents: 550, expenses: 100, net: 450, cash: 450 });
    expect(report.previous.rents).to.equal(1100);
    expect(report.categories.repairs).to.equal(100);
    expect(report.months[YEAR + '-02'].rents).to.equal(550);
    const across = (await s.f('GET', '/performance?from=' + (YEAR - 1) + '-12-01&to=' + YEAR + '-01-10')).data;
    expect(across.total.rents).to.equal(1100);
    expect(Object.keys(across.months)).to.have.length(2);
  });

  it('Should list the next deadlines', async () => {
    const { data } = await s.f('GET', '/deadlines');
    expect(data.map(({ type }) => type)).to.include.members(['return_2065', 'tax_balance', 'property_tax', 'assembly', 'insurance', 'vat_return']);
    expect(data.map(({ date }) => date)).to.deep.equal(data.map(({ date }) => date).sort());
    const ir = await createSCI();
    const types = (await ir.f('GET', '/deadlines')).data.map(({ type }) => type);
    expect(types).to.include.members(['return_2072', 'return_2044']).and.not.include('return_2065');
  });
});

describe('Letters and inspections of a lease', () => {
  let s;
  let lease;
  let container;
  let documents;
  let generatePDF;
  let contact;
  let sent;
  const letter = (body) => s.f('POST', '/lease/' + lease._id + '/letter', body);

  before(async () => {
    ({ default: container } = await import('../../container.js'));
    documents = container.get('document');
    contact = container.get('externalcontact');
    generatePDF = documents.generatePDF;
    documents.generatePDF = async () => ({ _id: (await import('../../db/connection.js')).id(), filetype: 'pdf' });
    sent = [];
    contact.sendLeaseDocument = async (tenant, values) => sent.push({ to: tenant.email, ...values });
    s = await createSCI();
    lease = (await s.f('POST', '/lease', { property: s.property._id, tenants, startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 500, index: { type: 'IRL', quarter: YEAR - 1 + '-T1', value: 100 } })).data;
  });
  after(() => {
    documents.generatePDF = generatePDF;
    delete contact.sendLeaseDocument;
  });

  it('Should write the documents with the figures of the day', async () => {
    const contract = await letter({ kind: 'lease', values: { destination: 'Main home', clauses: 'x'.repeat(100), 'bad.key': '1', object: {} } });
    expect(contract.status, JSON.stringify(contract.data)).to.equal(200);
    const { data } = await s.f('GET', '/letter/' + contract.data._id);
    expect(data.values).to.deep.include({ destination: 'Main home', figures: { ...lease.terms[0], date: data.values.figures.date, deposit: 500 } });
    expect(data.values).to.not.have.any.keys('bad.key', 'object');
    expect(data.property.label).to.equal('Flat');
    expect((await letter({ kind: 'notice' })).data.values.figures).to.include({ rent: 500, charges: 50, total: 550 });
    expect((await letter({ kind: 'formalnotice' })).data.values.figures.calls.length).to.be.greaterThan(10);
    expectCode(await letter({ kind: 'settlement' }), 'letter_call');
    expectCode(await letter({ kind: 'revision' }), 'letter_revision');
    expect((await letter({ kind: 'nothing' })).status).to.equal(400);
    expect((await s.f('GET', '/lease/' + lease._id + '/letters')).data.length).to.equal(3);
    expect((await s.call(s.associate.token)('GET', '/lease/' + lease._id + '/letters')).status).to.equal(401);
  });

  it('Should send a document to the tenants', async () => {
    const { data } = await letter({ kind: 'insurance' });
    expect((await s.f('POST', '/letter/' + data._id + '/send')).data).to.deep.equal({ sent: 1 });
    expect(sent.at(-1)).to.include({ to: 'tom@example.com', kind: 'insurance' });
    expect(sent.at(-1).file.path).to.include(data.document);
    expect((await s.f('GET', '/letter/' + data._id)).data.sent.length).to.equal(1);
  });

  it('Should compare the state of the property', async () => {
    const values = { lease: lease._id, type: 'in', date: YEAR + '-01-01', meters: [{ label: 'Water', value: '12' }], keys: [{ label: 'Door', count: 2 }], rooms: [{ name: 'Kitchen', items: [{ label: 'Floor', state: 'new', comment: '' }] }] };
    const entry = (await s.f('POST', '/inspection', values)).data;
    expect((await s.f('POST', '/inspection', { ...values, rooms: [{ name: 'K', items: [{ label: 'F', state: 'odd' }] }] })).status).to.equal(400);
    const leaving = (await s.f('POST', '/inspection', { ...values, type: 'out', date: NEXT + '-01-01' })).data;
    expect((await s.f('PUT', '/inspection/' + leaving._id, { ...values, type: 'out', keys: [] })).status).to.equal(200);
    const { data } = await letter({ kind: 'inspection', inspection: leaving._id });
    const page = (await s.f('GET', '/letter/' + data._id)).data;
    expect(page.inspection._id).to.equal(leaving._id);
    expect(page.previous._id).to.equal(entry._id);
    expectCode(await s.f('DELETE', '/inspection/' + leaving._id), 'inspection_used');
    expect((await s.f('DELETE', '/inspection/' + entry._id)).status).to.equal(200);
  });

  it('Should send the receipts by itself, only once', async () => {
    sent.length = 0;
    const own = (await s.f('POST', '/lease', { property: s.property._id, tenants, startdate: new Date(Date.now() - 86400000).toISOString().slice(0, 10), rent: 300, charges: 0, deposit: 0, emails: { receipts: true } })).data;
    const { calls: [call] } = (await s.f('GET', '/lease/' + own._id)).data;
    await s.operate('rent', call.total, { lease: own._id, date: new Date().toISOString() });
    await container.get('sci').runDaily();
    expect(sent.map(({ kind, period }) => [kind, period])).to.deep.equal([['receipt', call.period]]);
    await container.get('sci').runDaily();
    expect(sent.length).to.equal(1);
  });

  it('Should keep the invoice of an operation', async () => {
    const body = new FormData();
    body.append('name', 'Invoice');
    body.append('category', 'invoices');
    body.append('file', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), 'invoice.pdf');
    const { data: doc } = await api('POST', s.base + '/document/upload', { token: s.admin.token, body });
    expect((await s.operate('repairs', 50, { property: s.property._id, document: doc._id })).status).to.equal(200);
    expect((await s.operate('repairs', 50, { property: s.property._id, document: s.property._id })).status).to.equal(400);
  });
});
