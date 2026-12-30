import { expect } from 'chai';
import { api, createCondominium } from '../helpers.js';
import { context } from '../setup.js';
import { ObjectId } from 'mongodb';
import { createSCI } from '../sci.js';

describe('Organisation transfers', () => {
  for (const regime of ['ir', 'bic']) {
    it('keeps properties after cancellation, refusal and eventual acceptance for ' + regime, async () => {
      const a = await createSCI({ regime });
      const b = await createSCI();
      const path = org => '/hoa/' + org.hoa._id + '/transfers';
      for (const state of ['cancelled', 'declined', 'accepted']) {
        const body = { condo: a.condo._id, target: b.hoa._id };
        expect((await api('POST', path(a), { token: a.admin.token, body })).data.state).to.equal('pending');
        const [row] = (await api('GET', '/hoa/transfers', b.admin)).data;
        const actor = state === 'cancelled' ? a : b;
        const decision = await api('PUT', path(actor) + '/' + row._id, { token: actor.admin.token, body: { state } });
        expect(decision.data.state).to.equal(state);
        const manager = state === 'accepted' ? b : a;
        expect((await a.call(manager.admin.token)('GET', '/properties')).data[0]._id).to.equal(a.property._id);
      }
    });
  }

  it('requires both owners, preserves the file and rejects replay', async () => {
    const a = await createCondominium();
    const b = await createCondominium();
    const path = '/hoa/' + a.hoa._id + '/transfers';
    const body = { condo: a.condo._id, target: b.hoa._id };
    expect((await api('POST', path, { token: b.admin.token, body })).status).to.equal(401);
    expect((await api('POST', path, { token: a.admin.token, body })).data.state).to.equal('pending');
    const [row] = (await api('GET', '/hoa/transfers', b.admin)).data;
    const decide = () => api('PUT', '/hoa/' + b.hoa._id + '/transfers/' + row._id, { token: b.admin.token, body: { state: 'accepted' } });
    expect((await api('GET', a.base + '/properties', b.admin)).status).to.equal(401);
    const limits = context.db.collection('organisationPolicies');
    const _id = new ObjectId(b.hoa._id);
    await limits.insertOne({ _id, entities: 1 });
    expect((await decide()).data.code).to.equal('organisation_quota');
    await limits.updateOne({ _id }, { $set: { entities: 2 } });
    expect((await decide()).data.state).to.equal('accepted');
    expect((await decide()).status).to.equal(422);
    expect((await api('GET', a.base + '/properties', a.admin)).status).to.equal(401);
    expect((await api('GET', a.base + '/estatesets', b.admin)).data[0]._id).to.equal(a.estateset._id);
  });

  it('moves immediately between organisations of the same owner', async () => {
    const a = await createCondominium();
    const target = new ObjectId();
    const hoas = context.db.collection('hoas');
    await hoas.insertOne({ ...await hoas.findOne({ _id: new ObjectId(a.hoa._id) }), _id: target, name: 'Destination' });
    const result = await api('POST', '/hoa/' + a.hoa._id + '/transfers', { token: a.admin.token, body: { condo: a.condo._id, target } });
    expect(result.data.state).to.equal('accepted');
    expect((await api('GET', a.base + '/properties', a.admin)).data.hoa).to.equal(String(target));
  });
});
