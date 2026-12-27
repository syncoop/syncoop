import { expect } from 'chai';
import { expectCode } from '../books.js';
import { api } from '../helpers.js';
import { YEAR, createSCI } from '../sci.js';

const address = { street: '3 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
const LOTS = [
  { label: 'Appartement 1', type: 'dwelling', area: 50, share: 300 }, { label: 'Appartement 2', type: 'dwelling', area: 50, share: 300 }, { label: 'Local', type: 'commercial', area: 80, share: 370 },
  ...[1, 2, 3].map((n) => ({ label: 'Parking ' + n, type: 'parking', share: 10 }))
];

describe('Building with several properties', () => {
  let s, building, lots;
  const create = (values = {}) => s.f('POST', '/building', { label: 'Immeuble', address, purchasedate: YEAR + '-01-01', lots: LOTS, ...values });
  const getLots = async (id = building._id) => (await s.f('GET', '/properties')).data.filter((property) => property.building === id);
  const getBuilding = async (id = building._id) => (await s.f('GET', '/buildings')).data.find(({ _id }) => _id === id);
  const getKey = async (id) => (await api('GET', s.base + '/sharekeys', { token: s.admin.token })).data.find((key) => key.building === (id || building._id));
  const getShares = async (id) => Object.fromEntries((await getKey(id)).shares.map(({ item, value }) => [lots.find(({ _id }) => _id === item)?.label ?? item, value]));

  before(async () => {
    s = await createSCI();
    building = (await create()).data;
    lots = await getLots();
  });

  it('Should create the building with its properties and its share key', async () => {
    expect(lots).to.have.length(6);
    lots.forEach((lot) => expect(lot.address.street).to.equal(address.street));
    expect(await getShares()).to.eql({ 'Appartement 1': 300, 'Appartement 2': 300, Local: 370, 'Parking 1': 10, 'Parking 2': 10, 'Parking 3': 10 });
    expect((await create({ lots: [] })).status).to.equal(400);
    const count = (await s.f('GET', '/buildings')).data.length;
    expect((await create({ lots: [LOTS[0], { label: 'x', type: 'castle' }] })).status).to.equal(400);
    expect((await s.f('GET', '/buildings')).data).to.have.length(count);
    const key = await getKey();
    const url = s.base + '/sharekey/' + key._id;
    expectCode(await api('PUT', url, { token: s.admin.token, body: { label: 'x', shares: key.shares } }), 'key_building');
    expectCode(await api('DELETE', url, { token: s.admin.token }), 'key_building');
  });

  it('Should follow the changes of the properties', async () => {
    const other = (await create({ label: 'Annexe', lots: [{ label: 'A', type: 'other', area: 30 }, { label: 'B', type: 'other', area: 10 }] })).data;
    const get = async () => (await getKey(other._id))?.shares.map(({ value }) => value);
    expect(await get()).to.eql([30, 10]);
    const [a, b] = await getLots(other._id);
    await s.f('PUT', '/property/' + a._id, { ...a, share: 5 });
    expect(await get()).to.eql([5]);
    await s.f('PUT', '/building/' + other._id, { label: 'Annexe', address: { ...address, street: '5 rue du Test' }, purchasedate: YEAR + '-02-01' });
    expect((await getLots(other._id)).map((lot) => [lot.address.street, lot.purchasedate.slice(0, 10)])).to.eql([1, 2].map(() => ['5 rue du Test', YEAR + '-02-01']));
    expect((await getKey(other._id)).label).to.equal('Annexe');
    expectCode(await s.f('DELETE', '/building/' + other._id), 'building_used');
    await s.f('PUT', '/property/' + a._id, { ...a, building: null });
    expect((await s.f('DELETE', '/property/' + b._id)).status).to.equal(200);
    expect(await getKey(other._id)).to.equal(undefined);
    expect((await s.f('DELETE', '/building/' + other._id)).status).to.equal(200);
    expect((await s.f('DELETE', '/property/' + a._id)).status).to.equal(200);
  });

  it('Should divide the purchase, the loan and the expenses of the building', async () => {
    const { key } = await getBuilding();
    const shop = lots.find(({ label }) => label === 'Local');
    const flat = lots.find(({ label }) => label === 'Appartement 1');
    const tenants = [{ firstname: 'Tina', lastname: 'Tenant' }];
    const lease = (await s.f('POST', '/lease', { property: shop._id, kind: 'professional', tenants, startdate: YEAR + '-01-01', rent: 1000, charges: 0, deposit: 0, paymentday: 1 })).data;
    await s.operate('purchase', 500000, { key, land: 100000 });
    await s.operate('works', 10000, { key });
    await s.operate('property_tax', 2000, { key, recoverable: 1000 });
    const loan = (await s.f('POST', '/loan', { label: 'Prêt', key, amount: 120000, rate: 3, months: 120, firstdate: YEAR + '-01-05', insurance: 10 })).data;
    const drafts = (await s.f('GET', '/operations?state=draft&year=' + YEAR)).data.filter((operation) => operation.loan === loan._id);
    expect(drafts).to.have.length(12);
    drafts.forEach((draft) => expect(draft.key).to.equal(key));
    const [first] = drafts;
    expect((await s.f('PUT', '/operation/' + first._id, { ...first, state: 'confirmed' })).status).to.equal(200);
    const income = (await s.f('GET', '/income/' + YEAR)).data;
    const { lines } = income.properties.find(({ property }) => property === shop._id);
    expect(lines['17']).to.be.closeTo((first.interest + first.insurance) * 0.37, 0.011);
    expect(lines['12']).to.equal(370);
    const profit = (await s.f('GET', '/profitability/' + YEAR)).data;
    expect(profit.properties.find(({ property }) => property === shop._id)).to.include({ invested: 188700, interests: lines['17'] });
    expect((await s.f('GET', '/lease/' + lease._id + '/charges/' + YEAR)).data.items.map(({ amount }) => amount)).to.eql([370]);
    const gains = (await s.f('GET', '/gains')).data;
    expect(gains.find(({ property }) => property === flat._id).proposal).to.include({ purchase: 150000, works: 3000 });
    // A property cannot leave a building where something was already shared
    expectCode(await s.f('PUT', '/property/' + flat._id, { ...flat, building: null }), 'building_shared');
    expectCode(await s.f('DELETE', '/property/' + flat._id), 'building_shared');
  });

  it('Should leave out what is already sold, then sell the rest at once', async () => {
    const { key } = await getBuilding();
    const flat = lots.find(({ label }) => label === 'Appartement 1');
    await s.operate('sale', 200000, { property: flat._id, date: YEAR + '-09-01' });
    await s.operate('insurance', 700, { key, date: YEAR + '-10-01' });
    const get = async (label) => (await s.f('GET', '/income/' + YEAR)).data.properties.find((item) => item.label === label)?.lines;
    expect((await get('Appartement 1'))['8']).to.equal(undefined);
    expect((await get('Local'))['8']).to.equal(370);
    const { data: sale } = await s.operate('sale', 700000, { key, date: YEAR + '-12-01' });
    const days = async () => (await getLots()).map(({ saledate }) => saledate?.slice(5, 10)).sort();
    expect(await days()).to.eql(['09-01', ...Array(5).fill('12-01')]);
    expect((await s.f('GET', '/gains')).data.find(({ label }) => label === 'Local').values.price).to.equal(370000);
    await s.f('DELETE', '/operation/' + sale._id);
    expect((await days()).filter(Boolean)).to.eql(['09-01']);
  });

  it('Should divide the fixed assets, one for each property', async () => {
    const is = await createSCI({ regime: 'is', admin: s.admin, hoa: s.hoa });
    const { data: created } = await is.f('POST', '/building', { label: 'Immeuble', address, lots: LOTS });
    const { key } = (await is.f('GET', '/buildings')).data.find(({ _id }) => _id === created._id);
    expect((await is.f('POST', '/components', { key, land: 100000, building: 400000, startdate: YEAR + '-01-01' })).status).to.equal(200);
    const assets = (await is.f('GET', '/assets')).data;
    expect(assets.reduce((total, { value }) => total + value, 0)).to.be.closeTo(500000, 0.01);
    const shop = (await is.f('GET', '/properties')).data.find(({ label }) => label === 'Local');
    expect(assets.filter(({ property }) => property === shop._id).reduce((total, { value }) => total + value, 0)).to.be.closeTo(185000, 0.01);
    await is.f('POST', '/asset', { key, label: 'Toiture', component: 'structure', value: 1000, years: 25, startdate: YEAR + '-03-01' });
    expect((await is.f('GET', '/assets')).data.filter(({ label }) => label === 'Toiture').map(({ value }) => value).sort((a, b) => a - b)).to.eql([10, 10, 10, 300, 300, 370]);
  });

  it('Should separate the furnished and unfurnished properties of an owner', async () => {
    const o = await createSCI({ regime: 'bic', admin: s.admin, hoa: s.hoa, company: { manager: 'Olga Owner' } });
    const { data: created } = await o.f('POST', '/building', { label: 'Immeuble', address, lots: LOTS.slice(0, 2) });
    const { key } = (await o.f('GET', '/buildings')).data.find(({ _id }) => _id === created._id);
    const [one, two] = (await o.f('GET', '/properties')).data.filter(({ building: id }) => id === created._id);
    for (const [property, kind] of [[one, 'furnished'], [two, 'empty']]) {
      expect((await o.f('POST', '/lease', { property: property._id, kind, tenants: [{ firstname: 'T', lastname: kind }], startdate: YEAR + '-01-01', rent: 500, charges: 0, deposit: 0, paymentday: 1 })).status).to.equal(200);
    }
    await o.operate('property_tax', 1000, { key });
    const income = (await o.f('GET', '/income/' + YEAR)).data;
    expect(income.properties.find(({ property }) => property === two._id).lines['12']).to.equal(500);
    expect(income.properties.some(({ property }) => property === one._id)).to.equal(false);
  });
});
