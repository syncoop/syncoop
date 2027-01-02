import { expect } from 'chai';
import { expectCode } from '../books.js';
import { api, localDay } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

const tenants = [{ firstname: 'Tom', lastname: 'Tenant', email: 'tom@example.com' }];
const sum = (list) => list.reduce((total, value) => total + value, 0);

describe('Furnished leases', () => {
  let s;
  const lease = (values) => s.f('POST', '/lease', { property: s.property._id, tenants, startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 0, ...values });
  const get = async ({ data }) => (await s.f('GET', '/lease/' + data._id)).data;

  before(async () => { s = await createSCI(); });

  it('Should apply the rules of each kind of lease', async () => {
    expectCode(await lease({ kind: 'empty', deposit: 501 }), 'deposit_limit');
    expectCode(await lease({ kind: 'furnished', deposit: 1001 }), 'deposit_limit');
    for (const kind of ['commercial', 'professional', 'shortterm', 'parking']) {
      expectCode(await lease({ kind }), 'lease_kind');
    }
    expectCode(await lease({ kind: 'student' }), 'lease_duration');
    expectCode(await lease({ kind: 'student', enddate: YEAR + '-10-01' }), 'lease_duration');
    const mobility = { kind: 'mobility', flatcharges: true, enddate: YEAR + '-10-31' };
    expectCode(await lease({ ...mobility, enddate: YEAR + '-11-01' }), 'lease_duration');
    expectCode(await lease({ ...mobility, enddate: YEAR + '-01-30' }), 'lease_duration');
    expectCode(await lease({ ...mobility, deposit: 1 }), 'deposit_limit');
    expectCode(await lease({ ...mobility, flatcharges: false }), 'charges_flat');
    expectCode(await lease({ ...mobility, index: { type: 'IRL', quarter: '2025-T1', value: 100 } }), 'lease_mobility');
    expectCode(await lease({ kind: 'empty', flatcharges: true }), 'charges_flat');
    expect((await lease({ kind: 'furnished', deposit: 1000 })).status).to.equal(200);
    const created = await lease(mobility);
    expect(created.status, JSON.stringify(created.data)).to.equal(200);
    expect(await get(created)).to.include({ kind: 'mobility', flatcharges: true });
    // It cannot last longer, but the tenant can leave before
    expectCode(await s.f('PUT', '/lease/' + created.data._id + '/end', { enddate: YEAR + '-12-31' }), 'lease_duration');
    expectCode(await s.f('PUT', '/lease/' + created.data._id + '/end', { enddate: null }), 'lease_duration');
    expect((await s.f('PUT', '/lease/' + created.data._id + '/end', { enddate: YEAR + '-01-15' })).status).to.equal(200);
    expectCode(await s.f('POST', '/lease/' + created.data._id + '/charges', { year: YEAR, costs: 10 }), 'settlement_flat');
    // The kind stays with the other changes, and by default it is the one of the property
    const plain = await lease({});
    expect((await get(plain)).kind).to.equal('empty');
    expect((await s.f('PUT', '/lease/' + plain.data._id, { tenants, paymentday: 5, deposit: 500, kind: 'furnished' })).status).to.equal(200);
    expect(await get(plain)).to.include({ kind: 'furnished', deposit: 500 });
  });

  it('Should keep the inventory of the furniture', async () => {
    const { data } = await lease({ kind: 'furnished' });
    const furniture = [{ label: 'Literie', count: 1, state: 'good' }];
    const saved = await s.f('POST', '/inspection', { lease: data._id, type: 'in', date: YEAR + '-01-01', furniture });
    expect(saved.status, JSON.stringify(saved.data)).to.equal(200);
    expect((await s.f('GET', '/lease/' + data._id + '/inspections')).data[0].furniture).to.deep.equal(furniture);
  });

  it('Should separate the furnished income from the property income, and follow its limit', async () => {
    s = await createSCI();
    const { data: studio } = await s.f('POST', '/property', { label: 'Studio', type: 'dwelling' });
    const { data: bare } = await lease({ kind: 'empty', charges: 0, rent: 1000 });
    const { data: furnished } = await lease({ kind: 'furnished', charges: 0, property: studio._id });
    await s.operate('rent', 10000, { lease: bare._id });
    await s.operate('rent', 1000, { lease: furnished._id });
    await s.operate('repairs', 300, { property: studio._id });
    await s.operate('repairs', 200, { property: s.property._id });
    const { data } = await s.f('GET', '/income/' + YEAR);
    expect(data.total).to.include({ 1: 10000, 7: 20, 9: 200 });
    expect(data.commercial).to.include({ receipts: 1000, expenses: 300, result: 700, total: 11000, state: 'close' });
    await s.operate('rent', 500, { lease: furnished._id });
    const { data: share } = await s.f('GET', '/furnished/' + YEAR);
    expect(share.state).to.equal('exceeded');
    expect(share.share).to.be.closeTo(1500 / 11500, 1e-9);
    // The previous years count when only one is over the limit
    await s.operate('rent', 2000, { lease: furnished._id, date: NEXT + '-01-01' });
    await s.operate('rent', 15000, { lease: bare._id, date: NEXT + '-01-01' });
    expect((await s.f('GET', '/furnished/' + NEXT)).data.state).to.equal('exceeded');
    await s.operate('rent', 25000, { lease: bare._id, date: YEAR + '-01-01' });
    expect((await s.f('GET', '/furnished/' + NEXT)).data.state).to.equal('average');
    const is = await createSCI({ regime: 'is' });
    expectCode(await is.f('GET', '/furnished/' + YEAR), 'sci_regime');
  });
});

