import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { getAgenda, getTemplates, getVariableKeys } from '../../services/assemblytemplates.js';
import { expectCode } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';

describe('Templates of the assemblies', () => {
  let c, token;
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
  });
  const create = (type, createfrom) => api('POST', c.base + '/meeting/assembly?createfrom=' + createfrom, { token, body: { label: 'AG', type, date: '2027-05-01T12:00:00Z' } });

  it('Shows only personal gross shares on owner detail and ballot responses', async () => {
    const owner = await createUser();
    const condo = new ObjectId(c.condo._id);
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    const key = { condo, label: 'Roof', shares: c.estates.map((e, i) => ({ item: new ObjectId(e._id), value: i ? 875 : 125 })) };
    await context.db.collection('sharekeys').insertOne(key);
    const { data: a } = await create('extraordinary', 'fr-works');
    const base = c.base + '/meeting/assembly/' + a._id;
    const url = base + '/preparation';
    const { data } = await api('GET', url, { token });
    const fields = { 'travaux.montant': '32000', 'travaux.description': 'Roof', 'devis.ttc': '30000',
      'devis.date': '2026-03-01', 'devis.entreprise': 'ABC', 'financement.cle': 'Roof',
      'financement.fonds': '8000', 'financement.echeances': '2027' };
    const values = Object.fromEntries(data.rows.flatMap(r => r.fields).map(f => [f.name, fields[f.key] || '']));
    expect((await api('POST', url, { token, body: { version: data.version, values } })).status).to.equal(200);
    const collection = context.db.collection('assemblies');
    const filter = { _id: new ObjectId(a._id) };
    await collection.updateOne(filter, { $set: { state: 'published' } });
    const read = async (user, path = base) => (await api('GET', path, { token: user.token })).data;
    const parts = ag => ag.agenda.filter(i => i.estimate).map(i => i.estimate.part);
    const detail = await read(owner);
    expect(parts(detail)).to.deep.equal([4000, 3750]);
    expect(parts(await read(c.admin))).to.deep.equal([]);
    await collection.updateOne(filter, { $set: { state: 'opened' } });
    expect(parts(await read(owner, base + '/participant/' + detail.participants[0].code))).to.deep.equal([4000, 3750]);
    await context.db.collection('sharekeys').insertOne({ ...key, _id: new ObjectId() });
    expect(parts(await read(owner))).to.deep.equal([]);
  });

  it('Uses uncapped estate fractions only for unambiguous budget divisions', async () => {
    const home = await createCondominium();
    const owner = await createUser();
    const token = home.admin.token;
    const condo = new ObjectId(home.condo._id);
    await api('POST', home.base + '/estate/' + home.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    const lines = context.db.collection('budgets');
    await lines.insertMany(['regular', 'worksfund'].map(type => ({ condo, type, amount: 100, division: { type: 'fraction' } })));
    const { data: a } = await api('POST', home.base + '/meeting/assembly?createfrom=fr-annual', {
      token, body: { label: 'AG', type: 'ordinary', date: '2027-05-01T12:00:00Z' }
    });
    const base = home.base + '/meeting/assembly/' + a._id;
    const url = base + '/preparation';
    const { data } = await api('GET', url, { token });
    const fields = { 'budget.debut': '2027-01-01', 'budget.fin': '2027-12-31', 'budget.montant': '1000', 'fonds.cotisation': '80' };
    const values = Object.fromEntries(data.rows.flatMap(r => r.fields).map(f => [f.name, fields[f.key] || '']));
    expect((await api('POST', url, { token, body: { version: data.version, values } })).status).to.equal(200);
    await context.db.collection('assemblies').updateOne({ _id: new ObjectId(a._id) }, { $set: { state: 'published' } });
    const parts = async () => (await api('GET', base, { token: owner.token })).data.agenda.filter(i => i.estimate).map(i => i.estimate.part);
    expect(await parts()).to.deep.equal([600, 48]);
    await lines.insertOne({ condo, type: 'regular', amount: 10, division: { type: 'equal' } });
    expect(await parts()).to.deep.equal([48]);
  });

  it('Uses the selected exercises and proposes configured amounts without imposing them', async () => {
    const condo = new ObjectId(c.condo._id);
    const accounts = new ObjectId();
    const budget = new ObjectId();
    await context.db.collection('accountingexercices').insertMany([
      { _id: accounts, condo, label: 'Closed', state: 'closed', fromdate: new Date('2024-07-01'), todate: new Date('2025-06-30') },
      { _id: budget, condo, label: 'Next', state: 'draft', fromdate: new Date('2027-07-01'), todate: new Date('2028-06-30') }
    ]);
    await context.db.collection('budgets').insertMany([
      { condo, type: 'regular', amount: 1200.34 }, { condo, type: 'regular', amount: 300.66 },
      { condo, type: 'worksfund', amount: 75 }, { condo, type: 'exceptional', amount: 999 }
    ]);
    const { data: a } = await create('ordinary', 'fr-annual');
    const base = c.base + '/meeting/assembly/' + a._id;
    const url = base + '/preparation';
    const { data } = await api('GET', url, { token });
    expect(data.suggestedBudget).to.deep.equal({ id: String(budget), start: '2027-07-01', end: '2028-06-30' });
    expect(data.terms.preferred).to.include({ start: '2027-07-01', end: '2028-06-30' });
    expect(data.suggestions['syndic.candidat'].value).to.equal('My HOA, 1 rue du Test, 67000 Strasbourg');
    expect(data.suggestions['conseil.candidat'].value).to.equal('le candidat déclaré en séance');
    expect(data.suggestions['seuil.consultation']).to.include({ source: 'fallback' });
    expect(data.suggestions['seuil.concurrence']).to.include({ source: 'fallback' });
    expect(data.suggestions).not.to.have.property('syndic.ht');
    expect(data.suggestions).to.include({ 'budget.montant': 1501, 'fonds.cotisation': 75 });
    const body = { version: data.version, values: {}, accounts, budget };
    expect((await api('POST', url, { token, body })).status).to.equal(200);
    const saved = (await api('GET', base, { token })).data;
    expect(saved.preparedAccounts).to.equal(String(accounts));
    expect(saved.agenda[5].description).to.include('30/06/2025');
    expect(saved.agenda[6].description).to.include('30/06/2025');
    expect(saved.agenda[7].description).to.include('01/07/2027 au 30/06/2028').and.include('[À compléter : montant]');
  });

  it('Prefers adopted historical amounts, including old standard texts and a second ballot', async () => {
    const { data: a } = await create('ordinary', 'fr-annual');
    const base = c.base + '/meeting/assembly/' + a._id;
    const url = base + '/preparation';
    const { data } = await api('GET', url, { token });
    const amounts = {
      'syndic.candidat': 'Agence, 2 rue du Test', 'syndic.debut': '2025-01-01', 'syndic.fin': '2025-12-31',
      'syndic.ht': '2 450,25', 'syndic.ttc': '2940,30', 'seuil.consultation': '750', 'seuil.concurrence': '4200'
    };
    const values = Object.fromEntries(data.rows.flatMap(r => r.fields).map(f => [f.name, amounts[f.key] || '']));
    await api('POST', url, { token, body: { version: data.version, values } });
    const collection = context.db.collection('assemblies');
    const saved = await collection.findOne({ _id: new ObjectId(a._id) });
    const agenda = saved.agenda.filter(i => decision(i));
    function decision(i) {
      return ['Désignation du syndic', 'Consultation obligatoire du conseil syndical', 'Mise en concurrence obligatoire'].includes(i.label);
    }
    const [syndic, consultation, competition] = agenda;
    consultation.ended = true;
    const second = { ...consultation, _id: new ObjectId(), secondof: consultation._id, ended: false, majority: 'simple' };
    const past = { condo: saved.condo, region: 'fr', state: 'closed', label: 'Previous', date: new Date('2025-06-01'),
      agenda: [...agenda, second], totalweight: 100, participants: [{ weight: 100, attend: true,
        votes: { [second._id]: 'voted', [competition._id]: 'voted', [syndic._id]: 'voted' } }] };
    await collection.insertMany([
      past,
      { ...past, _id: new ObjectId(), label: 'Rejected', date: new Date('2026-06-01'), participants: [] },
      { ...past, _id: new ObjectId(), label: 'Future', date: new Date('2029-06-01') }
    ]);
    const previous = (await api('GET', url, { token })).data.suggestions;
    for (const [key, value] of Object.entries({ 'syndic.ht': 2450.25, 'seuil.consultation': 750, 'seuil.concurrence': 4200 })) {
      expect(previous[key], key).to.include({ value, label: 'Previous' });
    }
    const { data: replacement } = await create('extraordinary', 'fr-syndic');
    const replacementUrl = c.base + '/meeting/assembly/' + replacement._id + '/preparation';
    const switching = (await api('GET', replacementUrl, { token })).data.suggestions;
    expect(switching['revocation.syndic'].value).to.equal('My HOA');
    expect(switching).not.to.have.property('syndic.candidat');
  });

  it('Computes the gross fee from one net amount and persists the VAT rate', async () => {
    const { data: a } = await create('ordinary', 'fr-annual');
    const url = c.base + '/meeting/assembly/' + a._id + '/preparation';
    const { data } = await api('GET', url, { token });
    const row = data.rows.find(r => r.fields.some(f => f.net));
    const total = row.fields.find(f => f.net);
    expect(total.rate).to.equal(20);
    expect(data.suggestions).not.to.have.property('syndic.ttc');
    const body = { version: data.version, values: { [total.net]: '100,05', [total.name]: '999' }, rates: { [row.id]: '10' } };
    const preview = await api('POST', url, { token, body: { ...body, preview: true } });
    expect(preview.data.rows.find(r => r.id === row.id).rendered).to.include('100,05 € HT, soit 110,06 € TTC');
    expect((await api('POST', url, { token, body: { ...body, rates: { [row.id]: '-1' } } })).status).to.equal(400);
    expect((await api('POST', url, { token, body })).status).to.equal(200);
    const saved = (await api('GET', url, { token })).data;
    expect(saved.rows.find(r => r.id === row.id).fields.find(f => f.net)).to.include({ rate: 10, value: '110.06' });
  });

  it('Names every template field and keeps markers readable', () => {
    const keys = [];
    for (const { type, id } of getTemplates('fr')) {
      for (const { description } of getAgenda('fr', type, id)) {
        const variables = getVariableKeys(description) || [];
        expect(description).not.to.include('{{');
        expect(variables.length).to.equal(description.match(/\[À compléter/g)?.length || 0);
        keys.push(...variables);
      }
    }
    expect(keys.length).to.equal(141);
    expect(new Set(keys).size).to.equal(81);
  });

  it('Previews and applies partial drafts without overwriting manual changes', async () => {
    const { data: assembly } = await create('ordinary', 'fr-annual');
    const base = c.base + '/meeting/assembly/' + assembly._id;
    const url = base + '/preparation';
    const load = async () => (await api('GET', url, { token })).data;
    const save = body => api('POST', url, { token, body });
    const data = await load();
    const [accounts, discharge, budget] = data.rows;
    const values = { 'comptes.fin': '2025-12-31', [accounts.fields[1].name]: '1234,56' };
    const body = { version: data.version, values };
    expect((await save({ ...body, accounts: String(new ObjectId()) })).status).to.equal(400);
    expect((await save({ ...body, values: { 'comptes.fin': '2025-02-29' } })).status).to.equal(400);
    const preview = await save({ ...body, preview: true });
    expect(preview.data.rows[0].rendered).to.include('1 234,56');
    expect(preview.data.rows[1].rendered).to.include('31/12/2025');
    expect(preview.data.rows[2].rendered).to.equal(budget.pattern);
    expect((await load()).version).to.equal(data.version);
    expect((await save(body)).status).to.equal(200);
    expectCode(await save(body), 'assembly_changed');
    const item = assembly.agenda.find(i => i._id === discharge.id);
    await api('PUT', base + '/agenda/' + discharge.id, { token, body: { ...item, description: 'Custom text' } });
    const revised = await load();
    expect(revised.rows[0].fields[1].value).to.equal('1234,56');
    expect(revised.rows.some(row => row.id === discharge.id)).to.equal(false);
    await save({ version: revised.version, values: { ...values, 'comptes.fin': '2026-12-31' } });
    const after = (await api('GET', base, { token })).data;
    expect(after.agenda.find(i => i._id === discharge.id).description).to.equal('Custom text');
    expect(after.agenda.find(i => i._id === accounts.id).description).to.include('31/12/2026');
    expectCode(await api('PUT', base + '/state', { token, body: { state: 'published' } }), 'assembly_incomplete');
  });

  it('Creates independent resolutions for candidates, then freezes them at publication', async () => {
    const { data: assembly } = await create('ordinary', 'fr-annual');
    const base = c.base + '/meeting/assembly/' + assembly._id;
    const url = base + '/preparation';
    const { data } = await api('GET', url, { token });
    const candidate = data.rows.find(r => r.repeat === 'candidate');
    const values = {};
    for (const field of data.rows.flatMap(row => row.fields)) {
      values[field.name] = field.type === 'money' ? '500' : field.type === 'date' ? '2027-01-01' : 'Alice';
    }
    values[candidate.fields[0].name + ':1'] = 'Bob';
    values[candidate.fields[1].name + ':1'] = '2028-01-01';
    const body = { version: data.version, values, copies: { [candidate.id]: 1 } };
    expect((await api('POST', url, { token, body })).status).to.equal(200);
    const after = (await api('GET', base, { token })).data;
    const elected = after.agenda.filter(i => i.label === candidate.label);
    expect(elected).to.have.length(2);
    expect(elected[0].description).to.include('Alice');
    expect(elected[1].description).to.include('Bob');
    expect(elected[1]._id).not.to.equal(elected[0]._id);
    const saved = (await api('GET', url, { token })).data;
    expect(saved.rows.filter(r => r.repeat === 'candidate').map(r => r.fields[0].value)).to.deep.equal(['Alice', 'Bob']);
    await context.db.collection('assemblies').updateOne({ _id: new ObjectId(assembly._id) }, { $set: { state: 'published' } });
    expectCode(await api('POST', url, { token, body }), 'assembly_state');
  });

  it('Should create an assembly from each one', async () => {
    const { data: templates } = await api('GET', c.base + '/meeting/templates', { token });
    expect(templates.filter(({ type }) => type === 'ordinary')).to.have.length(5);
    expect(templates.filter(({ type }) => type === 'extraordinary').length).to.be.above(8);
    for (const { id, type } of templates) {
      const { status, data } = await create(type, id);
      expect(status, id).to.equal(200);
      // The bureau comes first, and every item can be voted or read
      expect(data.agenda.slice(0, 4).map(({ level, majority }) => [level, majority]), id).to.eql([[0, 'none'], [1, 'simple'], [1, 'simple'], [1, 'simple']]);
      expect(new Set(data.agenda.map(({ label }) => label)).size, id).to.equal(data.agenda.length);
    }
  }).timeout(20000);

  it('Should follow the majorities of the law', () => {
    const get = (type, id, label) => getAgenda('fr', type, id).find((item) => item.label.startsWith(label)).majority;
    expect(get('ordinary', 'fr-annual', 'Approbation des comptes')).to.equal('simple');
    expect(get('ordinary', 'fr-annual', 'Désignation du syndic')).to.equal('absolute');
    expect(get('ordinary', 'fr-old', 'Élaboration du projet')).to.equal('simple');
    expect(get('ordinary', 'fr-old', 'Adoption du plan')).to.equal('absolute');
    expect(get('extraordinary', 'fr-works', 'Réalisation')).to.equal('simple');
    expect(get('extraordinary', 'fr-energy', 'Réalisation')).to.equal('absolute');
    expect(get('extraordinary', 'fr-sale', 'Vente')).to.equal('double');
    // The council elects the manager of a cooperative
    expect(getAgenda('fr', 'ordinary', 'fr-cooperative').some(({ label }) => label.startsWith('Désignation du syndic'))).to.equal(false);
  });

  it('Should refuse an unknown one, or one of another type or law', async () => {
    for (const [type, name] of [['ordinary', 'other'], ['ordinary', 'fr-works'], ['ordinary', 'constructor']]) {
      expect((await create(type, name)).status, name).to.equal(400);
    }
    const other = await createCondominium();
    await context.db.collection('condominiums').updateOne({ _id: new ObjectId(other.condo._id) }, { $set: { region: 'en' } });
    expect((await api('GET', other.base + '/meeting/templates', { token: other.admin.token })).data).to.eql([]);
  }).timeout(20000);

  it('Should not be published before it is complete', async () => {
    const { data: { _id, agenda } } = await create('ordinary', 'fr-annual');
    const path = c.base + '/meeting/assembly/' + _id;
    const publish = () => api('PUT', path + '/state', { token, body: { state: 'published' } });
    const refused = await publish();
    expectCode(refused, 'assembly_incomplete');
    expect(refused.data.details.label).to.equal('Approbation des comptes');
    for (const { _id: item, ...values } of agenda.filter(({ description }) => description.includes('['))) {
      const { status } = await api('PUT', path + '/agenda/' + item, { token, body: { ...values, description: 'Complete' } });
      expect(status).to.equal(200);
    }
    expect((await publish()).data.code).not.to.equal('assembly_incomplete');
  }).timeout(20000);
});
