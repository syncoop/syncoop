import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser, localDay } from '../helpers.js';
import { context } from '../setup.js';

const PCE = '09999999900617';
const day = (count = 0) => new Date(Date.now() + count * 86400000).toISOString().slice(0, 10);
const period = (from, to, first, last, values = {}) => ({
  pce: { id_pce: PCE }, releve_debut: { statut_releve: 'Normal', index_brut_debut: { valeur_index: first, horodate_Index: from + 'T06:00:00+02:00' } },
  releve_fin: { statut_releve: 'Normal', qualite_releve: 'Mesure', index_brut_fin: { valeur_index: last, horodate_Index: to + 'T06:00:00+02:00' }, ...values }, consommation: { energie: 11 }, statut_restitution: null
});

describe('Meters read by their network', () => {
  let c, token, service, providers, meter, answer;
  const accesses = new Map();
  let data = [];
  const settings = { company: 'Operator', client: 'id', secret: 'secret-value', token: 'https://adict-connexion.grdf.fr/token', url: 'https://api.grdf.fr/adict/v2' };
  const lines = (list) => ({ body: Buffer.from(list.map((item) => JSON.stringify(item)).join('\n')) });
  const getCalls = (method, part) => providers.calls.filter((call) => call.method === method && call.url.includes(part));

  before(async () => {
    const { default: container } = await import('../../container.js');
    service = container.get('meterlink');
    c = await createCondominium();
    token = c.admin.token;
    let count = 0;
    providers = useProviders((url, { method = 'GET', body }) => {
      const special = answer?.(url, method);
      if (special) {
        return special;
      }
      if (url.endsWith('/token')) {
        return { body: { access_token: 'T', expires_in: 14399 } };
      }
      if (method === 'PUT' && url.endsWith('/droit_acces')) {
        const { date_fin_droit_acces: until } = JSON.parse(body);
        const access = { id_droit_acces: 'A' + ++count, id_pce: url.split('/').at(-2), etat_droit_acces: 'A valider', date_fin_droit_acces: until };
        accesses.set(access.id_droit_acces, access);
        return { status: 201, body: { code_statut_traitement: '0000000002', ...access } };
      }
      if (url.endsWith('/droits_acces')) {
        return lines([...accesses.values(), { code_statut_traitement: '0000000000', message_retour_traitement: 'OK' }]);
      }
      return url.includes('/donnees_consos_publiees') ? lines(data) : { body: { code_statut_traitement: '0000000000' } };
    });
    meter = (await api('POST', c.base + '/meters', { token, body: { type: 'gas', number: 'GAS-1' } })).data._id;
  });
  after(async () => {
    providers.stop();
    await context.db.collection('modules').deleteOne({ _id: 'grdf' });
    await context.db.collection('meterlinks').deleteMany({});
  });
  afterEach(() => {
    answer = undefined;
  });
  const values = { provider: 'grdf', number: PCE, company: true, name: 'SDC du Test', email: 'Syndic@test.com', postalcode: '67000', from: day(-300), until: day(700), agreed: true, language: 'fr' };
  const connect = (changes = {}, id = meter) => api('POST', c.base + '/meters/' + id + '/link', { token, body: { ...values, ...changes } });
  const links = async () => (await api('GET', c.base + '/meters/links?language=fr', { token })).data;
  const readings = async () => (await api('GET', c.base + '/meters', { token })).data.find(({ _id }) => _id === meter).readings.map(({ date, value, reset, automatic }) => [date.slice(0, 10), value, ...(reset === undefined ? [] : [reset]), automatic]);
  const change = (values) => context.db.collection('meterlinks').updateMany({ current: true }, { $set: values });

  it('Should be off until the operator enters its contract', async () => {
    expect(await links()).to.eql({ providers: [], links: [] });
    expectCode(await connect(), 'module_off');
    const proof = { password: 'long-secret-1' };
    const save = (changes) => api('PUT', '/modules/grdf/settings', { token, body: { proof, values: { ...settings, ...changes } } });
    // The secret never goes to another address
    expectCode(await save({ token: 'https://example.com/token' }), 'module_refused');
    expect((await save()).status).to.equal(200);
    expect((await api('PUT', '/modules/grdf', { token, body: { active: true } })).status).to.equal(200);
    const { providers: [provider] } = await links();
    expect(provider).to.deep.include({ id: 'grdf', types: ['gas'] });
    expect(provider.text).to.include('Operator').and.include('{holder}');
  });

  it('Should keep the consent before it asks for the access', async () => {
    const water = (await api('POST', c.base + '/meters', { token, body: { type: 'water_cold', number: 'W' } })).data._id;
    expectCode(await connect({}, water), 'metering_type');
    expectCode(await connect({ agreed: false }), 'metering_agreed');
    expectCode(await connect({ number: '123' }), 'metering_number');
    for (const dates of [{ from: day(2) }, { from: day(-3000) }, { until: day(-1) }, { until: day(2000) }, { from: 'x' }]) {
      expectCode(await connect(dates), 'metering_dates');
    }
    expect((await connect({ postalcode: 'abc' })).status).to.equal(400);
    expect(getCalls('PUT', 'droit_acces')).to.have.length(0);
    expect((await connect()).status).to.equal(200);
    const [{ body }] = getCalls('PUT', 'droit_acces');
    expect(JSON.parse(body)).to.include({ raison_sociale: 'SDC du Test', nom_titulaire: '', code_postal: '67000', perim_donnees_publiees: 'Vrai', perim_donnees_informatives: 'Faux', date_debut_droit_acces: localDay() });
    const [link] = await context.db.collection('meterlinks').find({}).toArray();
    expect(link.consent.text).to.include('SDC du Test').and.include(PCE).and.include('Operator').and.not.include('{');
    const { links: [shown] } = await links();
    expect(shown).to.include({ state: 'waiting', number: PCE });
    expect(JSON.stringify(shown)).not.to.include('A1');
    expectCode(await connect(), 'metering_linked');
    // Neither can somebody else get the same meter
    const other = await createCondominium();
    const { data: { _id } } = await api('POST', other.base + '/meters', { token: other.admin.token, body: { type: 'gas', number: 'X' } });
    expectCode(await api('POST', other.base + '/meters/' + _id + '/link', { token: other.admin.token, body: values }), 'metering_linked');
    expect((await api('GET', c.base + '/meters/links', { token: other.admin.token })).status).to.equal(401);
  }).timeout(20000);

  it('Should read it once it is accepted, about once a month', async () => {
    await service.runAll();
    expect(getCalls('GET', 'donnees_consos')).to.have.length(0);
    accesses.get('A1').etat_droit_acces = 'Active';
    await api('POST', c.base + '/meters/readings', { token, body: { date: '2026-08-01', values: [{ meter, value: 121 }] } });
    data = [period('2026-06-01', '2026-07-01', 100, 110), period('2026-07-01', '2026-08-01', 110, 120), period('2026-08-01', '2026-09-01', 120, 130)];
    await service.runAll();
    // What somebody wrote stays
    expect(await readings()).to.eql([['2026-06-01', 100, true], ['2026-07-01', 110, true], ['2026-08-01', 121, undefined], ['2026-09-01', 130, true]]);
    const count = getCalls('GET', 'donnees_consos').length;
    await service.runAll();
    expect(getCalls('GET', 'donnees_consos')).to.have.length(count);
    const { links: [link] } = await links();
    expect(link).to.include({ state: 'active', last: '2026-09-01' });
    expect(new Date(link.next) > new Date()).to.equal(true);
  }).timeout(20000);

  it('Should follow a replaced meter, and say when an index goes back', async () => {
    const { toReadings } = await import('../../modules/grdf/index.js');
    expect(toReadings([period('2026-01-01', '2026-02-01', 100, 110, { libelle_raison_releve: 'Changement de compteur' }), period('2026-02-01', '2026-03-01', 0, 8), period('2026-03-01', '2026-04-01', 9, 12, { statut_releve: 'Annulé' })]))
      .to.eql([{ date: '2026-01-01', value: 100 }, { date: '2026-02-01', value: 110, reset: 0 }, { date: '2026-03-01', value: 8 }]);
    // A corrected index is not another meter
    expect(toReadings([period('2026-01-01', '2026-02-01', 100, 110), period('2026-02-01', '2026-03-01', 112, 120)])[1]).to.eql({ date: '2026-02-01', value: 112 });
    data = [period('2026-09-01', '2026-10-01', 130, 5)];
    await change({ next: new Date(0) });
    await service.runAll();
    expect((await links()).links[0].error).to.equal('reading_lower_automatic');
    expect((await readings()).at(-1)[1]).to.equal(130);
  }).timeout(20000);

  it('Should give the proof when it is asked, once', async () => {
    accesses.get('A1').statut_controle_preuve = 'Preuve en attente';
    await service.runAll();
    const [call] = getCalls('PUT', '/A1/preuves');
    expect(Buffer.from(await call.body.get('preuves').arrayBuffer()).subarray(0, 5).toString()).to.equal('%PDF-');
    expect((await links()).links[0].proof).to.equal('sent');
    accesses.get('A1').statut_controle_preuve = 'Preuve Vérifiée OK';
    await service.runAll();
    expect((await links()).links[0].proof).to.equal('accepted');
  }).timeout(30000);

  it('Should ask again for an access which lasted a year, not for one which was refused', async () => {
    Object.assign(accesses.get('A1'), { etat_droit_acces: 'Obsolète', date_fin_autorisation: day(-1) + ' 00:00:00' });
    await service.runAll();
    const [link] = await context.db.collection('meterlinks').find({ current: true }).toArray();
    expect(link).to.include({ reference: 'A2', state: 'waiting' });
    Object.assign(accesses.get('A2'), { etat_droit_acces: 'Refusée', source_passage_a_refuse: 'Le titulaire' });
    await service.runAll();
    expect((await links()).links[0]).to.include({ state: 'refused', reason: 'Le titulaire' });
    expect(await context.db.collection('notifications').countDocuments({ title: 'notif.meterlink_ended' })).to.be.above(0);
  }).timeout(20000);

  it('Should find its access after a lost answer, and never take the one of somebody else', async () => {
    accesses.clear();
    accesses.set('OTHER', { id_droit_acces: 'OTHER', id_pce: PCE, etat_droit_acces: 'Active', date_fin_droit_acces: day(300) });
    const exists = { status: 409, body: { code_statut_traitement: '1000000003', message_retour_traitement: "Un droit d'accès existe déjà." } };
    answer = (url, method) => (method === 'PUT' ? exists : undefined);
    expectCode(await connect(), 'metering_exists');
    answer = (url, method) => (method === 'PUT' ? { status: 500 } : undefined);
    expect((await connect()).status).to.equal(200);
    answer = (url, method) => (method === 'PUT' ? exists : undefined);
    await service.runAll();
    expect((await links()).links[0]).to.include({ state: 'active' });
  }).timeout(20000);

  it('Should stop, even when the service does not answer', async () => {
    answer = (url, method) => (method === 'PATCH' ? { status: 503 } : undefined);
    expect((await api('DELETE', c.base + '/meters/' + meter + '/link', { token })).status).to.equal(200);
    expect((await links()).links[0].state).to.equal('revoking');
    answer = undefined;
    const count = getCalls('GET', 'donnees_consos').length;
    await service.runAll();
    expect(await context.db.collection('meterlinks').countDocuments({ current: true })).to.equal(0);
    expect(getCalls('GET', 'donnees_consos')).to.have.length(count);
    // The proof stays for five years, also without the condominium
    expect((await connect()).status).to.equal(200);
    expect((await api('DELETE', c.base, { token })).status).to.equal(200);
    const kept = await context.db.collection('meterlinks').find({ condo: new ObjectId(c.condo._id) }).toArray();
    expect(kept.length).to.be.above(2);
    expect(kept.some(({ current }) => current)).to.equal(false);
    await service.applyRetention(new Date(Date.now() + 4 * 366 * 86400000));
    expect(await context.db.collection('meterlinks').countDocuments({})).to.equal(kept.length);
    await service.applyRetention(new Date(Date.now() + 5.1 * 366 * 86400000));
    expect(await context.db.collection('meterlinks').countDocuments({})).to.equal(0);
  }).timeout(20000);
});

