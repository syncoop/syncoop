import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';

describe('Organisation directory', () => {
  it('lets an external administrator inspect the organisation without granting writes', async () => {
    const { hoa, base } = await createCondominium();
    const admin = await createUser({ admin: true });
    const user = await createUser();
    const path = '/hoa/' + hoa._id;
    for (const url of ['/hoa/all', path + '/properties', base + '/properties']) {
      expect((await api('GET', url, user)).status).to.equal(401);
    }
    expect((await api('GET', '/hoa/list', admin)).data).to.deep.equal([]);
    expect((await api('GET', '/hoa/all', admin)).data.map(item => item._id)).to.include(hoa._id);
    expect((await api('GET', path + '/condominiums', admin)).status).to.equal(200);
    const result = await api('GET', base + '/properties?withRefs=true', admin);
    expect(result.data.refs.permissions).to.have.members(['read', 'audit']);
    expect((await api('GET', base + '/document', admin)).status).to.equal(200);
    for (const url of [path, base]) {
      expect((await api('POST', url + '/properties', { token: admin.token, body: {} })).status).to.equal(401);
    }
    await context.db.collection('hoas').updateOne({ _id: new ObjectId(hoa._id) }, { $set: { twofactor: true } });
    for (const url of [path, base + '/properties']) {
      expect((await api('GET', url, admin)).data.code).to.equal('twofactor_required');
    }
  });
});
