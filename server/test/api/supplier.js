import { expect } from 'chai';
import { getBooks } from '../books.js';
import { api, createCondominium, createUser, localDay } from '../helpers.js';
import { createSCI } from '../sci.js';

const day = (value) => value?.toISOString().slice(0, 10);

describe('Suppliers and maintenance log', () => {
  let c;
  const call = (method, path, body, token = c.admin.token) => api(method, c.base + path, { token, body });
  before(async () => {
    c = await createCondominium();
  });

  it('Should find the last day to stop a contract', async () => {
    const { getContractDates } = await import('../../services/SupplierService.js');
    const get = (values, today) => {
      const { end, cancelbefore, over } = getContractDates(values, new Date(today));
      return [day(end), day(cancelbefore), over];
    };
    const yearly = { enddate: new Date('2025-12-31'), renewal: 12, notice: 3 };
    expect(get(yearly, '2025-09-01')).to.eql(['2025-12-31', '2025-09-30', false]);
    expect(get(yearly, '2025-10-01')).to.eql(['2026-12-31', '2026-09-30', false]);
    expect(get({ ...yearly, renewal: 0 }, '2026-01-01')).to.eql(['2025-12-31', undefined, true]);
    expect(get({ ...yearly, ended: new Date('2024-01-01') }, '2026-01-01')).to.eql(['2024-01-01', undefined, true]);
    expect(get({ renewal: 12, notice: 1 }, '2026-01-01')).to.eql([undefined, undefined, false]);
  });

  it('Should propose the suppliers of the invoices, and add up what they cost', async () => {
    const category = await getBooks(c).getCategory();
    await call('POST', '/expense', { category, label: 'Water', fromdate: new Date().toISOString(), amount: 80, frequency: { type: 'once' }, division: { type: 'fraction' }, invoice: { supplier: 'Eau SA', siren: '552081317', number: 'A1' } });
    expect((await call('GET', '/suppliers')).data.proposals).to.eql([{ name: 'Eau SA', siren: '552081317' }]);
    const created = await call('POST', '/suppliers', { name: 'Water company', siren: '552 081 317', insurance: { company: 'Axa', until: localDay(10) } });
    expect(created.status, JSON.stringify(created.data)).to.equal(200);
    const { data } = await call('GET', '/suppliers');
    expect(data.proposals).to.eql([]);
    expect(data.suppliers[0]).to.include({ spent: 80, invoices: 1 });
    expect((await call('POST', '/suppliers', { name: 'x', iban: 'FR00' })).data.code).to.equal('iban');
    const account = { name: 'Other', iban: 'FR7630006000011234567890189' };
    expect((await call('POST', '/suppliers', { ...account, bic: 'BAD' })).data.code).to.equal('bic');
    expect((await call('POST', '/suppliers', { ...account, bic: 'agrifrpp xxx' })).data.bic).to.equal('AGRIFRPPXXX');
    // An invoice typed without its file
    const { data: same } = await call('POST', '/invoice/compare', { supplier: 'EAU SA', siren: '552081317', number: 'a-1' });
    expect(same.duplicates).to.have.length(1);
  });

  it('Should tell when a contract or an insurance ends', async () => {
    const { data: { suppliers: [supplier] } } = await call('GET', '/suppliers');
    const { data: contract } = await call('POST', '/contracts', { supplier: supplier._id, label: 'Lift', type: 'maintenance', startdate: '2020-01-01', enddate: localDay(45), renewal: 12, notice: 1, amount: 900 });
    const { suggestions } = (await call('GET', '/tasks')).data;
    expect(suggestions.filter(({ type }) => ['contract', 'supplier_insurance'].includes(type)).map(({ type }) => type)).to.have.members(['contract', 'supplier_insurance']);
    expect((await call('DELETE', '/suppliers/' + supplier._id)).data.code).to.equal('supplier_used');
    expect((await call('POST', '/contracts', { label: 'x', type: 'other', startdate: '2020-01-02', enddate: '2020-01-01' })).status).to.equal(400);
    const other = await createCondominium();
    expect((await api('PUT', other.base + '/contracts/' + contract._id, { token: other.admin.token, body: { label: 'x', type: 'other', startdate: '2020-01-01' } })).status).to.equal(404);
  });

  it('Should keep the maintenance log, and create its document for everybody', async () => {
    const add = (values) => call('POST', '/logbook', { type: 'diagnostic', title: 'Lead', date: '2015-01-01', ...values });
    await add({ until: localDay(20) });
    const { data: planned } = await add({ type: 'planned', title: 'Roof', date: localDay(400), cost: 20000 });
    const getExpired = async () => (await call('GET', '/tasks')).data.suggestions.filter(({ type }) => type === 'log_expired').length;
    expect(await getExpired()).to.equal(1);
    await add({ date: localDay(), until: localDay(2000) });
    expect(await getExpired()).to.equal(0);
    expect((await call('PUT', '/logbook/' + planned._id + '/complete', { date: localDay(), cost: 21000 })).status).to.equal(200);
    const { data } = await call('GET', '/logbook');
    expect(data.entries.find(({ title }) => title === 'Roof')).to.include({ type: 'works', cost: 21000 });
    expect(data.contracts).to.have.length(1);
    const owner = await createUser();
    await call('POST', '/estate/' + c.estates[0]._id + '/owner', { type: 'user', user: { email: owner.email } });
    const { data: { document }, status } = await call('POST', '/logbook/document');
    expect(status).to.equal(200);
    expect((await call('GET', '/document/' + document, undefined, owner.token)).data).to.include({ category: 'maintenance' });
    expect((await call('POST', '/logbook', { type: 'works', title: 'x', date: localDay() }, owner.token)).status).to.equal(401);
    expect((await call('GET', '/suppliers', undefined, owner.token)).status).to.equal(401);
  });

  it('Should do the same for an SCI', async () => {
    const s = await createSCI();
    const f = (method, path, body) => api(method, s.base + path, { token: s.admin.token, body });
    expect((await f('POST', '/logbook', { type: 'diagnostic', title: 'Energy', date: '2025-01-01', target: s.property._id })).status).to.equal(200);
    expect((await f('POST', '/suppliers', { name: 'Builder' })).status).to.equal(200);
    expect((await f('POST', '/logbook/document')).status).to.equal(200);
  });
});
