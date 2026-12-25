import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';

describe('Tasks', () => {
  let c, token, owner;
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    await waitFor(async () => (await api('GET', c.base + '/accounting/exercise/current', { token })).data?._id);
  });

  const list = async (user = c.admin) => (await api('GET', c.base + '/tasks', { token: user.token })).data;
  const types = async (user) => (await list(user)).suggestions.map(({ type }) => type);

  it('Should let the managers write the tasks, and the co-owners read them', async () => {
    const body = { label: 'Call the plumber', duedate: '2026-05-04' };
    const { status, data: task } = await api('POST', c.base + '/task', { token, body });
    expect(status).to.equal(200);
    expect(task).to.include({ label: 'Call the plumber', done: false, duedate: '2026-05-04T00:00:00.000Z' });
    const path = c.base + '/task/' + task._id;
    for (const [method, url] of [['POST', c.base + '/task'], ['PUT', path], ['DELETE', path]]) {
      expect((await api(method, url, { token: owner.token, body })).status, method).to.equal(401);
    }
    expect((await api('PUT', path, { token, body: { ...task, done: true, duedate: null } })).status).to.equal(200);
    const { tasks } = await list(owner);
    expect(tasks).to.have.length(1);
    expect(tasks[0]).to.include({ done: true, duedate: null, condo: c.condo._id });
    const other = await createCondominium();
    expect((await api('PUT', other.base + '/task/' + task._id, { token: other.admin.token, body: { label: 'Other' } })).status).to.equal(404);
    await api('DELETE', path, { token });
    expect((await list()).tasks).to.deep.equal([]);
  });

  it('Should suggest what has to be done', async () => {
    const { suggestions } = await list();
    expect(suggestions).to.deep.equal([{ type: 'estate_owner', count: 1 }]);
    expect(await types(owner)).to.deep.equal([]);

    await api('PUT', c.base + '/estates/shares', { token, body: { estates: [{ _id: c.estates[1]._id, fraction: 0 }] } });
    await api('POST', c.base + '/fundraising', { token, body: { label: 'Call', budgets: [], splits: 1 } });
    expect(await types()).to.deep.equal(['estate_shares', 'estate_owner', 'fundraising_publish']);

    await api('PUT', c.base + '/estates/shares', { token, body: { estates: [{ _id: c.estates[1]._id, fraction: 400 }] } });
    const { data: assembly } = await api('POST', c.base + '/meeting/assembly', { token, body: { label: 'A', type: 'ordinary', date: new Date(Date.now() - 1000).toISOString() } });
    const url = c.base + '/meeting/assembly/' + assembly._id;
    await api('POST', url + '/agenda/create', { token, body: { level: 0, label: 'I', description: 'D', majority: 'simple', state: 'opened' } });
    expect(await types()).to.include('assembly_publish');
    await api('PUT', url + '/state', { token, body: { state: 'published' } });
    expect(await types()).to.include('assembly_open');
    expect(await types(owner)).to.deep.equal(['attendance']);
    await api('PUT', url + '/state', { token, body: { state: 'opened' } });
    expect(await types()).to.include('assembly_close');
    const { suggestions: [vote] } = await list(owner);
    expect(vote.type).to.equal('vote');
    const { data: { agenda: [item] } } = await api('GET', url, { token });
    await api('POST', url + '/participant/' + vote.code + '/vote/' + item._id, { token: owner.token, body: { vote: 'voted' } });
    await api('POST', url + '/participant/' + vote.code + '/vote', { token: owner.token });
    expect(await types(owner)).to.deep.equal([]);
    await api('PUT', url + '/state', { token, body: { state: 'closed' } });
    expect(await types()).to.include('assembly_minutes').and.not.include('assembly_close');
  });

  it('Should suggest to close the accounting year, which opens the next one', async () => {
    const { data: exercise } = await api('GET', c.base + '/accounting/exercise/current', { token });
    const exercises = context.db.collection('accountingexercices');
    const shift = (days) => new Date(Date.now() - days * 86400000);
    await exercises.updateOne({ _id: new ObjectId(exercise._id) }, { $set: { fromdate: shift(367), todate: shift(3) } });
    const { data: budget } = await api('POST', c.base + '/budget', { token, body: { label: 'Regular', type: 'regular', amount: 1000, division: { type: 'fraction' } } });
    const updated = (await types()).includes('exercise_close');
    const setState = (state) => api('PUT', c.base + '/accounting/exercise/' + exercise._id + '/state', { token, body: { state } });
    const closed = await setState('closed');
    expect(closed.status, JSON.stringify(closed.data)).to.equal(200);
    expect(updated).to.equal(true);
    expect(await types()).to.not.include('exercise_open').and.not.include('exercise_close');
    const { data: next } = await api('GET', c.base + '/accounting/exercise/current', { token });
    expect(next.previousexercise).to.equal(exercise._id);

    // The amounts of the closed year stay in the history of the budgets, and it is closed for good
    const history = async () => (await api('GET', c.base + '/budget/' + budget._id, { token })).data.history;
    await api('PUT', c.base + '/budget/' + budget._id, { token, body: { label: 'Regular', type: 'regular', amount: 1500, division: { type: 'fraction' } } });
    for (const state of ['closed', 'opened', 'canceled']) {
      expect((await setState(state)).data.code, state).to.equal('exercise_closed');
    }
    expect(await history()).to.deep.equal([{ exercise: exercise._id, amount: 1000 }]);
  });
});
