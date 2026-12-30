import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { expect } from 'chai';
import { api, createCondominium, createUser } from '../helpers.js';

describe('French obligations', () => {
  let home, building;
  const call = (path, body, token = home.admin.token) => api(body ? 'POST' : 'GET', home.base + path, { token, body });
  const save = async body => expect((await call('/obligations', body)).status).to.equal(200);
  const read = async () => (await call('/obligations')).data;
  const tasks = async () => (await call('/tasks')).data.suggestions;
  before(async () => {
    home = await createCondominium();
    building = home.estateset._id;
  });

  it('Reuses generated documents, the adopted plan and budgets before setup', async () => {
    const c = await createCondominium();
    const condo = new ObjectId(c.condo._id);
    const request = async (method, path, body) => (await api(method, c.base + path, { token: c.admin.token, body })).data;
    const rows = async () => Object.fromEntries((await request('GET', '/obligations')).rows.map(r => [r.kind, r]));
    await context.db.collection('budgets').insertMany([{ condo, type: 'regular', amount: 1000 }, { condo, type: 'worksfund', amount: 100 }]);
    const book = await request('POST', '/logbook/document', {});
    const plan = await request('POST', '/worksplan/document', {});
    const before = await rows();
    expect(before.book).to.include({ status: 'current', document: book.document, origin: 'generated' });
    expect(before.plan).to.include({ document: plan.document, origin: 'planPdf' });
    expect(before.plan.status).not.to.equal('current');
    expect(before.fund).to.include({ status: 'current', origin: 'budget' });
    await request('PUT', '/worksplan/adoption', { date: '2024-06-01', amount: 1000 });
    const after = await rows();
    expect(after.plan).to.include({ status: 'current', date: '2024-06-01', origin: 'adopted' });
    expect(after.plan.due).to.match(/^2034-06-01/);
    expect(after.plan.history).to.have.length(0);
  });

  it('Recognises register evidence and distinguishes a generated PDF from sent minutes', async () => {
    const c = await createCondominium();
    const condo = new ObjectId(c.condo._id);
    const rows = async () => Object.fromEntries((await api('GET', c.base + '/obligations', { token: c.admin.token })).data.rows.map(r => [r.kind, r]));
    const created = new Date();
    const minutes = new ObjectId();
    await context.db.collection('assemblies').insertOne({ condo, date: created, label: 'AG', state: 'closed', minutes });
    const exercise = { condo, state: 'closed', todate: new Date('2024-12-31'), approval: { date: new Date('2025-01-05'), state: 'approved' }, registry: { date: created } };
    await context.db.collection('accountingexercices').insertOne(exercise);
    const name = 'Fiche synthétique 31-12-2024';
    await context.db.collection('documents').insertOne({ condo, category: 'immatriculation', created, name, uploaded: true });
    const before = await rows();
    expect(before.register.status).to.equal('current');
    expect(before.sheet.status).not.to.equal('current');
    expect(before.notify).to.include({ origin: 'unsent', document: String(minutes) });
    await context.db.collection('documents').insertOne({ condo, category: 'immatriculation', created, name });
    const mails = context.db.collection('mailings');
    await mails.insertMany([{ condo, document: minutes, state: 'received', test: true }, { condo, document: minutes, state: 'waiting', created, events: [] }]);
    expect((await rows()).notify.origin).to.equal('pendingMail');
    await mails.updateOne({ condo, state: 'waiting' }, { $set: { state: 'deposited', events: [{ state: 'deposited', date: created }] } });
    const after = await rows();
    expect(after.notify).to.include({ status: 'current', origin: 'sent' });
    expect(after.sheet).to.include({ status: 'current', origin: 'registry' });
  });

  it('Distinguishes unknown facts, independent lifts and the DPE threshold', async () => {
    expect((await read()).rows.find(r => r.kind === 'dpe').status).to.equal('unknown');
    expect((await tasks()).some(t => t.type === 'obligation')).to.equal(false);
    await save({ action: 'configure', building, lifts: 2, residential: 'yes', filed: '2012-12-31', reception: '2000-01-01', issued: '1997-07-01' });
    const { rows } = await read();
    expect(rows.filter(r => r.kind === 'lift')).to.have.length(2);
    expect(rows.find(r => r.kind === 'asbestos').status).to.equal('excluded');
    expect(rows.find(r => r.kind === 'dpe').status).to.equal('check');
    const key = 'lift:' + building + ':1';
    await save({ key, action: 'done', date: '2015-03-12' });
    expect((await read()).rows.find(r => r.key === key).status).to.equal('late');
    expect((await call('/calendar')).data.find(r => r.target === key).date).to.match(/^2020-03-12/);
  });

  it('Reuses log reminders and silences alerts without certifying compliance', async () => {
    const key = 'dpe:' + building;
    const { data: entry } = await call('/logbook', { title: 'Energy', type: 'diagnostic', date: '2014-01-01', until: '2024-01-01' });
    await save({ key, action: 'done', source: entry._id });
    const alerts = list => list.filter(t => [key, entry._id].includes(t.target));
    expect(alerts(await tasks())).to.have.length(1);
    expect(alerts((await call('/calendar')).data)).to.have.length(1);
    await save({ key, action: 'mute' });
    expect(alerts(await tasks())).to.have.length(0);
    expect(alerts((await call('/calendar')).data)).to.have.length(0);
    expect((await read()).rows.find(r => r.key === key)).to.include({ muted: true, status: 'late' });
    await save({ key, action: 'resume' });
    expect(alerts(await tasks())).to.have.length(1);
    await save({ key, action: 'done', date: '2022-03-01', grade: 'B' });
    const row = (await read()).rows.find(r => r.key === key);
    expect(row.status).to.equal('current');
    expect(row.due).to.equal(undefined);
    expect(row.history).to.have.length(4);
  });

  it('Keeps a shared contract reminder until both lifts are muted', async () => {
    const end = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    const { data: contract } = await call('/contracts', { type: 'maintenance', label: 'Lifts', startdate: '2020-01-01', enddate: end });
    const first = 'maintenance:' + building + ':1';
    const second = 'maintenance:' + building + ':2';
    for (const key of [first, second]) await save({ action: 'done', key, source: contract._id });
    const reminders = async () => (await tasks()).filter(t => [first, second, contract._id].includes(t.target));
    expect(await reminders()).to.have.length(1);
    await save({ action: 'mute', key: first });
    expect(await reminders()).to.have.length(1);
    await save({ action: 'mute', key: second });
    expect(await reminders()).to.have.length(0);
  });

  it('Limits access and validates references and exemptions', async () => {
    const owner = await createUser();
    await call('/estate/' + home.estates[0]._id + '/owner', { type: 'user', user: { email: owner.email } });
    expect((await call('/obligations', undefined, owner.token)).status).to.equal(401);
    const key = 'plan:' + building;
    for (const body of [{ key, action: 'exclude' }, { key, action: 'done', source: building }, { key, action: 'done', document: building, date: '2020-01-01' }]) {
      expect((await call('/obligations', body)).status).to.equal(400);
    }
    const { data: assembly } = await call('/meeting/assembly', { label: 'AG', type: 'ordinary', date: '2027-05-01T12:00:00Z' });
    const url = '/obligations/assembly/' + assembly._id;
    const proposal = (await call(url)).data.find(p => p.item.label.includes('pluriannuel'));
    expect(proposal.item.level).to.equal(0);
    await call('/meeting/assembly/' + assembly._id + '/agenda/create', proposal.item);
    expect((await call(url)).data.some(p => p.item.label === proposal.item.label)).to.equal(false);
    await save({ key, action: 'exclude', note: 'DTG' });
    expect((await read()).rows.find(r => r.key === key).status).to.equal('excluded');
  });
});
