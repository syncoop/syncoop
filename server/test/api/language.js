import { expect } from 'chai';
import { api, createCondominium } from '../helpers.js';
import { createSCI } from '../sci.js';

describe('Language of the documents', () => {
  let container;
  before(async () => {
    ({ default: container } = await import('../../container.js'));
  });
  const getLanguage = (condo) => container.get('hoa').getLanguage(condo);
  const change = async (hoa, token, language) => {
    const { _id, name, address } = hoa;
    const { status, data } = await api('POST', '/hoa/' + _id + '/properties', { token, body: { name, address, language } });
    expect(status, JSON.stringify(data)).to.equal(200);
  };

  it('Should be the one of the organisation, for all its documents', async () => {
    const s = await createSCI();
    const condo = await container.get('condominium').getById(s.condo._id);
    // By default, the one of who creates it
    expect(await getLanguage(condo)).to.equal('en');
    await change(s.hoa, s.admin.token, 'fr');
    expect(await getLanguage(condo)).to.equal('fr');
    const user = await container.get('fundraising').getManagerUser(condo);
    expect(user.language).to.equal('fr');
    expect(user._id.toString()).to.equal(String((await container.get('hoa').getById(condo.hoa)).owner));
    // Without choice, the law of the condominium
    expect(await getLanguage({ region: 'fr' })).to.equal('fr');
    expect(await getLanguage({ region: 'en' })).to.equal('en');
  });

  it('Should follow the language of the application for a user', async () => {
    const { admin } = await createCondominium();
    expect((await api('POST', '/user/profile', { token: admin.token, body: { language: 'fr' } })).status).to.equal(200);
    const profile = (await api('GET', '/user/profile', { token: admin.token })).data;
    expect(profile.language).to.equal('fr');
    expect(profile.contact.email).to.be.a('string');
  });
});
