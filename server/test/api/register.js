import http from 'node:http';
import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium } from '../helpers.js';
import { createPDF } from '../pdf.js';
import { createSCI } from '../sci.js';
import { context } from '../setup.js';

const SIREN = '552100554';

describe('Register of the condominiums', () => {
  let c;
  let providers;
  before(async () => {
    c = await createCondominium(new Date(Date.now() - 30 * 86400000));
    providers = useProviders(() => ({ body: { data: [{ numero_immatriculation: 'AA6935316', adresse_reference: '11 r d\'austerlitz 67000 Strasbourg', nombre_total_lots: 12, mandat_en_cours: 'Mandat en cours' }], meta: { total: 1 } } }));
  });
  after(() => providers.stop());
  const f = (method, path = '', body = undefined) => api(method, c.base + '/register' + path, { token: c.admin.token, body });

  it('Should keep the numbers, only when they are valid', async () => {
    expectCode(await f('PUT', '', { number: 'A1' }), 'register_number');
    expectCode(await f('PUT', '', { siren: '12' }), 'siren');
    expect((await f('PUT', '', { number: 'aa 693-5316', siren: '552 100 554' })).status).to.equal(200);
    expect((await f('GET')).data).to.eql({ number: 'AA6935316', siren: SIREN, search: true });
    // The other settings do not change them
    await api('POST', c.base + '/properties', { token: c.admin.token, body: { name: 'Renamed', region: 'fr', registration: 'x' } });
    expect((await f('GET')).data.number).to.equal('AA6935316');
    expect((await f('PUT', '', {})).status).to.equal(200);
    expect((await f('GET')).data).to.eql({ search: true });
    expect(providers.calls).to.have.length(0);
  });

  it('Should search with the postal code and the longest word of the street', async () => {
    expect((await f('GET', '/search?postalcode=67000')).status).to.equal(400);
    const { data } = await f('GET', '/search?postalcode=67000&street=' + encodeURIComponent('11 rue d\'Austerlitz'));
    expect(data).to.deep.include({ total: 1 }).and.nested.include({ 'list[0].number': 'AA6935316', 'list[0].lots': 12 });
    const { searchParams } = new URL(providers.calls[0].url);
    expect(searchParams.get('adresse_reference__contains')).to.equal('austerlitz');
    await f('GET', '/search?number=aa6935316');
    expect(new URL(providers.calls[1].url).searchParams.get('numero_immatriculation__exact')).to.equal('AA6935316');
    expectCode(await api('GET', (await createSCI()).base + '/register', { token: c.admin.token }), undefined);
  });

  it('Should prepare the figures of a year', async () => {
    const books = getBooks(c);
    await books.write('450-1', '701', 500);
    await books.write('450-2', '701', 100);
    await books.write('601', '401', 80);
    await books.write('512-01', '105', 50);
    const { data } = await f('GET', '/sheet/' + (await books.getExercise())._id);
    // Without any closing, what it would give: the result is given back to the owners
    expect(data).to.include({ worksfund: 50, debts: 80, current: 80, exceptional: 0 });
    expect(data.unpaid).to.be.greaterThan(0);
    expect(data.debtors).to.be.within(1, 2);
    // Each one owes less than half of what was called: 500 and 100, minus their part of the expenses
    expect(data.late).to.be.within(0, data.debtors);
  });

  describe('with an account', () => {
    let server, config, pem, exercise, received, answer;
    before(async () => {
      ({ default: config } = await import('../../config.js'));
      const { getSeal } = await import('../../services/mail/seal.js');
      const seal = await getSeal();
      pem = seal.pem + '\n' + seal.key.export({ type: 'pkcs8', format: 'pem' });
      received = [];
      server = http.createServer(async (req, res) => {
        const parts = [];
        for await (const part of req) {
          parts.push(part);
        }
        received.push({ url: req.url, method: req.method, headers: req.headers, body: JSON.parse(Buffer.concat(parts)) });
        const { status = 200, body } = answer(req.url);
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(typeof body === 'string' ? body : '\uFEFF' + JSON.stringify(body));
      });
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = 'http://127.0.0.1:' + server.address().port;
      config.registerServices = { production: address + '/real', test: address + '/test' };
      answer = () => ({ body: known });
      const year = await getBooks(c).getExercise();
      exercise = '/declaration/' + year._id;
    });
    after(() => server.close());
    const known = {
      codeErreur: null, messageErreur: null, infoRattachement: { dateFinMandat: '01/01/2030' },
      identification: { numImmatriculationCopropriete: 'AA6935316', nomCopropriete: 'Test', adressePrincipale: { voie: '11 rue', lieuDit: null, codePostal: '67000', adresseNonStructuree: 'x' }, parcelle: [{ section: 'CR', latitude: '1' }], residenceService: 'false', syndicatPrincipal: 'true', nbLots: '12', idCopropriete: null },
      procedures: { arrete: [{ id: null, dateArrete: '02/06/2013', dateMainLevee: null }], mandatAdHoc: null },
      donneesTechniques: { typeChauffage: 'MIXTE', chauffageCollectifUrbain: 'false', energieUtilisee: ['ELECTRICITE'], ppt: 'non', pptInscritAG: 'oui', pptDate: '12/11/2025', ventilation: 'COLLECTIF', typeVentilation: 'NATUREL', dpeCollectif: 'oui', locauxVelo: 'NON_CONNUE', batiments: [{ nomBatiment: 'A', nbEtages: '0' }] },
      donneesFinancieres: { dateClotureComptes: '31/12/2020', presenceEmployes: 'true', montantDettes: '5' }
    };
    const PDF = createPDF('Attestation').toString('base64');
    const connect = (body) => f('PUT', '/accounts/anah', { declarant: '2045', email: 'syndic@test.com', ...body });

    it('Should keep the certificate secret, for the whole organisation', async () => {
      expectCode(await connect({ test: true }), 'register_code');
      expectCode(await connect({ pem: pem.split('-----BEGIN PRIVATE')[0] }), 'register_certificate');
      expect((await f('PUT', '', { number: 'AA6935316' })).status).to.equal(200);
      answer = () => ({ status: 400, body: { codeErreur: '2', messageErreur: 'l\'identifiant ne correspond pas' } });
      const refused = await connect({ pem });
      expectCode(refused, 'register_refused');
      expect(refused.data.details.reason).to.equal('l\'identifiant ne correspond pas (2)');
      answer = () => ({ status: 500, body: 'Oops' });
      expectCode(await connect({ pem }), 'register_refused');
      answer = () => ({ body: known });
      expect((await connect({ pem })).data).to.eql({ saved: true, test: false });
      const [account] = (await f('GET', '/accounts')).data;
      expect(account).to.deep.include({ test: false, values: { declarant: '2045', email: 'syndic@test.com' } }).and.have.property('validto');
      expect(JSON.stringify(account)).to.not.include('PRIVATE');
      expect(await context.db.collection('connectors').countDocuments({ condo: new ObjectId(c.hoa._id), kind: 'register' })).to.equal(1);
      expect(received.at(-1)).to.deep.include({ url: '/real/coproprietes/telechargement/', method: 'PUT', body: { numTeledeclarant: '2045', adresseEmailUtilisateur: 'syndic@test.com', numImmatriculationCopropriete: 'AA6935316', importerDonnees: true } });
    });

    it('Should only declare a year which is closed, once the assembly decided', async () => {
      expectCode(await f('POST', exercise, {}), 'register_year');
      await getBooks(c).age();
      const path = c.base + '/accounting' + exercise.replace('declaration', 'exercise');
      const closed = await api('PUT', path + '/state', { token: c.admin.token, body: { state: 'closed' } });
      expect(closed.status, JSON.stringify(closed.data)).to.equal(200);
      expectCode(await f('POST', exercise, {}), 'register_year');
      const approved = await api('PUT', path + '/approval', { token: c.admin.token, body: { state: 'approved', date: new Date().toISOString().slice(0, 10) } });
      expect(approved.status, JSON.stringify(approved.data)).to.equal(200);
    });

    it('Should show the declaration, then send exactly what was shown', async () => {
      const { data } = await f('POST', exercise, {});
      expect(data).to.include({ test: false, correction: false });
      expect(data.figures).to.include({ comptesNonApprouves: false, chargesOperationsCourantes: '80', montantDettes: '80', montantFondTravaux: '50', presenceEmployes: true });
      expect(data.others).to.eql({
        identification: { numImmatriculationCopropriete: 'AA6935316', nomCopropriete: 'Test', adressePrincipale: { voie: '11 rue', codePostal: '67000' }, parcelle: [{ section: 'CR' }], residenceService: false, syndicatPrincipal: true, nbLots: '12' },
        procedures: { arrete: [{ dateArrete: '02/06/2013' }] },
        donneesTechniques: { typeChauffage: 'MIXTE', energieUtilisee: 'ELECTRICITE', ppt: false, pptInscritAG: true, typeVentilation: 'COLLECTIF', systemeVentilation: 'NATUREL', dpeCollectif: true, locauxVelo: 'NON_CONNUE', batiments: [{ nomBatiment: 'A', nbEtages: '0' }] }
      });
      const changed = (await f('POST', exercise, { late: 3, employees: false })).data;
      expect(changed.figures).to.include({ nbDebiteurs: '3', presenceEmployes: false });
      expectCode(await f('PUT', exercise, { version: data.version, late: 3, employees: false }), 'register_changed');
      answer = (url) => ({ body: url.includes('telechargement') ? known : { codeErreur: '0', attestation: PDF, ficheSynthetique: { nomFichier: 'x', pdfFicheSynthétique: PDF } } });
      expect((await f('PUT', exercise, { version: changed.version, late: 3, employees: false })).data).to.eql({ declared: true, test: false, saved: 2 });
      const { url, body } = received.at(-1);
      expect(url).to.equal('/real/coproprietes/');
      expect(body).to.deep.include({ typeMiseAJour: 'ANNUELLE', numTeledeclarant: '2045', donneesFinancieres: changed.figures, ...changed.others });
      expect(await context.db.collection('documents').countDocuments({ condo: new ObjectId(c.condo._id), category: 'immatriculation' })).to.equal(2);
      // The same year again is a correction
      known.donneesFinancieres = { ...known.donneesFinancieres, dateClotureComptes: changed.figures.dateClotureComptes };
      expect((await f('POST', exercise, {})).data.correction).to.equal(true);
    });

    it('Should use the code in the test environment, and say when nothing answers', async () => {
      expect((await connect({ test: true, code: 'abc' })).data).to.eql({ saved: true, test: true });
      expect(received.at(-1)).to.include({ url: '/test/telechargement/' }).and.nested.include({ 'headers.ssl_client_s_dn': 'abc', 'headers.ssl_client_i_dn': 'RNC_FORM_CERTIF' });
      config.registerServices.test = 'http://127.0.0.1:1';
      expectCode(await f('POST', exercise, {}), 'register_unreachable');
      expect((await f('DELETE', '/accounts/anah')).status).to.equal(200);
      expectCode(await f('POST', exercise, {}), 'connector_missing');
    });
  });
});