describe('Owner of furnished rentals in their own name', () => {
  let s;
  let lease;
  const getExercise = async (year = YEAR) => (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data.find(({ label }) => label === String(year));
  const getFurnished = async (year = YEAR) => (await s.f('GET', '/furnished/' + year)).data;
  const clearDrafts = async () => {
    for (const { _id } of (await s.f('GET', '/operations?state=draft')).data) {
      await s.f('DELETE', '/operation/' + _id);
    }
  };

  const create = async (company = {}) => {
    s = await createSCI({ regime: 'bic', company });
    lease = (await s.f('POST', '/lease', { property: s.property._id, tenants, startdate: YEAR + '-01-01', enddate: YEAR + '-12-31', rent: 1000, charges: 0, deposit: 0 })).data;
    await s.operate('owner_in', 200000, { date: YEAR + '-01-01' });
    await s.operate('purchase', 150000, { property: s.property._id, land: 30000, date: YEAR + '-01-01' });
    await s.operate('furniture', 7000, { property: s.property._id, date: YEAR + '-01-01' });
    await s.operate('rent', 12000, { lease: lease._id });
    await s.operate('repairs', 2000, { property: s.property._id });
    await s.operate('property_tax', 1000, { property: s.property._id });
    await s.operate('fees', 500);
  };
  const addAssets = async () => {
    const asset = (component, value, years) => s.f('POST', '/asset', { label: component, component, property: s.property._id, value, years, startdate: YEAR + '-01-01' });
    for (const values of [['land', 30000, 0], ['structure', 120000, 12], ['furniture', 7000, 7]]) {
      expect((await asset(...values)).status).to.equal(200);
    }
  };

  it('Should only have what an owner needs', async () => {
    await create();
    expect(lease.kind).to.equal('furnished');
    const keys = (await s.f('GET', '/categories')).data.map(({ key }) => key);
    expect(keys).to.include.members(['owner_in', 'owner_out', 'furniture']).and.not.include.members(['capital', 'dividends', 'corporate_tax']);
    expectCode(await s.operate('dividends', 1, { associate: s.associates[0]._id }), 'sci_regime');
    expect((await s.f('GET', '/income/' + YEAR)).data).to.include({ furnished: true, unfurnished: false });
    const types = (await s.f('GET', '/deadlines')).data.map(({ type }) => type);
    expect(types).to.include.members(['return_2031', 'return_2042', 'cfe']).and.not.include.members(['assembly', 'return_2072', 'return_2065']);
    const other = await createSCI();
    expectCode(await other.operate('owner_in', 1), 'sci_regime');
  });

  it('Should limit the depreciation, and keep the rest for later', async () => {
    await clearDrafts();
    await addAssets();
    const { micro, real, ismicro, owners } = await getFurnished();
    expect(ismicro).to.equal(false);
    expect(owners.map(({ over }) => over)).to.deep.equal([false, false]);
    expect(micro).to.include({ allowed: true, allowance: 6000, taxable: 6000 });
    // 11,000 € of depreciation for 9,000 € of rents less charges: the fees of the accountant make a deficit
    expect(real).to.include({ rents: 12000, charges: 3000, others: -500, depreciation: 11000, limit: 9000, deducted: 9000, deferred: 2000, profit: -500, taxable: -500, losses: 500 });
    expect(owners.map(({ taxable }) => taxable)).to.deep.equal([-300, -200]);
    const exercise = await getExercise();
    const { data: forms } = await s.f('GET', '/statements/' + exercise._id + '/forms');
    expect(forms.a).to.include({ '028': 157000, '030': 11000, 120: 200000 });
    expect(forms.a[110] - forms.a[112]).to.equal(forms.a[180]);
    const { status, data } = await s.f('PUT', '/statements/' + exercise._id + '/close', {});
    expect(status, JSON.stringify(data)).to.equal(200);
    expect(data).to.include({ closed: true, result: -2500 });
    expect(data.fiscal).to.include({ deferred: 2000, losses: 500 });
    expect(data.totals.assets).to.equal(data.totals.liabilities);
    expect((await getFurnished()).real).to.include({ deferred: 2000, taxable: -500 });
    // The result goes to the account of the owner, without any decision
    const next = await getExercise(NEXT);
    const { data: opening } = await s.getStatements(next._id);
    expect(opening.liabilities.find(({ code }) => code === '108').amount).to.equal(197500);
    expect(opening.liabilities.some(({ code }) => ['120', '129'].includes(code))).to.equal(false);
    expect(opening.fiscal).to.include({ previousdeferred: 2000 });
    expectCode(await s.f('PUT', '/statements/' + exercise._id + '/allocation', {}), 'allocation_done');
    const { data: { suggestions } } = await api('GET', s.base + '/tasks', { token: s.admin.token });
    expect((suggestions || []).map(({ type }) => type)).to.not.include('sci_allocate');
  });

  it('Should use the flat rate without fixed assets, then the real expenses', async () => {
    await create({ micro: true });
    await clearDrafts();
    const exercise = await getExercise();
    const { status, data } = await s.f('PUT', '/statements/' + exercise._id + '/close', {});
    expect(status, JSON.stringify(data)).to.equal(200);
    expect(data).to.include({ closed: true, result: 8500, micro: true });
    expect(data.fiscal).to.include({ taxable: 6000, allowance: 6000 });
    const changed = await s.f('PUT', '/company', { name: 'Owner', company: { ...s.condo.company, micro: false } });
    expect(changed.status, JSON.stringify(changed.data)).to.equal(200);
    // The depreciation of the first year is considered as deducted
    await addAssets();
    const { data: next } = await s.getStatements((await getExercise(NEXT))._id);
    const find = (list, code) => list.find((line) => line.code === code)?.amount;
    expect(next.assetgap).to.equal(0);
    expect(find(next.assets, '2813')).to.equal(-20000);
    expect(find(next.assets, '28184')).to.equal(-2000);
    expect(find(next.expenses, '681')).to.equal(11000);
    expect(find(next.liabilities, '108')).to.equal(200000 + 8500 - 11000);
    expect(next.totals.assets).to.equal(next.totals.liabilities);
  });

  it('Should leave the sale of a property out of the income', async () => {
    await create();
    await clearDrafts();
    await addAssets();
    await s.operate('sale', 180000, { property: s.property._id, date: YEAR + '-12-31' });
    const { data } = await s.getStatements((await getExercise())._id);
    expect(data.fiscal).to.include({ profit: -500, depreciation: 11000 });
    expect(data.income.find(({ code }) => code === '757').amount).to.equal(180000);
    expect(data.assets.some(({ code }) => ['211', '213', '2184', '28184'].includes(code))).to.equal(false);
    expect(data.totals.assets).to.equal(data.totals.liabilities);
  });

  it('Should start from an existing situation', async () => {
    s = await createSCI({ regime: 'bic', company: { previouslosses: 3000, previousdeferred: 1000 } });
    const asset = (component, value, years) => s.f('POST', '/asset', { label: component, component, property: s.property._id, value, years, startdate: YEAR - 2 + '-01-01' });
    await asset('structure', 100000, 50);
    await asset('furniture', 5000, 5);
    const { data: proposal } = await s.f('GET', '/opening');
    expect(proposal).to.include({ depreciation: 4000, furniture: 5000, furnituredepreciation: 2000 });
    expect(proposal.properties[0].amount).to.equal(100000);
    expect(proposal.currents).to.deep.equal([]);
    const applied = await s.f('POST', '/opening', { bank: 1000, properties: [{ target: s.property._id, label: 'Flat', amount: 100000, land: 0 }] });
    expect(applied.status, JSON.stringify(applied.data)).to.equal(200);
    const { data } = await s.getStatements((await getExercise())._id);
    expect(data.liabilities.map(({ code, amount }) => [code, amount])).to.deep.equal([['108', 100000], ['12', -3000]]);
    expect(data.assetgap).to.equal(0);
    expect(data.fiscal).to.include({ previousdeferred: 1000, deferred: 4000, losses: 3000 });
  });
});

describe('Tourist rentals', () => {
  let s;
  const stay = { source: 'Airbnb', fromdate: YEAR + '-07-01', todate: YEAR + '-07-31', nights: 20, gross: 2000, cleaning: 200, commission: 330, touristtax: 40 };
  const save = (values) => s.f('POST', '/season', { property: s.property._id, ...stay, ...values });
  const getYear = async (year = YEAR) => (await s.f('GET', '/seasons/' + year)).data;
  const getTasks = async () => (await api('GET', s.base + '/tasks', { token: s.admin.token })).data.suggestions;

  before(async () => {
    s = await createSCI({ regime: 'bic' });
    const saved = await s.f('PUT', '/property/' + s.property._id, { label: 'Flat', type: 'dwelling', tourism: { mainhome: true, limit: 90, classifieduntil: YEAR + '-12-31' } });
    expect(saved.status, JSON.stringify(saved.data)).to.equal(200);
  });

  it('Should refuse what is not possible', async () => {
    expectCode(await save({ nights: 32 }), 'season_dates');
    expectCode(await save({ todate: localDay(5) }), 'season_dates');
    expectCode(await save({ commission: 5000 }), 'season_amounts');
    expectCode(await save({ gross: 0, cleaning: 0 }), 'season_amounts');
    const { data: shop } = await s.f('POST', '/property', { label: 'Shop', type: 'commercial' });
    expectCode(await save({ property: shop._id }), 'season_property');
    expect((await s.call(s.associate.token)('POST', '/season', { ...stay, property: s.property._id })).status).to.equal(401);
    expect((await s.f('PUT', '/property/' + s.property._id, { label: 'Flat', type: 'dwelling', tourism: { number: '12' } })).status).to.equal(400);
  });

  it('Should write the income, the commission and the tourist tax', async () => {
    const { status, data } = await save({ paydate: YEAR + '-08-02' });
    expect(status, JSON.stringify(data)).to.equal(200);
    const drafts = (await s.f('GET', '/operations?state=draft')).data;
    expect(drafts.map(({ category, amount }) => [category, amount])).to.deep.equal([['seasonal_payout', 1910]]);
    // The payment follows the corrections until it is confirmed
    expect((await s.f('PUT', '/season/' + data._id, { ...stay, property: s.property._id, gross: 2100, paydate: YEAR + '-08-02' })).status).to.equal(200);
    expect((await s.f('GET', '/operations?state=draft')).data[0].amount).to.equal(2010);
    const [shown] = (await api('GET', s.base + '/calendar', { token: s.admin.token })).data.filter(({ type }) => type === 'stay');
    expect(shown).to.include({ target: data._id, property: s.property._id, label: 'Airbnb - Flat', nights: 20, amount: 2010 });
    expect([shown.date, shown.enddate].map((date) => date.slice(0, 10))).to.eql([stay.fromdate, stay.todate]);
    const performance = async () => (await s.f('GET', '/performance?from=' + YEAR + '-08-01&to=' + YEAR + '-08-31')).data.total;
    expect((await performance()).rents).to.equal(0);
    await s.f('PUT', '/operation/' + drafts[0]._id + '/confirm');
    expect(await performance()).to.include({ rents: 2300, expenses: 330, cash: 1970 });
    expectCode(await s.f('DELETE', '/season/' + data._id), 'season_used');
    const year = await getYear();
    expect(year).to.include({ expected: 0, taxdue: 40 });
    expect(year.total).to.include({ gross: 2100, cleaning: 200, commission: 330, touristtax: 40, net: 2010, nights: 20 });
    expect(year.properties[0]).to.include({ nights: 20, limit: 90, over: false, average: 105 });
    await s.operate('tourist_tax', 40, { date: YEAR + '-12-01' });
    expect((await getYear()).taxdue).to.equal(0);
    const [exercise] = (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data;
    const { data: statements } = await s.getStatements(exercise._id);
    expect(statements.income.map(({ code, amount }) => [code, amount])).to.deep.equal([['7061', 2300]]);
    expect(statements.expenses.map(({ code, amount }) => [code, amount])).to.deep.equal([['6222', 330]]);
    expect(statements.totals.assets).to.equal(statements.totals.liabilities);
  });

  it('Should tell which allowance applies, and follow the nights', async () => {
    const { micro, receipts } = (await s.f('GET', '/furnished/' + YEAR)).data;
    expect(receipts).to.deep.equal({ long: 0, classified: 2300, tourism: 0 });
    expect(micro.allowance).to.equal(1150);
    // A period over two years is divided between them
    const { status, data: last } = await save({ fromdate: YEAR + '-12-25', todate: NEXT + '-01-01', nights: 7, touristtax: 0 });
    expect(status, JSON.stringify(last)).to.equal(200);
    const [first, second] = [await getYear(), await getYear(NEXT)];
    expect(first.properties[0].nights + second.properties[0].nights).to.equal(27);
    expect(second.properties[0].nights).to.equal(1);
    expect((await s.f('GET', '/furnished/' + NEXT)).data.receipts).to.deep.equal({ long: 0, classified: 0, tourism: 2200 });
    expect((await s.f('DELETE', '/season/' + last._id)).status).to.equal(200);
    await save({ fromdate: YEAR + '-01-01', todate: YEAR + '-03-31', nights: 71 });
    expect((await getYear()).properties[0]).to.include({ nights: 91, over: true });
    const { data: { properties } } = await s.f('GET', '/profitability/' + YEAR);
    expect(properties.find(({ property }) => property === s.property._id)).to.include({ rents: 4500, expenses: 660, occupancy: 25 });
  });

  it('Should tell the managers about the number and the tourist tax', async () => {
    await save({ fromdate: NEXT + '-01-01', todate: NEXT + '-01-01', nights: 1 });
    expect((await getTasks()).map(({ type }) => type)).to.include.members(['season_number', 'season_tax']);
    await s.f('PUT', '/property/' + s.property._id, { label: 'Flat', type: 'dwelling', tourism: { number: '67482abc12345' } });
    expect((await s.f('GET', '/properties')).data.find(({ _id }) => _id === s.property._id).tourism.number).to.equal('67482ABC12345');
    expect((await getTasks()).map(({ type }) => type)).to.not.include('season_number');
  });

  it('Should count in the part of the furnished rentals of a company', async () => {
    s = await createSCI();
    await save({ touristtax: 0 });
    const { data } = await s.f('GET', '/furnished/' + YEAR);
    expect(data).to.include({ furnished: 2200, total: 2200, share: 1, state: 'exceeded' });
    const { commercial, total } = (await s.f('GET', '/income/' + YEAR)).data;
    expect(commercial).to.include({ receipts: 2200, expenses: 330, result: 1870 });
    expect(sum(Object.values(total))).to.equal(0);
  });
});