describe('Meters whose holder agrees at Enedis', () => {
  const PRM = '98765432109876';
  let c, service, providers, meter, answer, services;
  const body = { provider: 'enedis', number: PRM, from: day(-100) };
  const uses = (url) => {
    const { searchParams } = new URL(url);
    const points = [];
    for (let date = searchParams.get('dateDebut'); date < searchParams.get('dateFin') && date <= day(-2); date = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10)) {
      points.push({ v: '3000', d: date + ' 00:00:00' });
    }
    return { body: { grandeur: [{ grandeurMetier: 'CONS', grandeurPhysique: 'EA', unite: 'Wh', points }] } };
  };
  const call = (method, path, body = undefined, token = c.admin.token) => api(method, c.base + '/meters' + path, { token, body });
  const ask = async (changes = {}) => call('POST', '/' + meter + '/link', { ...body, ...changes });
  const agree = (state, id = '1234567') => call('POST', '/links/agreement', { state, autorisation_id: id });
  const getState = async () => new URL((await ask()).data.url).searchParams.get('state');
  const links = async () => (await call('GET', '/links')).data;
  const count = (part) => providers.calls.filter(({ url }) => url.includes(part)).length;

  before(async () => {
    const { default: container } = await import('../../container.js');
    service = container.get('meterlink');
    c = await createCondominium();
    services = [{ pointId: PRM, etatCode: 'ACTIF', dateDebut: day(), dateFin: day(1000) }, { pointId: '11111111111111', etatCode: 'TERMINE' }];
    providers = useProviders((url, options) => {
      const special = answer?.(url, options);
      if (special) {
        return special;
      }
      if (url.endsWith('/oauth2/v3/token')) {
        return options.headers.Authorization === 'Basic ' + Buffer.from('app:app-secret').toString('base64') ? { body: { access_token: 'T', expires_in: 12600 } } : { status: 401, body: { error: 'invalid_client' } };
      }
      return url.endsWith('/subscribed_services/v1') ? { body: { nbTotalServices: services.length, serviceSouscrit: services } } : uses(url);
    });
    meter = (await call('POST', '', { type: 'electricity', number: 'LINKY' })).data._id;
  });
  after(async () => {
    providers.stop();
    await context.db.collection('modules').deleteOne({ _id: 'enedis' });
    await context.db.collection('meterlinks').deleteMany({});
  });
  afterEach(() => {
    answer = undefined;
  });

  it('Should send the holder to Enedis, with the application of the operator', async () => {
    expectCode(await ask(), 'module_off');
    const save = (client) => api('PUT', '/modules/enedis/settings', { token: c.admin.token, body: { proof: { password: 'long-secret-1' }, values: { client, secret: 'app-secret' } } });
    expectCode(await save('wrong'), 'module_refused');
    expect((await save('app')).status).to.equal(200);
    const { data } = await api('PUT', '/modules/enedis', { token: c.admin.token, body: { active: true } });
    expect(data.find(({ id }) => id === 'enedis').redirect).to.match(/\/meters\/callback$/);
    expect((await links()).providers).to.deep.include({ id: 'enedis', name: 'Enedis Data Connect (Linky)', types: ['electricity'], personal: false, website: 'https://mon-compte-particulier.enedis.fr' });
    expectCode(await ask({ number: '12' }), 'metering_number');
    expectCode(await ask({ from: day(-500) }), 'metering_dates');
    const url = new URL((await ask()).data.url);
    expect(url.origin + url.pathname).to.equal('https://mon-compte-particulier.enedis.fr/dataconnect/v2/oauth2/authorize');
    expect(url.searchParams.get('client_id')).to.equal('app');
    expect(url.searchParams.get('state')).to.match(/^[0-9a-f]{96}$/);
    expect(url.searchParams.get('state').slice(0, 24)).to.equal(c.condo._id);
  }).timeout(20000);

  it('Should only accept the agreement of the same user, for the meter they gave, once', async () => {
    expectCode(await agree('x'), 'metering_state');
    const state = await getState();
    const manager = await createUser();
    await context.db.collection('meterrequests').updateOne({ state }, { $set: { user: new ObjectId(manager._id) } });
    expectCode(await agree(state), 'metering_state');
    expectCode(await agree(await getState(), 'abc'), 'metering_state');
    // Somebody tries the identifier of another person
    services[0].pointId = '22222222222222';
    const other = await getState();
    const refused = await agree(other);
    expectCode(refused, 'metering_other');
    expect(JSON.stringify(refused.data)).not.to.include('2222');
    services[0].pointId = PRM;
    expectCode(await agree(other), 'metering_state');
    expect((await links()).links).to.eql([]);
    expect(count('consommation_quotidienne')).to.equal(0);
  }).timeout(20000);

  it('Should wait for the meter, then read it from the last reading', async () => {
    await call('POST', '/readings', { date: day(-50), values: [{ meter, value: 1000 }] });
    const state = await getState();
    const known = services;
    services = [];
    expectCode(await agree(state), 'metering_waiting');
    services = known;
    expect((await agree(state)).status).to.equal(200);
    const request = JSON.parse(providers.calls.findLast(({ url }) => url.endsWith('/subscribed_services/v1')).body);
    expect(request).to.eql({ autorisationId: 1234567, etatCode: ['ACTIF', 'DEMANDE'], serviceType: 'ACCES', comptage: false });
    const { links: [link] } = await links();
    expect(link).to.include({ state: 'active', number: PRM, until: day(1000), outside: true });
    expect(JSON.stringify(link)).not.to.include('1234567');
    const { readings } = (await call('GET', '')).data.find(({ _id }) => _id === meter);
    expect(readings.at(-1)).to.deep.include({ value: 1000 + 48 * 3, automatic: true });
    expectCode(await ask(), 'metering_linked');
    const before = providers.calls.length;
    await service.runAll();
    expect(providers.calls).to.have.length(before);
  }).timeout(30000);

  it('Should tell a passing problem from the end of the agreement', async () => {
    const again = async () => {
      await context.db.collection('meterlinks').updateMany({ current: true }, { $set: { next: new Date(0) } });
      await context.db.collection('meterreadings').deleteMany({ meter: new ObjectId(meter), automatic: true });
      await service.runAll().catch(() => {});
      return (await links()).links[0];
    };
    const refuse = (status, body) => (url) => (url.includes('consommation_quotidienne') ? { status, body } : undefined);
    answer = refuse(503, {});
    expect((await again()).state).to.equal('active');
    // The application of the operator has no contract for these data
    answer = refuse(403, { code: '900908', message: 'Resource forbidden' });
    expect((await again()).state).to.equal('active');
    expect((await context.db.collection('modules').findOne({ _id: 'enedis' })).problem.code).to.equal('http_403');
    // A token which ended too early is replaced
    let refusals = 0;
    answer = (url) => (url.includes('consommation_quotidienne') && refusals++ === 0 ? { status: 401, body: {} } : undefined);
    expect((await again()).error).to.equal(undefined);
    answer = refuse(404, { code: 'SGT404', message: 'Aucune mesure' });
    expect(await again()).to.include({ state: 'active', error: 'metering_refused', reason: 'SGT404 Aucune mesure' });
    services[0].etatCode = 'TERMINE';
    expect(await again()).to.include({ state: 'ended', error: 'metering_ended' });
    services[0].etatCode = 'ACTIF';
  }).timeout(30000);

  it('Should stop at the end of the agreement, or when the user asks', async () => {
    answer = undefined;
    expect((await agree(await getState(), '1234568')).status).to.equal(200);
    await context.db.collection('meterlinks').updateMany({ current: true }, { $set: { next: new Date(0), until: day(-1) } });
    const before = count('consommation_quotidienne');
    await service.runAll();
    expect(await context.db.collection('meterlinks').countDocuments({ current: true })).to.equal(0);
    expect(count('consommation_quotidienne')).to.equal(before);
    expect((await agree(await getState(), '1234569')).status).to.equal(200);
    expect((await call('DELETE', '/' + meter + '/link')).status).to.equal(200);
    expect(await context.db.collection('meterlinks').countDocuments({ current: true })).to.equal(0);
  }).timeout(30000);

  it('Should respect the largest number of calls of an hour', async () => {
    const { takeTurn } = await import('../../modules/turns.js');
    const limits = { gap: 0, day: 10, hour: 2 };
    await takeTurn('test', limits);
    await takeTurn('test', limits);
    expect(await takeTurn('test', limits).then(() => 'accepted', ({ code }) => code)).to.equal('metering_quota');
    await context.db.collection('moduleturns').updateOne({ _id: 'test' }, { $set: { time: 'before' } });
    await takeTurn('test', limits);
  });
});

