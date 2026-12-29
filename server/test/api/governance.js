import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { api, createCondominium } from '../helpers.js';
import { context } from '../setup.js';

describe('Assembly decisions and private templates', () => {
  let call;
  before(async () => {
    const c = await createCondominium();
    call = (method, path, body) => api(method, c.base + '/meeting' + path, { token: c.admin.token, body });
  });
  const create = () => call('POST', '/assembly?createfrom=fr-annual', { type: 'ordinary', label: 'AG', date: '2026-03-01T12:00:00Z' });

  it('Uses the current governance records for the next agenda', async () => {
    const body = { type: 'competition', start: '2021-01-01', amount: 1250 };
    expect((await call('POST', '/governance', body)).status).to.equal(200);
    const { data } = await call('GET', '/governance');
    expect(data.current[0]).to.include(body);
    expect(data.current[0].actor).to.be.a('string');
    const { data: a } = await create();
    const preparation = (await call('GET', '/assembly/' + a._id + '/preparation')).data;
    expect(preparation.suggestions['seuil.concurrence']).to.deep.equal({ value: 1250, source: 'governance' });
  });

  it('Keeps the templates private and adds a copy to the draft', async () => {
    const body = { scope: 'condo', category: 'Tests', label: 'Test', majority: 'simple', description: '{{assemblee.titre}} {{seuil.consultation}}' };
    expect((await call('POST', '/library', body)).status).to.equal(200);
    const { data: { list } } = await call('GET', '/library');
    const other = await createCondominium();
    expect((await api('GET', other.base + '/meeting/library', { token: other.admin.token })).data.list).to.have.length(0);
    const base = '/assembly/' + (await create()).data._id;
    expect((await call('POST', base + '/library/' + list[0]._id, {})).status).to.equal(200);
    expect((await call('GET', base)).data.agenda.at(-1).description).to.contain('AG [À compléter');
  });

  it('Checks the allocation of the budget and creates only draft calls for the balance', async () => {
    for (const annual of [true, false]) {
      const { data: a } = annual ? await create() : await call('POST', '/assembly?createfrom=fr-works', { type: 'extraordinary', label: 'AG', date: '2026-03-01T12:00:00Z' });
      const base = '/assembly/' + a._id;
      const { data } = await call('GET', base + '/preparation');
      const fields = {
        'budget.debut': '2027-01-01', 'budget.fin': '2027-12-31', 'budget.montant': '1000',
        'fonds.cotisation': '80', 'travaux.description': 'Roof', 'travaux.montant': '500',
        'financement.fonds': '50', 'financement.echeances': '2', 'financement.cle': 'Shares'
      };
      const values = Object.fromEntries(data.rows.flatMap(r => r.fields).filter(f => fields[f.key]).map(f => [f.name, fields[f.key]]));
      expect((await call('POST', base + '/preparation', { version: data.version, values })).status).to.equal(200);
      const votes = Object.fromEntries(a.agenda.map(i => [i._id, 'voted']));
      await context.db.collection('assemblies').updateOne({ _id: new ObjectId(a._id) }, { $set: {
        state: 'closed', totalweight: 100, participants: [{ owner: new ObjectId(), weight: 100, attend: true, votes }]
      } });
      const path = base + '/decisions';
      const { data: plan } = await call('GET', path);
      const item = type => plan.actions.find(a => a.type === type).item;
      const apply = choices => call('POST', path, { choices });
      if (annual) {
        const budget = { item: item('budget'), lines: [{ number: plan.numbers[0]._id, amount: 900 }] };
        expect((await apply([{ item: item('fund') }, budget])).status).to.be.greaterThan(399);
        expect((await call('GET', path)).data.budgets).to.have.length(0);
        budget.lines[0].amount = 1000;
        const result = await apply([budget, { item: item('fund') }]);
        expect(result.status, JSON.stringify(result.data)).to.equal(200);
      } else {
        const result = await apply([{ item: item('calls'), works: item('works'), splits: 2 }, { item: item('works') }]);
        expect(result.status, JSON.stringify(result.data)).to.equal(200);
        const record = (await call('GET', path)).data.actions.find(a => a.type === 'calls').done;
        const draft = await context.db.collection('fundraisings').findOne({ _id: new ObjectId(record.target) });
        expect(draft.state).to.equal('draft');
        expect(draft.splits.map(s => s.amounts[0])).to.deep.equal([225, 225]);
      }
    }
  });

  it('Applies adopted resolutions only once and rejects an invalid batch', async () => {
    const { data: a } = await create();
    const base = '/assembly/' + a._id;
    const { data } = await call('GET', base + '/preparation');
    const values = Object.fromEntries(data.rows.flatMap(r => r.fields).filter(f => f.key.startsWith('seuil.')).map(f => [f.name, '350']));
    expect((await call('POST', base + '/preparation', { version: data.version, values })).status).to.equal(200);
    const votes = Object.fromEntries(a.agenda.map(i => [i._id, 'voted']));
    await context.db.collection('assemblies').updateOne({ _id: new ObjectId(a._id) }, { $set: {
      state: 'closed', totalweight: 100, participants: [{ owner: new ObjectId(), weight: 100, attend: true, votes }]
    } });
    const path = base + '/decisions';
    const result = await call('GET', path);
    expect(result.status, JSON.stringify(result.data)).to.equal(200);
    const choice = result.data.actions.find(a => a.type === 'consultation');
    expect(choice).to.include({ amount: 350 });
    const apply = (...choices) => call('POST', path, { choices });
    const selected = { item: choice.item };
    expect((await apply(selected, { item: 'unknown' })).status).to.be.greaterThan(399);
    expect((await call('GET', '/governance')).data.history.filter(r => r.type === 'consultation')).to.have.length(0);
    expect((await apply(selected)).status).to.equal(200);
    expect((await apply(selected)).status).to.be.greaterThan(399);
    expect((await call('GET', '/governance')).data.history.filter(r => r.type === 'consultation')).to.have.length(1);
  });
});
