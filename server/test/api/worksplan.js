import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';
import { createSCI } from '../sci.js';

const THIS = new Date().getUTCFullYear();

describe('Multi-year works plan', () => {
  let c, owner, assembly, roof, facade;
  const call = (method, path, body, token = c.admin.token) => api(method, c.base + path, { token, body });
  const getPlan = async (token) => (await call('GET', '/worksplan', undefined, token)).data;
  const getWork = async (id, token) => (await getPlan(token)).years.flatMap(({ works }) => works).find(({ _id }) => _id === id);
  const plan = async (title, year, cost, base = c) => (await api('POST', base.base + '/logbook', { token: base.admin.token, body: { type: 'planned', title, date: year + '-06-01', cost } })).data;
  /** As if the assembly was over, everybody having the same vote. */
  const close = (vote) => context.db.collection('assemblies').updateOne({ _id: new ObjectId(assembly._id) }, [{ $set: { state: 'closed' } }]).then(async () => {
    const { agenda } = await context.db.collection('assemblies').findOne({ _id: new ObjectId(assembly._id) });
    const votes = Object.fromEntries(agenda.map(({ _id, label }) => [_id.toString(), vote(label)]));
    await context.db.collection('assemblies').updateOne({ _id: new ObjectId(assembly._id) }, { $set: { totalweight: 100, participants: [{ owner: new ObjectId(), estates: [], fraction: 100, weight: 100, code: 'x', attend: true, votes }] } });
  });
  before(async () => {
    c = await createCondominium();
    owner = await createUser();
    await call('POST', '/estate/' + c.estates[0]._id + '/owner', { type: 'user', user: { email: owner.email } });
    assembly = (await call('POST', '/meeting/assembly', { label: 'AG', type: 'ordinary', date: new Date(Date.now() + 40 * 86400000).toISOString() })).data;
    expect(assembly, JSON.stringify(assembly)).to.have.property('_id');
    for (const [label, type, amount] of [['Current', 'regular', 10000], ['Fund', 'worksfund', 500]]) {
      expect((await call('POST', '/budget', { label, type, amount, division: { type: 'fraction' } })).status).to.equal(200);
    }
  });

  it('Should show the works of ten years, and what the fund does not pay', async () => {
    expectCode(await call('POST', '/worksplan/agenda', { assembly: assembly._id }), 'plan_empty');
    roof = await plan('Roof', THIS + 1, 30000);
    facade = await plan('Facade', THIS + 3, 50000);
    const { years, total, fund } = await getPlan(owner.token);
    expect(years).to.have.length(10);
    expect(total).to.equal(80000);
    expect(fund).to.include({ balance: 0, yearly: 500, minimum: 500, missing: 0 });
    expect(years.map(({ tocall }) => tocall).slice(0, 4)).to.eql([0, 29500, 0, 49000]);
  });

  it('Should put the plan and the works on an agenda', async () => {
    for (const path of ['/worksplan/agenda', '/worksplan/' + roof._id + '/agenda', '/worksplan/' + facade._id + '/agenda']) {
      const { status, data } = await call('POST', path, { assembly: assembly._id });
      expect(status, JSON.stringify(data)).to.equal(200);
      expectCode(await call('POST', path, { assembly: assembly._id }), 'plan_proposed');
    }
    expect(await getWork(roof._id)).to.include({ state: 'proposed' });
    // The co-owners do not see a draft
    expect(await getWork(roof._id, owner.token)).to.include({ state: 'planned' }).and.to.not.have.property('assembly');
    expectCode(await call('POST', '/worksplan/' + roof._id + '/budget', {}), 'plan_unvoted');
    expect((await call('POST', '/worksplan/' + roof._id + '/agenda', { assembly: assembly._id }, owner.token)).status).to.equal(401);
  });

  it('Should follow the votes, and the smallest payment of the law', async () => {
    await close((label) => (label.includes('Facade') ? 'refused' : 'voted'));
    expect((await getWork(roof._id)).state).to.equal('voted');
    expect((await getWork(facade._id)).state).to.equal('refused');
    const { adoption, fund, total } = await getPlan();
    expect(adoption).to.include({ state: 'adopted', amount: 80000 });
    expect(fund).to.include({ minimum: 2000, missing: 1500 });
    expect(total).to.equal(30000);
  });

  it('Suspends publication for the period of a voted decision', async () => {
    const path = '/worksfund/ledger';
    const { decisions } = (await call('GET', path)).data;
    const from = new Date().toISOString().slice(0, 10);
    const next = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const decision = decisions[0]._id;
    const pause = { type: 'pause', decision, from, until: next };
    expect((await call('PUT', path, pause)).status).to.equal(400);
    await context.db.collection('assemblies').updateOne({ _id: new ObjectId(assembly._id) }, { $set: { date: new Date() } });
    expect((await call('PUT', path, { ...pause, decision: new ObjectId() })).status).to.equal(400);
    expect((await call('PUT', path, pause)).status).to.equal(200);
    expect((await getPlan()).fund.missing).to.equal(0);
    const fund = await context.db.collection('budgets').findOne({ condo: new ObjectId(c.condo._id), type: 'worksfund' });
    const draft = await call('POST', '/fundraising', { label: 'Fund', budgets: [fund._id], splits: 1 });
    expectCode(await call('PUT', '/fundraising/' + draft.data._id + '/state', { state: 'published' }), 'fund_suspended');
    const worksBudget = await call('POST', '/budget', { label: 'Roof project', type: 'exceptional', amount: 100, division: { type: 'fraction' } });
    await getBooks(c).write('512-01', '105', 100);
    const use = await call('POST', '/funding', { label: 'Roof', type: 'worksfund', amount: 25, date: from, budget: worksBudget.data._id });
    const link = { type: 'use', funding: use.data._id, decision };
    expect((await call('PUT', path, { ...link, decision: new ObjectId() })).status).to.equal(400);
    expect((await call('PUT', path, link)).status).to.equal(200);
    expect((await call('GET', path)).data.movements.find(row => row.funding === link.funding).decision._id).to.equal(decision);
    const overview = await api('GET', '/hoa/' + c.hoa._id + '/overview', { token: c.admin.token });
    expect(overview.data.find(item => item._id === c.condo._id).worksfund).to.equal(75);
  });

  it('Should create the budget of the voted works, then keep them once they are done', async () => {
    const { status, data } = await call('POST', '/worksplan/' + roof._id + '/budget', {});
    expect(status, JSON.stringify(data)).to.equal(200);
    expect((await getWork(roof._id)).budget).to.include({ _id: data._id, amount: 30000, called: 0, spent: 0 });
    expect((await call('POST', '/worksplan/' + roof._id + '/budget', {})).status).to.equal(400);
    expectCode(await call('POST', '/worksplan/' + facade._id + '/budget', {}), 'plan_unvoted');
    // The form of the maintenance log does not know these links
    await call('PUT', '/logbook/' + roof._id, { type: 'planned', title: 'Roof', date: THIS + 2 + '-06-01', cost: 31000 });
    expect(await getWork(roof._id)).to.include({ state: 'voted', year: THIS + 2 });
    await call('PUT', '/logbook/' + roof._id + '/complete', { cost: 32000 });
    expect(await getWork(roof._id)).to.include({ state: 'done', year: THIS + 2, cost: 32000 });
  });

  it('Should accept a plan adopted before', async () => {
    expect((await call('PUT', '/worksplan/adoption', { date: '2999-01-01', amount: 1 })).status).to.equal(422);
    expect((await call('PUT', '/worksplan/adoption', { date: '2024-06-01', amount: 100000 })).status).to.equal(200);
    expect((await getPlan()).fund.minimum).to.equal(2500);
    expect((await call('PUT', '/worksplan/adoption', {})).status).to.equal(200);
    expect((await getPlan()).adoption).to.eql({ state: 'none' });
  });

  it('Should do the same for the properties of an SCI, without fund', async () => {
    const s = await createSCI();
    const work = await plan('Boiler', THIS, 4000, s);
    const { data } = await api('GET', s.base + '/worksplan', { token: s.admin.token });
    expect(data).to.include({ total: 4000 }).and.to.not.have.property('fund');
    expect((await api('POST', s.base + '/worksplan/' + work._id + '/budget', { token: s.admin.token, body: {} })).status).to.equal(400);
  });
});