describe('Meters read with the token of an individual', () => {
  const PRM = '12345678901234';
  const token = ['x', Buffer.from(JSON.stringify({ sub: [PRM] })).toString('base64url'), 'z'].join('.');
  let c, service, providers, meter, answer;
  // 2 kWh a day, until two days ago
  const uses = (url) => {
    const { searchParams } = new URL(url);
    const points = [];
    for (let date = searchParams.get('dateDebut'); date < searchParams.get('dateFin') && date <= day(-2); date = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10)) {
      points.push({ v: '2000', d: date });
    }
    return { body: { grandeur: [{ grandeurMetier: 'CONS', grandeurPhysique: 'EA', unite: 'Wh', points }] } };
  };
  before(async () => {
    const { default: container } = await import('../../container.js');
    service = container.get('meterlink');
    c = await createCondominium();
    providers = useProviders((url) => answer?.(url) || uses(url));
    meter = (await api('POST', c.base + '/meters', { token: c.admin.token, body: { type: 'electricity', number: 'LINKY' } })).data._id;
  });
  after(async () => {
    providers.stop();
    await context.db.collection('modules').deleteOne({ _id: 'consoapi' });
    await context.db.collection('meterlinks').deleteMany({});
  });
  afterEach(() => {
    answer = undefined;
  });
  const connect = (changes = {}) => api('POST', c.base + '/meters/' + meter + '/link', { token: c.admin.token, body: { provider: 'consoapi', token, from: day(-100), ...changes } });
  const get = async () => (await api('GET', c.base + '/meters', { token: c.admin.token })).data.find(({ _id }) => _id === meter).readings;
  const links = async () => (await api('GET', c.base + '/meters/links', { token: c.admin.token })).data;

  it('Should continue from the last reading, without any contract', async () => {
    expectCode(await connect(), 'module_off');
    expect((await api('PUT', '/modules/consoapi', { token: c.admin.token, body: { active: true } })).status).to.equal(200);
    expect((await links()).providers[0]).to.deep.include({ id: 'consoapi', personal: true, types: ['electricity'] });
    await api('POST', c.base + '/meters/readings', { token: c.admin.token, body: { date: day(-50), values: [{ meter, value: 5000 }] } });
    expectCode(await connect({ token: '' }), 'metering_token');
    expectCode(await connect({ token: 'x', number: '12' }), 'metering_number');
    expectCode(await connect({ from: day(-500) }), 'metering_dates');
    for (const [status, code] of [[401, 'metering_token'], [404, 'metering_nodata'], [403, 'metering_blocked']]) {
      answer = () => ({ status, body: { message: 'No' } });
      expectCode(await connect(), code);
    }
    answer = undefined;
    const before = providers.calls.length;
    expect((await connect()).status).to.equal(200);
    // One call to check, one to read
    expect(providers.calls.length - before).to.equal(2);
    const list = await get();
    expect(list[0].value).to.equal(5000);
    expect(list.at(-1)).to.deep.include({ date: day(-2) + 'T00:00:00.000Z', value: 5000 + 48 * 2, automatic: true });
    expect(list.length).to.be.below(6);
    const { links: [link] } = await links();
    expect(link).to.include({ number: PRM, state: 'active' });
    expect(JSON.stringify(await context.db.collection('meterlinks').find({}).toArray()) + JSON.stringify(link)).not.to.include(token);
    await service.runAll();
    expect(providers.calls.length - before).to.equal(2);
  }).timeout(30000);

  it('Should wait for a late day, then count without it', async () => {
    const { addUses } = await import('../../services/MeterLinkService.js');
    const base = { date: new Date('2026-01-01T00:00:00Z'), value: 10 };
    const end = new Date('2026-01-20T00:00:00Z');
    expect(addUses(base, [{ date: '2026-01-02', value: 1 }, { date: '2026-01-04', value: 1 }], end).at(-1)).to.eql({ date: '2026-01-10', value: 12, estimated: true });
    expect(addUses(base, [{ date: '2026-01-02', value: 1 }], new Date('2026-01-05T00:00:00Z'))).to.eql([{ date: '2026-01-02', value: 11 }]);
    expect(addUses(base, [], end)).to.eql([]);
  });

  it('Should stop with a token which is refused, and forget it', async () => {
    await context.db.collection('meterlinks').updateMany({}, { $set: { next: new Date(0) } });
    await context.db.collection('meterreadings').deleteMany({ meter: new ObjectId(meter), automatic: true });
    answer = () => ({ status: 401, body: {} });
    await service.runAll();
    expect((await links()).links[0]).to.include({ state: 'ended', error: 'metering_token' });
    expect(await context.db.collection('meterlinks').countDocuments({ credentials: { $exists: true } })).to.equal(0);
    answer = undefined;
    expect((await connect()).status).to.equal(200);
    expect((await api('DELETE', c.base + '/meters/' + meter + '/link', { token: c.admin.token })).status).to.equal(200);
    expect(await context.db.collection('meterlinks').countDocuments({ current: true })).to.equal(0);
  }).timeout(30000);
});
