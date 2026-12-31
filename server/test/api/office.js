import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { expect } from 'chai';
import { api, createCondominium, createUser } from '../helpers.js';

describe('Professional office', () => {
  let c, root, call, mandate;
  beforeEach(async () => {
    c = await createCondominium();
    root = '/hoa/' + c.hoa._id;
    call = (path = '', body, token = c.admin.token) => api(!body ? 'GET' : path === '/portfolio' ? 'PUT' : 'POST', root + '/office' + path, { token, body });
    expect((await call()).status).to.equal(403);
    expect((await api('POST', root + '/properties', { token: c.admin.token, body: { name: 'Agency', profile: 'professional', siren: '732829320' } })).status).to.equal(200);
    mandate = { kind: 'mandate', condo: c.condo._id, title: 'Mandate', date: '2025-01-01', end: '2025-12-31', annual: 1000, rate: 20, interval: 3, visits: 4 };
  });

  it('groups selected lots by building and refuses lots outside the portfolio', async () => {
    const lots = c.estates.map(e => e._id);
    const body = { lots, title: 'Water', date: '2026-12-31' };
    const other = await createCondominium();
    expect((await call('/batch', { ...body, lots: [...lots, other.estates[0]._id] })).status).to.equal(400);
    expect((await call('/batch', { ...body, lots: undefined, buildings: [mandate.condo, other.condo._id] })).status).to.equal(400);
    expect((await call()).data.items).to.eql([]);
    expect((await call('/batch', body)).data).to.eql({ saved: 1 });
    const [visit] = (await call()).data.items;
    expect(visit).to.include({ kind: 'visit', done: false, condo: mandate.condo });
    expect(visit.notes).to.include('1, 2');
  });

  it('previews mandates and rolls back a conflicting batch without approving fees', async () => {
    const file = new FormData();
    const row = mandate.condo + ';Contract;2025-01-01;2025-12-31;1200,50;20;3;2';
    file.append('file', new Blob(['Structure;Mandat;Début;Fin;Forfait;TVA;Mois;Visites\n' + row + '\n' + row + '\nUnknown;Other']), 'office.csv');
    const preview = await call('/preview', file);
    expect(preview.status, JSON.stringify(preview.data)).to.equal(200);
    const [first, duplicate, unknown] = preview.data;
    expect(first.data.annual).to.equal(1200.5);
    expect(duplicate.error).to.equal('overlap');
    expect(unknown.error).to.equal('structure');
    expect((await call('/batch', { rows: [first.data, mandate] })).status).to.equal(400);
    expect((await call()).data.items).to.eql([]);
    expect((await call('/batch', { rows: [first.data] })).status).to.equal(200);
    expect((await call()).data.fees.every(f => !f.approved)).to.equal(true);
  });

  it('checks scope, versions and specialist assignments, including the MCP summary', async () => {
    const { tools } = await import('../../services/assistant/tools.js');
    const user = await createUser();
    await api('POST', root + '/manager', { token: c.admin.token, body: { email: user.email } });
    const profile = { user: user._id, job: 'standard', all: false, entities: [], cover: [] };
    const summary = () => tools.find(t => t.name === 'agency_summary').run({}, { get: async path => (await api('GET', path, { token: user.token })).data });
    const { data: { _id } } = await call('/record', { ...mandate, termination: '2025-10-01', notes: 'private' });
    const body = { person: user._id, rows: [{ _id, version: 1 }] };
    await call('/portfolio', profile);
    expect((await call('/batch', body)).status).to.equal(400);
    expect((await summary())[0]).not.to.have.property('syndic');
    await call('/portfolio', { ...profile, all: true, job: 'technical' });
    expect(await summary()).to.eql([]);
    expect((await call('/batch', body)).status).to.equal(400);
    await call('/portfolio', { ...profile, all: true });
    expect((await summary())[0].syndic).to.eql([{ _id, end: '2025-10-01' }]);
    expect((await call('/batch', body)).status).to.equal(200);
    expect((await call('/batch', body)).status).to.equal(400);
    const view = (await call('', undefined, user.token)).data;
    expect(view.plan).to.equal(undefined);
    expect(view.items[0]).to.include({ version: 2, person: user._id });
  });

  it('reports the building figures and limits them to managers and accountants', async () => {
    const user = await createUser();
    const token = c.admin.token;
    const get = token => api('GET', c.base + '/indicators', { token });
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: user.email } } });
    expect((await get(user.token)).status).to.equal(401);
    await api('POST', root + '/manager', { token, body: { email: user.email, role: 'accountant' } });
    expect((await get(user.token)).status).to.equal(200);
    await call('/portfolio', { user: user._id, job: 'standard', all: false, entities: [], cover: [] });
    expect((await get(user.token)).status).to.equal(401);
    const condo = new ObjectId(c.condo._id);
    const now = new Date();
    const ago = new Date(now.getTime() - 3 * 86400000);
    await context.db.collection('matters').insertOne({ condo, type: 'incident', state: 'done', num: 1, events: [{ date: ago }, { state: 'done', date: now }] });
    await context.db.collection('contracts').insertOne({ condo, label: 'Lift', enddate: new Date(now.getTime() + 10 * 86400000) });
    await context.db.collection('expenseReviews').insertOne({ condo, state: 'pending' });
    await api('POST', c.base + '/properties', { token, body: { name: 'Building', invoiceReviews: true } });
    await context.db.collection('votedbudgets').insertOne({ condo, year: new Date((await api('GET', c.base + '/accounting/exercise/current', { token })).data.todate).getUTCFullYear(), lines: [{ amount: 400 }] });
    const res = await get(token);
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    expect(res.data).to.include({ lots: c.estates.length, resolved: 1, days: 3, reviews: 1, budget: 400, spent: 0, arrears: 0 });
    expect(res.data.deadlines.map(d => d.label)).to.eql(['Lift']);
  });

  it('limits the building view to its own visits across management profiles', async () => {
    const visit = { kind: 'visit', condo: mandate.condo, date: '2025-04-01', title: 'Inspection', done: false };
    const path = root + '/visits/' + mandate.condo;
    const token = c.admin.token;
    const saved = await call('/record', mandate);
    for (const profile of ['volunteer', 'cooperative']) {
      expect((await api('POST', root + '/properties', { token, body: { name: 'Syndicat', profile } })).status).to.equal(200);
      expect((await call()).status).to.equal(403);
      expect((await api('POST', path + '/record', { token, body: visit })).status).to.equal(200);
      expect((await api('POST', path + '/record', { token, body: mandate })).status).to.equal(400);
      expect((await api('GET', path + '/record/' + saved.data._id, { token })).status).to.equal(400);
      const { data } = await api('GET', path, { token });
      expect(data.types).to.eql(['visit']);
      expect(data.items.map(i => i.title)).to.eql(Array(data.items.length).fill('Inspection'));
      expect(data.items.length).to.equal(profile === 'volunteer' ? 1 : 2);
    }
    const other = await createCondominium();
    expect((await api('GET', root + '/visits/' + other.condo._id, { token })).status).to.equal(403);
    expect((await api('GET', path, { token: other.admin.token })).status).to.equal(401);
  });

  it('prepares exact instalments, checks dates and versions, and keeps history', async () => {
    const saved = await call('/record', mandate);
    expect(saved.status, JSON.stringify(saved.data)).to.equal(200);
    expect((await call('/record', mandate)).status).to.equal(400);
    const update = { ...mandate, _id: saved.data._id, version: 1, revision: '2025-07-01', revised: 1200, termination: '2025-11-15' };
    expect((await call('/record', update)).status).to.equal(200);
    expect((await call('/record', update)).status).to.equal(400);
    expect((await call('/record/' + saved.data._id)).data).to.have.length(2);
    expect((await call()).data.fees.map(row => row.amount)).to.eql([250, 250, 300, 150]);
    const { schedule } = await import('../../services/office.js');
    expect(schedule({ ...mandate, interval: 1 }).reduce((sum, row) => sum + Math.round(row.amount * 100), 0)).to.equal(100000);
    const extra = { kind: 'extra', condo: mandate.condo, mandate: update._id, title: 'Works', amount: 40, rate: 20, date: '2025-10-01' };
    expect((await call('/record', extra)).status).to.equal(200);
    expect((await call('/record', { ...extra, date: '2025-12-01' })).status).to.equal(400);
  });

  it('previews, archives and encloses the proposed French contract without approving a fee', async () => {
    const token = c.admin.token;
    const { data: m } = await call('/record', mandate);
    const path = '/record/' + m._id;
    const { fields, numeric } = (await call(path + '/contract')).data;
    const values = Object.fromEntries(Object.keys(Object.assign({}, ...Object.values(fields))).map(key => [key, numeric.includes(key) ? 10 : 'Test']));
    values.meeting = '2024-12-20';
    const send = body => call(path + '/contract', { version: 1, values, ...body });
    expect((await send({ values: { ...values, fee_statement: 400 } })).status).to.equal(400);
    const draft = await send();
    expect(draft.status, JSON.stringify(draft.data).slice(0, 100)).to.equal(200);
    expect(Buffer.from(draft.data.pdf, 'base64').subarray(0, 5).toString()).to.equal('%PDF-');
    const preview = draft.data.preview;
    expect((await send({ preview, values: { ...values, agent: 'Changed' } })).status).to.equal(400);
    const result = await send({ preview });
    expect(result.status, JSON.stringify(result.data)).to.equal(200);
    const doc = result.data._id;
    expect((await send({ preview })).status).to.equal(400);
    expect((await call('/record', { ...mandate, _id: m._id, version: 1, documents: [doc], prior: 'AG' })).status).to.equal(400);
    const meetingBase = c.base + '/meeting/assembly';
    const { data: meeting } = await api('POST', meetingBase, { token, body: { label: 'AG', type: 'ordinary', date: new Date(Date.now() + 40 * 86400000).toISOString() } });
    await call(path + '/agenda', { assembly: meeting._id, version: 1 });
    const list = await api('GET', meetingBase + '/' + meeting._id + '/contracts', { token });
    expect(list.data.map(x => x._id)).to.eql([doc]);
    expect((await call()).data.fees[0].approved).to.equal(false);
    const snapshot = await context.db.collection('syndiccontracts').findOne({ _id: new ObjectId(doc) });
    expect(snapshot.text).to.include('1200,00 € TTC').and.not.include('{{');
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const upload = new FormData();
    upload.append('version', '2');
    upload.append('source', doc);
    upload.append('file', new Blob([await pdf.save()], { type: 'application/pdf' }), 'signed.pdf');
    const signed = await call(path + '/signed', upload);
    expect(signed.status, JSON.stringify(signed.data)).to.equal(200);
    expect((await call(path + '/signed', upload)).status).to.equal(400);
    expect((await call(path + '/contract')).data.history).to.have.length(2);
    expect((await send()).status).to.equal(400);
  });

  it('links the actual vote of a closed meeting to the proposed fee', async () => {
    const { data: meeting } = await api('POST', c.base + '/meeting/assembly', { token: c.admin.token, body: { label: 'AG', type: 'ordinary', date: new Date(Date.now() + 40 * 86400000).toISOString() } });
    const { data: m } = await call('/record', mandate);
    const send = () => call('/record/' + m._id + '/agenda', { assembly: meeting._id, version: 1 });
    const proposal = await send();
    expect(proposal.status, JSON.stringify(proposal.data)).to.equal(200);
    expect(proposal.data.description).to.include('1200,00 € TTC');
    expect((await send()).status).to.equal(400);
    expect((await call()).data.fees[0].approved).to.equal(false);
    const vote = choice => context.db.collection('assemblies').updateOne({ _id: new ObjectId(meeting._id) }, { $set: { state: 'closed', totalweight: 100, participants: [{ owner: new ObjectId(), estates: [], fraction: 100, weight: 100, code: 'x', attend: true, votes: { [proposal.data.item]: choice } }] } });
    await vote('refused');
    expect((await call()).data.fees[0].approved).to.equal(false);
    await vote('voted');
    expect((await call()).data.fees[0].approved).to.equal(true);
    const person = (await call()).data.members.find(member => member.owner).id;
    expect((await call('/batch', { person, rows: [{ _id: m._id, version: 2 }] })).status).to.equal(200);
    const history = (await call('/record/' + m._id)).data;
    expect(history.at(-1).data).to.include({ person, annual: mandate.annual, title: mandate.title });
    expect((await call()).data.fees[0].approved).to.equal(true);
    expect((await call('/record', { ...mandate, _id: m._id, version: 3, annual: 1300 })).status).to.equal(200);
    expect((await call()).data.fees[0].approved).to.equal(false);
  });

  it('keeps internal case files separate and shares a visit only with selected co-owners', async () => {
    const owner = await createUser();
    const other = await createUser();
    for (const [i, user] of [owner, other].entries()) {
      await api('POST', c.base + '/estate/' + c.estates[i]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: user.email } } });
    }
    const base = { condo: mandate.condo, date: mandate.date, title: 'Reception', notes: 'Internal only' };
    const visit = await call('/record', { ...base, kind: 'visit', done: true, checks: [{ label: 'Door', ok: false }] });
    const path = '/record/' + visit.data._id;
    const link = { readers: [owner._id], version: 1 };
    expect((await call(path + '/report')).data.slice(0, 4)).to.equal('%PDF');
    expect((await call(path + '/share', { ...link, readers: [] })).status).to.equal(400);
    const sent = await call(path + '/share', link);
    expect(sent.status, JSON.stringify(sent.data)).to.equal(200);
    expect((await call(path + '/share', link)).status).to.equal(400);
    const available = async token => (await api('GET', c.base + '/document', { token })).data.some(d => d._id === sent.data._id);
    expect(await available(owner.token)).to.equal(true);
    expect(await available(other.token)).to.equal(false);
    const dispute = await call('/record', { ...base, kind: 'dispute', stage: 'open', costs: 10, amount: 150 });
    const url = '/record/' + dispute.data._id;
    const body = new FormData();
    body.append('file', new Blob(['%PDF-1.4']), 'reference.pdf');
    expect((await call(url + '/files', body)).status).to.equal(200);
    expect((await call(url + '/report')).data.slice(0, 4)).to.equal('%PDF');
    expect((await call(url + '/share', link)).status).to.equal(400);
    expect((await call(url + '/report', undefined, owner.token)).status).to.equal(401);
  });

  it('limits lists, direct access, replacements, search and specialist duties', async () => {
    const user = await createUser();
    const token = user.token;
    await api('POST', root + '/manager', { token: c.admin.token, body: { email: user.email } });
    const profile = { user: user._id, job: 'standard', all: false, entities: [], cover: [] };
    const search = () => call('/search', { query: 'condominium' }, token);
    expect((await search()).data.count).to.equal(1);
    expect((await call('/portfolio', profile, token)).status).to.equal(401);
    expect((await call('/portfolio', profile)).status).to.equal(200);
    expect((await search()).data.count).to.equal(0);
    for (const path of ['/overview', '/condominiums']) expect((await api('GET', root + path, { token })).data).to.eql([]);
    const direct = () => api('GET', c.base + '/properties', { token });
    expect((await direct()).status).to.equal(401);
    await call('/portfolio', { ...profile, cover: [mandate.condo], from: '2020-01-01', until: '2099-12-31' });
    expect((await direct()).status).to.equal(200);
    await call('/portfolio', { ...profile, job: 'technical', entities: [mandate.condo] });
    expect((await call('/navigation', undefined, token)).data).to.eql({ full: false, owner: false, types: ['visit'] });
    expect((await direct()).status).to.equal(401);
    expect((await call('/record', mandate, token)).status).to.equal(400);
    const visit = { kind: 'visit', condo: mandate.condo, date: '2025-04-01', title: 'Inspection', done: true, checks: [{ label: 'Roof', ok: false }] };
    const saved = await call('/record', visit, token);
    expect(saved.status, JSON.stringify(saved.data)).to.equal(200);
    const url = '/record/' + saved.data._id + '/incident';
    expect((await call(url, {}, token)).status).to.equal(200);
    expect((await call(url, {}, token)).status).to.equal(400);
    const dispute = { kind: 'dispute', condo: mandate.condo, date: visit.date, title: 'Case', stage: 'open', amount: 500, costs: 25, payments: [{ date: visit.date, amount: 50, paid: true }] };
    const record = await call('/record', dispute);
    expect(record.status).to.equal(200);
    expect((await call('/record/' + record.data._id, undefined, token)).status).to.equal(400);
    expect((await call('', undefined, token)).data.items).to.have.length(1);
  });
});
