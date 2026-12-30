import { expect } from 'chai';
import { expectCode } from '../books.js';
import { api } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

const tenants = [{ firstname: 'Tom', lastname: 'Tenant', email: 'tom@example.com' }];

describe('Unfurnished rentals of an owner in their own name', () => {
  let s;
  let house;
  const getExercise = async (year = YEAR) => (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data.find(({ label }) => label === String(year));
  const getIncome = async (year = YEAR) => (await s.f('GET', '/income/' + year)).data;
  const getFurnished = async (year = YEAR) => (await s.f('GET', '/furnished/' + year)).data;
  const lease = async (property, kind, values = {}) => {
    const { status, data } = await s.f('POST', '/lease', { property: property._id, kind, tenants, startdate: YEAR + '-01-01', enddate: YEAR + '-12-31', rent: 1000, charges: 0, deposit: 0, ...values });
    expect(status, JSON.stringify(data)).to.equal(200);
    return data;
  };
  const clearDrafts = async () => {
    for (const { _id } of (await s.f('GET', '/operations?state=draft')).data) {
      await s.f('DELETE', '/operation/' + _id);
    }
  };

  it('Should keep both kinds of rentals apart', async () => {
    s = await createSCI({ regime: 'bic' });
    house = (await s.f('POST', '/property', { label: 'House', type: 'dwelling' })).data;
    const furnished = await lease(s.property, 'furnished');
    const bare = await lease(house, 'empty', { rent: 500 });
    await s.operate('owner_in', 300000, { date: YEAR + '-01-01' });
    await s.operate('purchase', 120000, { property: s.property._id, date: YEAR + '-01-01' });
    await s.operate('purchase', 100000, { property: house._id, land: 20000, date: YEAR + '-01-01' });
    const { data: loan } = await s.f('POST', '/loan', { label: 'Loan', property: house._id, amount: 50000, rate: 1, months: 120, firstdate: NEXT + '-01-01' });
    await s.operate('loan_in', 50000, { loan: loan._id, date: YEAR + '-01-02' });
    await s.operate('loan_payment', 1500, { loan: loan._id, interest: 400, insurance: 100 });
    await s.operate('rent', 12000, { lease: furnished._id });
    await s.operate('rent', 6000, { lease: bare._id });
    await s.operate('property_tax', 600, { property: s.property._id });
    await s.operate('repairs', 1000, { property: house._id });
    await s.operate('fees', 300);
    expect((await s.f('POST', '/asset', { label: 'Flat', component: 'structure', property: s.property._id, value: 120000, years: 24, startdate: YEAR + '-01-01' })).status).to.equal(200);
    // The fees without property follow the receipts: 12,000 and 6,000
    const { real, furnished: has, unfurnished } = await getFurnished();
    expect({ has, unfurnished }).to.deep.equal({ has: true, unfurnished: true });
    expect(real).to.include({ rents: 12000, charges: 600, others: -200, depreciation: 5000, deducted: 5000, taxable: 6200 });
    const income = await getIncome();
    expect(income.total).to.include({ 1: 6000, 6: 100, 7: 20, 9: 1000, 17: 500, 18: 4380 });
    expect(income).to.not.have.property('commercial');
    expect(income.owners.map(({ used, micro, real: result }) => [used, micro.taxable, result.taxable])).to.deep.equal([['micro', 2520, 2628], ['micro', 1680, 1752]]);
    expect(income.owners[0].micro.social).to.deep.equal({ rate: 17.2, amount: 433.44 });
    const types = (await s.f('GET', '/deadlines')).data.map(({ type }) => type);
    expect(types).to.include.members(['return_2031', 'return_2042', 'return_2044']);
    expect((await s.f('GET', '/overview')).data.kinds).to.deep.equal({ furnished: true, bare: true });
  });

  it('Should close the year without the fixed assets of an unfurnished property, and fill in the forms', async () => {
    await clearDrafts();
    const exercise = await getExercise();
    const { data: forms } = await s.f('GET', '/statements/' + exercise._id + '/forms');
    expect(forms.a).to.include({ '028': 120000, '030': 5000, 156: 0, 136: 6200 });
    expect(forms.b).to.include({ 218: 12000, 254: 5000, 294: 0, 310: 6200 });
    expect(forms.b).not.to.have.any.keys('352', '354', '360', '370', '372');
    expect(forms.a[110] - forms.a[112]).to.equal(forms.a[180]);
    const { status, data } = await s.f('PUT', '/statements/' + exercise._id + '/close', {});
    expect(status, JSON.stringify(data)).to.equal(200);
    expect(data).to.include({ assetgap: 0, result: 18000 - 600 - 1000 - 300 - 500 - 5000 });
    expect(data.totals.assets).to.equal(data.totals.liabilities);
    expect((await getFurnished()).real).to.include({ taxable: 6200 });
    expect((await s.getStatements((await getExercise(NEXT))._id)).data.assetgap).to.equal(0);
  });

  it('Should keep the deficit of the real expenses for the next years', async () => {
    s = await createSCI({ regime: 'bic', company: { previousproperty: 1000 } });
    const bare = await lease(s.property, 'empty', { enddate: undefined });
    await s.operate('rent', 10000, { lease: bare._id });
    await s.operate('repairs', 40000, { property: s.property._id });
    const save = (year, values) => s.f('PUT', '/income/' + year, { prorata: false, adjustments: [], ...values });
    expect((await save(YEAR, { flatrate: false, energyworks: 5000 })).status).to.equal(200);
    const { owners, energyworks } = await getIncome();
    expect(energyworks).to.equal(5000);
    const [first] = owners;
    // 60% of a deficit of 30,020 euros
    expect(first.used).to.equal('real');
    expect(first.real).to.deep.include({ profit: -18012, global: YEAR <= 2027 ? 13700 : 10700, deficits: [{ year: YEAR - 1, amount: 600 }, { year: YEAR, amount: YEAR <= 2027 ? 4312 : 7312 }] });
    await s.operate('rent', 20000, { lease: bare._id, date: NEXT + '-01-01' });
    const [next] = (await getIncome(NEXT)).owners;
    expect(next).to.include({ allowed: true, used: 'micro' });
    expect(next.micro).to.include({ profit: 8400, useddeficits: YEAR <= 2027 ? 4912 : 7912 });
    // Only unfurnished rentals: nothing about the other ones
    expect(await getFurnished()).to.include({ furnished: false, unfurnished: true });
    expect((await s.f('GET', '/deadlines')).data.map(({ type }) => type)).to.not.include.members(['return_2031', 'cfe']);
    expect((await s.getStatements((await getExercise())._id)).data).to.include({ assetgap: 0 });
  });

  it('Should divide by days a property rented in both ways', async () => {
    s = await createSCI({ regime: 'bic' });
    const days = (Date.UTC(YEAR, 6, 1) - Date.UTC(YEAR, 0, 1)) / 86400000;
    const total = (Date.UTC(YEAR + 1, 0, 1) - Date.UTC(YEAR, 0, 1)) / 86400000;
    await lease(s.property, 'empty', { enddate: YEAR + '-06-30' });
    await lease(s.property, 'furnished', { startdate: YEAR + '-07-01' });
    await s.operate('repairs', 1000, { property: s.property._id });
    const bare = Math.round(1000 * days / total * 100) / 100;
    expect((await getIncome()).total[9]).to.equal(bare);
    expect((await getFurnished()).real.charges).to.be.closeTo(1000 - bare, 0.011);
  });

  it('Should follow the social contributions', async () => {
    s = await createSCI({ regime: 'bic' });
    const furnished = await lease(s.property, 'furnished', { rent: 2000 });
    await s.operate('rent', 24000, { lease: furnished._id });
    // 60% and 40% of it: under the limit for each owner
    const before = await getFurnished();
    expect(before.paid).to.equal(0);
    expect(before.owners.map(({ receipts, state }) => [receipts, state])).to.deep.equal([[14400, 'none'], [9600, 'none']]);
    await s.operate('social_contributions', 1500);
    const { owners, paid, real } = await getFurnished();
    expect(paid).to.equal(1500);
    expect(real).to.include({ charges: 0, others: -1500, taxable: 22500 });
    expect(owners.map(({ taxable }) => taxable)).to.deep.equal([13500, 9000]);
    expect(owners[0].levies.rate).to.equal(YEAR >= 2025 ? 18.6 : 17.2);
    await s.f('POST', '/season', { property: s.property._id, source: 'Direct', fromdate: YEAR + '-02-01', todate: YEAR + '-02-20', nights: 19, gross: 50000, cleaning: 0, commission: 0, touristtax: 0 });
    const after = (await getFurnished()).owners;
    expect(after.map(({ state }) => state)).to.deep.equal(['due', 'compare']);
    expect(after[0]).to.not.have.property('levies');
    const other = await createSCI();
    expectCode(await other.operate('social_contributions', 1), 'sci_regime');
  });
});

describe('Capital gains', () => {
  let s;
  const getGain = async () => {
    const { status, data } = await s.f('GET', '/gains');
    expect(status, JSON.stringify(data)).to.equal(200);
    return data[0];
  };

  it('Should estimate a sale, then use the real one', async () => {
    s = await createSCI({ regime: 'ir' });
    await s.f('PUT', '/property/' + s.property._id, { label: 'Flat', type: 'dwelling', purchasedate: YEAR - 9 + '-01-01' });
    expect((await getGain()).missing).to.deep.equal(['purchase', 'price']);
    await s.operate('purchase', 100000, { property: s.property._id, date: YEAR + '-01-01' });
    const saved = await s.f('PUT', '/gain/' + s.property._id, { price: 200000, saledate: YEAR + 1 + '-01-01' });
    expect(saved.status, JSON.stringify(saved.data)).to.equal(200);
    const { result, sold } = await getGain();
    expect(sold).to.equal(false);
    expect(result).to.include({ years: 10, gain: 77500, taxable: 54250 });
    await s.f('PUT', '/gain/' + s.property._id, { salecosts: 2000 });
    expect((await getGain()).missing).to.deep.equal(['price']);
    await s.operate('sale', 180000, { property: s.property._id, date: YEAR + '-12-31' });
    const done = await getGain();
    expect(done.sold).to.equal(true);
    expect(done.result).to.include({ years: 9, price: 180000, netprice: 178000, gain: 55500 });
    expect((await s.call(s.associate.token)('PUT', '/gain/' + s.property._id, { price: 1 })).status).to.equal(401);
    // An associate who lives there: 60% of the shares, for half of the building
    const exempt = (type) => s.f('PUT', '/gain/' + s.property._id, { salecosts: 2000, exemptions: [{ associate: s.associates[0]._id, type, rate: 50 }] });
    expect((await exempt('home')).status).to.equal(200);
    const { result: free } = await getGain();
    expect(free.exempted).to.equal(16650);
    expect(free.taxable).to.equal(Math.round(done.result.taxable * 70) / 100);
    expect((await exempt('modest')).status).to.equal(400);
    const is = await createSCI({ regime: 'is' });
    expectCode(await is.f('GET', '/gains'), 'sci_regime');
  });

  it('Should add back the deducted depreciation of an owner, who have their own limits', async () => {
    s = await createSCI({ regime: 'bic' });
    const { data: lease } = await s.f('POST', '/lease', { property: s.property._id, kind: 'furnished', tenants, startdate: YEAR + '-01-01', enddate: YEAR + '-12-31', rent: 300, charges: 0, deposit: 0 });
    await s.operate('rent', 3600, { lease: lease._id });
    await s.operate('purchase', 100000, { property: s.property._id, date: YEAR + '-01-01' });
    const asset = (component, value, years) => s.f('POST', '/asset', { label: component, component, property: s.property._id, value, years, startdate: YEAR + '-01-01' });
    await asset('structure', 100000, 20);
    await asset('furniture', 5000, 5);
    await s.f('PUT', '/gain/' + s.property._id, { price: 160000, saledate: YEAR + '-12-31' });
    // 6,000 of depreciation, limited to the 3,600 of rents: 5,000 / 6,000 of it is about the flat. Nothing is deducted afterwards, without rent
    const { result, owners, proposal } = await getGain();
    expect(proposal.depreciation).to.equal(3000);
    expect(result).to.include({ depreciation: 3000, gain: 55500, taxable: 55500 });
    // The whole gain is above 50,000, but not the one of each owner
    expect(result.taxes.surtax).to.equal(0);
    expect(owners.map(({ gain }) => gain)).to.deep.equal([33300, 22200]);
    await s.f('PUT', '/gain/' + s.property._id, { price: 160000, saledate: YEAR + '-12-31', residence: true });
    expect((await getGain()).result.gain).to.equal(52500);
    // Each owner has their own exemptions, on their share
    const exempt = (exemptions) => s.f('PUT', '/gain/' + s.property._id, { price: 160000, saledate: YEAR + '-12-31', exemptions });
    const [one, two] = s.associates.map(({ _id }) => _id);
    expect((await exempt([{ associate: one, type: 'home', rate: 100 }, { associate: two, type: 'modest', rate: 50 }])).status).to.equal(200);
    const free = await getGain();
    expect(free.owners.map(({ exempted, taxable }) => [exempted, taxable])).to.deep.equal([[33300, 0], [11100, 11100]]);
    expect(free.result).to.include({ gain: 55500, exempted: 44400, taxable: 11100 });
    for (const wrong of [[{ associate: s.property._id, type: 'home', rate: 100 }], [{ associate: one, type: 'home', rate: 100 }, { associate: one, type: 'first', rate: 10 }], [{ associate: one, type: 'home', rate: 101 }]]) {
      expect((await exempt(wrong)).status).to.equal(400);
    }
    await exempt([]);
    const setProfessional = async ({ _id, name }) => {
      const [firstname, lastname] = name.split(' ');
      const { status, data } = await s.f('PUT', '/associate/' + _id, { firstname, lastname, email: '', professional: true });
      expect(status, JSON.stringify(data)).to.equal(200);
    };
    const [first, second] = s.associates;
    await setProfessional(second);
    const partial = await getGain();
    expect(partial.owners[1]).to.include({ professional: true }).and.not.have.property('gain');
    expect(partial.result.total).to.equal(partial.owners[0].total);
    await setProfessional(first);
    const professional = await getGain();
    expect(professional.professional).to.equal(true);
    expect(professional).to.not.have.property('result');
  });
});

describe('VAT of the tourist rentals', () => {
  let s;
  const stay = { source: 'Airbnb', fromdate: YEAR + '-02-01', todate: YEAR + '-02-20', nights: 10, gross: 1000, cleaning: 100, commission: 150, touristtax: 0, foreign: true };
  const save = (values) => s.f('POST', '/season', { property: s.property._id, ...stay, ...values });
  const setCompany = async (company) => {
    const { status, data } = await s.f('PUT', '/company', { name: 'Owner', company: { regime: 'bic', ...company } });
    expect(status, JSON.stringify(data)).to.equal(200);
  };
  const getTasks = async () => (await api('GET', s.base + '/tasks', { token: s.admin.token })).data.suggestions.map(({ type }) => type);
  const getStatements = async () => {
    const exercise = (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data.find(({ label }) => label === String(YEAR));
    return (await s.getStatements(exercise._id)).data;
  };

  it('Should declare the commissions of the foreign platforms, even for an exempted owner', async () => {
    s = await createSCI({ regime: 'bic' });
    const { status, data } = await save();
    expect(status, JSON.stringify(data)).to.equal(200);
    await save({ source: 'French platform', foreign: false });
    expect(await getTasks()).to.include('season_commissions');
    // The VAT is an expense: 150 + 30, and 150
    expect((await getStatements()).expenses.map(({ code, amount }) => [code, amount])).to.deep.equal([['6222', 330]]);
    await setCompany({ vat: 'month', vatscope: 'commissions' });
    expect(await getTasks()).to.not.include('season_commissions');
    expectCode(await s.operate('repairs', 120, { vat: 20 }), 'vat_company');
    const { data: vat } = await s.f('GET', '/vat/' + YEAR + '-02');
    expect(vat.lines).to.include({ A1: 0, A3: 150, '08': 150, '08t': 30, 16: 30, 20: 0, 28: 30 });
    const periods = (await s.f('GET', '/deadlines')).data.filter(({ type }) => type === 'vat_return').map(({ label }) => label);
    expect(periods).to.deep.equal([YEAR + '-02']);
    expect((await s.f('POST', '/vat/' + YEAR + '-02')).status).to.equal(200);
    const [payment] = (await s.f('GET', '/operations?state=draft')).data;
    expect(payment).to.include({ category: 'vat_payment', amount: 30 });
    const statements = await getStatements();
    expect(statements.liabilities.find(({ code }) => code === '44551').amount).to.equal(30);
    expect(statements.totals.assets).to.equal(statements.totals.liabilities);
  });

  it('Should apply the VAT to the stays with hotel services', async () => {
    s = await createSCI({ regime: 'bic' });
    await s.f('PUT', '/property/' + s.property._id, { label: 'Flat', type: 'dwelling', tourism: { services: true } });
    await save({ gross: 90000, commission: 0 });
    expect((await s.f('GET', '/seasons/' + YEAR)).data.vat).to.include({ state: 'over', receipts: 90100, liable: false });
    expect((await s.f('GET', '/seasons/' + NEXT)).data.vat.state).to.equal('exceeded');
    expect(await getTasks()).to.include('season_vat');
    await setCompany({ vat: 'quarter' });
    await save();
    const { data } = await s.f('GET', '/seasons/' + YEAR);
    expect(data.vat).to.include({ state: 'none', liable: true });
    expect(data.total.vat).to.equal(100);
    // 1,100 with 10% of VAT. The VAT of the commission is deducted
    const { data: vat } = await s.f('GET', '/vat/' + YEAR + '-01');
    expect(vat.lines).to.include({ A1: 1000, A3: 150, '9B': 1000, '9Bt': 100, '08': 150, '08t': 30, 16: 130, 20: 30, 28: 100 });
    const { receipts, real } = (await s.f('GET', '/furnished/' + YEAR)).data;
    expect(receipts.tourism).to.equal(91100);
    expect(real.charges).to.equal(150);
  });
});
