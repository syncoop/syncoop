import { expect } from 'chai';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { createSCI } from '../sci.js';

describe('Property acquisitions and municipal prices', () => {
  it('uses the linked purchase once and keeps the lot history separate from public estate data', async () => {
    const c = await createCondominium();
    const sci = await createSCI({ admin: c.admin, hoa: c.hoa });
    const estate = c.estates[0]._id;
    const link = { condo: c.condo._id, estate };
    const call = (method, body, token = c.admin.token, path = '') => api(method, c.base + '/market/' + estate + path, { token, body });
    const values = { label: 'Appartement', type: 'dwelling', dwellingtype: 'flat', link, address: { country: 'FR', street: '1 rue du Test', city: 'Bordeaux', postalcode: '33000' }, purchasedate: '2022-01-01', purchaseprice: 220000 };
    const update = body => sci.f('PUT', '/property/' + sci.property._id, body);
    expect((await update({ ...values, purchaseprice: -1 })).status).to.equal(400);
    expect((await update(values)).status).to.equal(200);
    expect((await sci.f('POST', '/property', values)).data.code).to.equal('link_duplicate');
    expect((await sci.f('GET', '/gains')).data[0].proposal.purchase).to.equal(220000);
    const add = date => call('POST', { date, price: 180000 }, c.admin.token, '/prices');
    expect((await add('2022-01-01')).status).to.equal(400);
    const older = await add('2018-01-01');
    expect(older.status).to.equal(200);
    const history = (await call('GET')).data.history;
    expect(history.map(item => item.price)).to.eql([220000, 180000]);
    expect(history[0].linked).to.equal(true);
    const linked = await api('GET', sci.base + '/market/' + sci.property._id, { token: c.admin.token });
    expect(linked.data).to.include({ type: 'flat', city: 'Bordeaux', postcode: '33000' });
    expect(linked.data.history.map(item => item.price)).to.eql([220000, 180000]);
    const search = body => call('POST', body, c.admin.token, '/search');
    expect((await search({ postcode: '33000' })).status).to.equal(404);
    const modules = (await import('../../container.js')).default.get('module');
    const xml = '<Series IDBANK="010567062"><Obs TIME_PERIOD="2022-Q1" OBS_VALUE="100"/><Obs TIME_PERIOD="2025-Q3" OBS_VALUE="112"/></Series>';
    const provider = useProviders(url => url.includes('bdm.insee.fr') ? { body: Buffer.from(xml) } : url.includes('gaspar') ? {
      body: { data: [{ code_insee: '33063', risques_detail: [
        { num_risque: '112', libelle_risque_long: 'Crue' },
        { num_risque: '11', libelle_risque_long: 'Inondation' },
        { num_risque: '112', libelle_risque_long: 'Crue' },
        { libelle_risque_long: 'Séisme' }
      ] }] }
    } : ({
      body: url.includes('geocodage/search') ? { features: [{
        geometry: { coordinates: [0, 0] }, properties: { type: 'housenumber', score: 0.95, postcode: '33000', id: 'TEST' }
      }] } : url.includes('data.ademe.fr') ? { results: [{ numero_dpe: 'TEST', etiquette_dpe: 'B' }] }
        : url.includes('cadastre/parcelle') ? { features: [{ properties: { idu: 'TEST', contenance: 123 } }] }
          : url.includes('zone-urba') ? { features: [{ properties: { libelle: 'UA' } }] }
            : url.includes('geocodage/reverse') ? { features: [{ properties: { category: ['école'], distance: 45 } }] }
              : url.includes('geo.api.gouv.fr') ? [{ nom: 'Bordeaux', code: '33063', population: 260000, surface: 4900 }] : { data: [] }
    }));
    try {
      await modules.setActive('dvf', true);
      expect((await search({ postcode: '33000' })).data[0]).to.include({ name: 'Bordeaux', code: '33063' });
      expect((await search({ code: '33063' })).data.reason).to.equal('emptySales');
      const index = body => call('POST', body, c.admin.token, '/index');
      expect((await index({ postcode: '67000', type: 'flat' })).data).to.include({ estimate: 246400, percent: 12, from: '2022-T1', to: '2025-T3' });
      expect((await index({ postcode: '97600', type: 'flat' })).data.reason).to.equal('mainland');
      expect((await index({ postcode: '57000', type: 'flat' })).data.estimate).to.equal(246400);
      expect(provider.calls).to.have.length(3);
      const card = await api('GET', sci.base + '/market/' + sci.property._id + '?estimate=1', { token: c.admin.token });
      expect(card.data.summary).to.include({ count: 1, mean: 246400, code: '33063' });
      expect(provider.calls).to.have.length(3);
      expect(provider.calls.at(-1).url).not.to.include('67000');
      const locality = async () => (await api('GET', sci.base + '/market/' + sci.property._id + '/locality', { token: c.admin.token })).data;
      expect(await locality()).to.eql({});
      const user = await createUser();
      const access = () => api('GET', c.base + '/market/locality/enabled', { token: user.token });
      expect((await call('GET', undefined, user.token, '/locality')).status).not.to.equal(200);
      await api('POST', c.base + '/estate/' + estate + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: user.email } } });
      expect((await access()).data).to.eql({ enabled: false });
      await modules.setActive('commune', true);
      expect((await access()).data).to.eql({ enabled: true });
      const read = await call('GET', undefined, user.token, '/locality');
      expect(read.status).to.equal(200);
      expect(read.data).to.have.keys('town');
      expect((await call('GET', undefined, user.token)).status).to.equal(401);
      expect((await locality()).town).to.include({ area: 49, name: 'Bordeaux' });
      await modules.setActive('georisques', true);
      const hazards = [{ title: 'Inondation', details: ['Crue'] }, { title: 'Séisme', details: [] }];
      expect((await locality()).hazards).to.eql(hazards);
      await modules.setActive('commune', false);
      expect(await locality()).to.eql({ town: { code: '33063', name: 'Bordeaux' }, hazards });
      const nearby = () => api('GET', sci.base + '/market/' + sci.property._id + '/nearby', { token: c.admin.token });
      expect((await nearby()).status).to.equal(404);
      for (const id of ['loyers', 'cadastre', 'urbanisme', 'proximite', 'dpe']) await modules.setActive(id, true);
      const info = await locality();
      expect(info).not.to.have.property('rent');
      expect(info.sources).to.have.length(4);
      // The lot is in Strasbourg. Never substitute the linked SCI's Bordeaux address.
      expect((await call('GET', undefined, user.token, '/nearby')).data).to.eql({ reason: 'noPoint' });
      expect(provider.calls.at(-1).url).to.include('67000');
      const { values: local } = (await nearby()).data;
      expect(local.dpe[0].energy).to.equal('B');
      expect(local.cadastre[0].area).to.equal(123);
      expect(local.urbanisme.zones).to.eql(['UA']);
      expect(local.urbanisme.easements).to.equal(null);
      expect(local.proximite[0].distance).to.equal(45);
      expect(JSON.stringify(provider.calls)).not.to.include('220000');
    } finally {
      provider.stop();
      for (const id of ['loyers', 'cadastre', 'urbanisme', 'proximite', 'dpe']) await modules.setActive(id, false);
      await modules.setActive('commune', false);
      await modules.setActive('georisques', false);
      await modules.setActive('dvf', false);
    }

    expect((await call('DELETE', undefined, c.admin.token, '/prices/' + older.data._id)).status).to.equal(200);
    expect((await call('GET')).data.history).to.have.length(1);
  });

  it('averages one independent value per automatic method and tolerates missing sources', async () => {
    const { estimateMarket } = await import('../../services/market.js');
    const context = { type: 'flat', area: 50, history: [], address: { country: 'FR', city: 'St Étienne', postalcode: '42000' } };
    const index = { method: 'index', evaluate: async () => ({ estimate: 999999 }) };
    const dvf = {
      towns: async () => [{ code: '42218', name: 'Saint-Étienne' }, { code: '42000', name: 'Other' }],
      sales: async () => [{ annee_mois: '2025-02', nb_ventes_appartement: 13, moy_prix_m2_appartement: 3000 }]
    };
    const result = await estimateMarket([index, dvf], context, { estimate: 250000 });
    expect(result).to.include({ code: '42218', mean: 200000, count: 2 });
    dvf.sales = async () => { throw new Error('offline'); };
    expect(await estimateMarket([index, dvf], context)).to.include({ mean: 999999, count: 1 });
    expect(await estimateMarket([], context)).not.to.have.property('mean');
  });

  it('does not guess between towns sharing a postal code', async () => {
    const { matchTown } = await import('../../modules/municipalities.js');
    const towns = [{ name: 'Saint-Étienne' }, { name: 'Villars' }];
    expect(matchTown(towns, 'St Etienne')).to.equal(towns[0]);
    expect(matchTown(towns, '')).to.equal(null);
  });

  it('prefers the most specific series covering the purchase quarter', async () => {
    const { evaluate } = await import('../../modules/notairesinsee/index.js');
    const history = [{ date: '2015-04-15', price: 250000 }];
    const load = async () => ['062', '070', '010', '024', '074', '104', '066', '068'].map(id => ({
      type: '010567' + id, values: { '2015-T2': 100, '2025-T1': 125 }
    }));
    const region = async (postalcode, city, type = 'flat') =>
      (await evaluate({ address: { country: 'FR', postalcode, city }, history, type }, load)).region;
    expect(await region('67000', 'Strasbourg')).to.equal('centre');
    expect(await region('57000', 'Metz')).to.equal('centre');
    expect(await region('67300', 'Schiltigheim')).to.equal('suburb');
    expect(await region('67000', 'Strasbourg', 'house')).to.equal('province');
    expect(await region('78000', 'Versailles', 'house')).to.equal('dep78');
    expect(await region('69001', 'Lyon')).to.equal('lyon');
    const data = await load();
    delete data.find(item => item.type === '010567010').values['2015-T2'];
    expect((await evaluate({ address: { country: 'FR', postalcode: '69001', city: 'Lyon' }, history, type: 'flat' }, async () => data)).region).to.equal('rhone');
  });

  it('uses the correct geographic area and housing series and excludes commercial property', async () => {
    const { evaluate } = await import('../../modules/notairesinsee/index.js');
    const history = [{ date: '2015-04-15', price: 250000 }];
    const load = async () => [{ type: '010567090', values: { '2015-T2': 100, '2025-T1': 125 } }];
    const property = { address: { country: 'FR', postalcode: '78000' }, history, type: 'house' };
    expect(await evaluate(property, load)).to.include({ region: 'idf', estimate: 312500 });
    expect((await evaluate({ ...property, type: 'commercial' }, load)).reason).to.equal('housingOnly');
    expect((await evaluate({ ...property, history: [] }, load)).reason).to.equal('noPurchase');
  });

  it('only uses the last comparable sale per unit, with at least three other units', async () => {
    const { compare } = await import('../../modules/buildingprices/index.js');
    const unit = (id, price, date = '2025-03-01', area = 50, type = 'flat') => ({ id, price, area, type, date: new Date(date) });
    const sales = [
      unit(1, 150000), unit(2, 200000), unit(2, 300000, '2024-01-01'), unit(3, 500000, '2017-01-01'),
      unit(4, 400000, undefined, 120), unit(5, 600000, undefined, 50, 'house')
    ];
    const today = new Date('2026-01-01');
    expect(compare(sales, 50, 'flat', today)).to.eql({ reason: 'fewPeers' });
    expect(compare([...sales, unit(6, 250000)], 50, 'flat', today)).to.eql({ count: 3, median: 4000, estimate: 200000, from: '2025-03', to: '2025-03' });
  });

  it('combines prices from other lots and linked purchases without counting a lot twice', async () => {
    const c = await createCondominium();
    const token = c.admin.token;
    const sci = await createSCI({ admin: c.admin, hoa: c.hoa });
    const date = (new Date().getUTCFullYear() - 1) + '-05-01';
    const market = c.base + '/market/';
    const get = async () => (await api('GET', market + c.estates[0]._id, { token })).data.results.building;
    for (const num of [3, 4]) {
      const body = { type: 'appartment', num, area: 50, fraction: 100, resident: 1, owners: [], estateset: c.estateset._id };
      c.estates.push((await api('POST', c.base + '/estate', { token, body })).data);
    }
    for (const [i, price] of [900000, 150000, 200000].entries()) {
      expect((await api('POST', market + c.estates[i]._id + '/prices', { token, body: { date, price } })).status).to.equal(200);
    }
    const add = (i, purchaseprice) => sci.f('POST', '/property', {
      type: 'dwelling', label: 'Lot ' + i, purchasedate: date, purchaseprice,
      link: { condo: c.condo._id, estate: c.estates[i]._id }
    });
    expect((await add(2, 200000)).status).to.equal(200);
    expect(await get()).to.eql({ reason: 'fewPeers' });
    expect((await add(3, 250000)).status).to.equal(200);
    expect(await get()).to.eql({ estimate: 200000, count: 3, median: 4000, from: date.slice(0, 7), to: date.slice(0, 7) });
  });

  it('combines a matching OLL median with at least three other active local rents', async () => {
    const sci = await createSCI();
    const modules = (await import('../../container.js')).default.get('module');
    const add = async (label, rent, city = 'Strasbourg') => {
      const property = await sci.f('POST', '/property', {
        label, type: 'dwelling', dwellingtype: 'flat', area: 50,
        address: { country: 'FR', street: '1 rue du Test', city, postalcode: '67000' }
      });
      const lease = await sci.f('POST', '/lease', {
        property: property.data._id, tenants: [{ firstname: 'Jean', lastname: 'Test' }],
        startdate: new Date().getUTCFullYear() + '-01-01', rent, charges: 80, deposit: 0
      });
      expect(lease.status).to.equal(200);
      return lease.data._id;
    };
    const target = await add('Target', 999);
    const page = (await sci.f('GET', '/lease/' + target)).data;
    expect(page.canEstimateRent).to.equal(true);
    expect(page).not.to.have.property('marketRent');
    const get = async (id = target) => (await sci.f('GET', '/lease/' + id + '/market-rent')).data.marketRent;
    await add('A', 500);
    await add('B', 600);
    const elsewhere = await add('Outside', 2000, 'Unknown');
    expect(await get()).to.equal(undefined);
    await add('C', 700);
    expect(await get()).to.include({ rate: 12, monthly: 600 });
    try {
      await modules.setActive('loyers', true);
      expect(await get(elsewhere)).to.equal(undefined);
      const result = await get();
      expect(result.rate).to.be.closeTo(11.85, 0.001);
      expect(result.sources[0]).to.eql({ id: 'rentpeers', count: 3, rate: 12 });
      await modules.setActive('rentpeers', false);
      expect(await get()).to.include({ rate: 11.7, monthly: 585 });
    } finally {
      await modules.setActive('loyers', false);
      await modules.setActive('rentpeers', true);
    }
  });

  it('reads annual rent from the active lease, excluding charges, even without DVF', async () => {
    const sci = await createSCI();
    const startdate = new Date().getUTCFullYear() + '-01-01';
    const lease = await sci.f('POST', '/lease', {
      property: sci.property._id, tenants: [{ firstname: 'Jean', lastname: 'Test' }],
      startdate, callsfrom: startdate, paymentday: 1, rent: 850, charges: 80, deposit: 0
    });
    expect(lease.status).to.equal(200);
    const get = () => api('GET', sci.base + '/market/' + sci.property._id, { token: sci.admin.token });
    const { data } = await get();
    expect(data.results.yield.annual).to.equal(10200);
    expect(data.results.building.reason).to.equal('noArea');
    const modules = (await import('../../container.js')).default.get('module');
    try {
      await modules.setActive('rentalyield', false);
      expect((await get()).data.results).not.to.have.property('yield');
    } finally {
      await modules.setActive('rentalyield', true);
    }
  });

  it('weights monthly means and accepts sparse periods with enough sales', async () => {
    const { trend } = await import('../../services/market.js');
    const rows = Array.from({ length: 24 }, (_, i) => ({
      annee_mois: new Date(Date.UTC(2022, i, 1)).toISOString().slice(0, 7),
      nb_ventes_appartement: i === 23 ? 11 : 1, moy_prix_m2_appartement: i === 23 ? 3000 : 2000
    }));
    const purchase = { date: '2022-12-10', price: 200000 };
    const result = trend(rows, 'flat', purchase);
    expect(result.recent).to.include({ mean: 2500, count: 22 });
    expect(result).to.include({ estimate: 250000, percent: 25 });
    expect(trend(rows.slice(1), 'flat', purchase)).to.include({ estimate: 250000 });
    expect(trend(rows, 'flat', { date: '2010-01-01', price: 200000 }, 80)).to.include({ reason: 'tooOld', benchmark: 200000 });
    expect(trend(rows, 'flat', undefined, 60)).to.include({ reason: 'noPurchase', benchmark: 150000 });
    expect(trend([], 'house', undefined, 70, '67482')).to.eql({ reason: 'excluded' });
    expect(trend(rows, 'flat', { date: '2024-01-01', price: 190000 })).to.include({ reason: 'tooRecent' });
    expect(trend(rows.slice(0, 15), 'flat').recent.count).to.equal(12);
    expect(trend(rows.filter((_, i) => i % 2 === 0), 'flat').recent.count).to.equal(12);
    expect(trend(rows, 'house', purchase)).not.to.have.property('estimate');
  });
});
