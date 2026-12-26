import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { api, localDay } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';
import { context } from '../setup.js';

const address = { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
const tenants = [{ firstname: 'Tom', lastname: 'Tenant' }];

describe('Credit notes of the rents', () => {
  let documents, generatePDF, s, shop;
  before(async () => {
    const { default: container } = await import('../../container.js');
    documents = container.get('document');
    generatePDF = documents.generatePDF;
    documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
  });
  after(() => {
    documents.generatePDF = generatePDF;
  });
  beforeEach(async () => {
    s = await createSCI({ company: { vat: 'quarter', address } });
    shop = (await s.f('POST', '/property', { label: 'Shop', type: 'commercial', address })).data;
  });

  const create = async (values = {}) => (await s.f('POST', '/lease', { property: shop._id, tenants, business: { name: 'Boutique', siren: '732829320' }, startdate: YEAR + '-01-01', enddate: YEAR + '-03-31', rent: 1000, charges: 100, deposit: 0, vat: 20, ...values })).data;
  const get = async ({ _id }) => (await s.f('GET', '/lease/' + _id)).data;
  const issue = async (lease, call, kind = 'notice') => {
    const { status, data } = await s.f('POST', '/lease/' + lease._id + '/letter', { kind, call: call._id });
    expect(status, JSON.stringify(data)).to.equal(200);
    return data;
  };
  const change = async (lease, action, body) => {
    const { status, data } = await s.f('PUT', '/lease/' + lease._id + '/' + action, body);
    expect(status, JSON.stringify(data)).to.equal(200);
    return get(lease);
  };
  const getCorrections = ({ calls }) => calls.filter(({ type }) => type === 'correction').sort((a, b) => a.rank - b.rank).map(({ period, rent, charges, vat }) => [period, rent, charges, vat]);
  const sum = (calls, key) => Math.round(calls.reduce((total, call) => total + (call[key] || 0), 0) * 100) / 100;
  /** The account of the tenant in the books. */
  const getBalance = async () => {
    const [number] = await context.db.collection('accountingnumbers').find({ condo: new ObjectId(s.condo._id), code: /^411-/ }).toArray();
    const entries = await context.db.collection('accountingentries').find({ condo: new ObjectId(s.condo._id), state: 'confirmed' }).toArray();
    return sum(entries.flatMap(({ splits }) => splits).filter(({ accountnumber }) => String(accountnumber) === String(number._id)).map(({ debit = 0, credit = 0 }) => ({ amount: debit - credit })), 'amount');
  };

  it('Should end a lease during a month which was already invoiced', async () => {
    const lease = await create();
    const [, february, march] = (await get(lease)).calls;
    await issue(lease, february);
    await issue(lease, march);
    let state = await change(lease, 'end', { enddate: YEAR + '-02-14' });
    const rent = Math.round(1000 * 14 / (YEAR % 4 === 0 ? 29 : 28) * 100) / 100;
    const [first, second] = getCorrections(state);
    expect(first[0]).to.equal(YEAR + '-02');
    expect(first[1]).to.equal(Math.round((rent - 1000) * 100) / 100);
    expect(second).to.eql([YEAR + '-03', -1000, -100, -220]);
    expect(state.calls.find(({ _id }) => _id === march._id)).to.include({ number: march.number, remaining: 0, paid: 0, rent: 1000 });
    expect(new Set(state.calls.map(({ number }) => number)).size).to.equal(5);
    expect(state.remaining).to.equal(sum(state.calls, 'total'));
    expect(await getBalance()).to.equal(state.remaining);
    expectCode(await s.f('POST', '/call/' + march._id + '/receipt'), 'receipt_unpaid');

    // The lease goes on after all: the credit notes that nobody has yet disappear, and the numbers are free again
    state = await change(lease, 'end', { enddate: YEAR + '-03-31' });
    expect(getCorrections(state)).to.eql([]);
    expect(state.remaining).to.equal(3960);

    // Once the tenant has the credit note, there is an additional invoice instead
    state = await change(lease, 'end', { enddate: YEAR + '-02-28' });
    const credit = state.calls.find(({ type, period }) => type === 'correction' && period === YEAR + '-03');
    const { values: { figures } } = await issue(lease, credit, 'correction');
    expect(figures).to.include({ total: -1320, vatrate: 20 });
    expect(figures.corrects.number).to.equal(march.number);
    state = await change(lease, 'end', { enddate: YEAR + '-03-31' });
    expect(getCorrections(state).filter(([period]) => period === YEAR + '-03')).to.eql([[YEAR + '-03', -1000, -100, -220], [YEAR + '-03', 1000, 100, 220]]);
    expect(state.remaining).to.equal(3960);
    expect(await getBalance()).to.equal(3960);
  });

  it('Should separate what is too much and what is missing, with the VAT to the cent', async () => {
    const lease = await create({ rent: 333.33, charges: 33.34 });
    const { calls: [january] } = await get(lease);
    await issue(lease, january);
    const state = await change(lease, 'terms', { date: YEAR + '-01-01', rent: 350.01, charges: 20.02 });
    const own = state.calls.filter(({ period }) => period === YEAR + '-01');
    expect(own.map(({ rent, charges }) => [rent, charges]).sort((a, b) => a[0] - b[0])).to.eql([[0, -13.32], [16.68, 0], [333.33, 33.34]]);
    expect(sum(own, 'vat')).to.equal(74.01);
    expect(state.calls.filter(({ period }) => period !== YEAR + '-01').map(({ type, rent }) => [type, rent])).to.eql([['rent', 350.01], ['rent', 350.01]]);
    expect(state.remaining).to.equal(sum(state.calls, 'total'));
    const file = async (call) => (await api('GET', s.base + '/einvoices/call/' + call._id, { token: s.admin.token })).data;
    const credit = await file(own.find(({ total }) => total < 0));
    expect(credit).to.include('<ram:TypeCode>381</ram:TypeCode>').and.include('<ram:IssuerAssignedID>' + january.number).and.include('>13.32<');
    expect(await file(own.find(({ rent }) => rent === 16.68))).to.include('<ram:TypeCode>380</ram:TypeCode>').and.include('<ram:IssuerAssignedID>' + january.number);
  });

  it('Should keep the income and the VAT right when the rent was paid, then given back', async () => {
    const lease = await create({ enddate: YEAR + '-01-31' });
    const { calls: [january] } = await get(lease);
    await issue(lease, january);
    await s.operate('rent', 1320, { lease: lease._id, date: YEAR + '-01-05' });
    const state = await change(lease, 'terms', { date: YEAR + '-01-01', rent: 500, charges: 100 });
    expect(state).to.include({ remaining: 0, advance: 600 });
    const getIncome = async (year) => (await s.f('GET', '/income/' + year)).data.total?.[1] || 0;
    const before = await getIncome(YEAR);
    expect(before).to.equal(1000);
    expect((await s.operate('rent_refund', 600, { lease: lease._id, date: localDay() })).status).to.equal(200);
    expect(await get(lease)).to.include({ remaining: 0, advance: 0 });
    // The money was given back this year: the last one does not change
    expect(await getIncome(YEAR)).to.equal(1000);
    expect(await getIncome(NEXT)).to.equal(-500);
    expect(await getBalance()).to.equal(0);
  });

  it('Should cancel a settlement that the tenant has, and settle the year again', async () => {
    const lease = await create();
    const settle = (costs) => s.f('POST', '/lease/' + lease._id + '/charges', { year: YEAR, costs });
    const { data: call } = await settle(400);
    expect(call).to.include({ charges: 100, vat: 20 });
    await issue(lease, call, 'settlement');
    expect((await s.f('DELETE', '/call/' + call._id)).status).to.equal(200);
    expect((await s.f('DELETE', '/call/' + call._id)).status).to.equal(404);
    expect((await get(lease)).remaining).to.equal(3960);
    expect((await settle(350)).data).to.include({ charges: 50, vat: 10 });
    expectCode(await settle(350), 'settlement_refused');
    expect((await get(lease)).remaining).to.equal(4020);
    expect((await s.f('GET', '/lease/' + lease._id + '/charges/' + YEAR)).data.provisions).to.equal(300);
  });

  it('Should call the end of a month when the lease goes on', async () => {
    const lease = await create({ enddate: YEAR + '-02-10' });
    const { calls } = await change(lease, 'end', { enddate: YEAR + '-04-30' });
    expect(calls.map(({ rent }) => rent)).to.eql([1000, 1000, 1000, 1000]);
  });
});
