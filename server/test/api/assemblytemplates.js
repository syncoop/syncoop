import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { getAgenda } from '../../services/assemblytemplates.js';
import { expectCode } from '../books.js';
import { api, createCondominium } from '../helpers.js';
import { context } from '../setup.js';

describe('Templates of the assemblies', () => {
  let c, token;
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
  });
  const create = (type, createfrom) => api('POST', c.base + '/meeting/assembly?createfrom=' + createfrom, { token, body: { label: 'AG', type, date: '2027-05-01T12:00:00Z' } });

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
