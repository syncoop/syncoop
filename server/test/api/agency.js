import { expect } from 'chai';
import { createSCI, YEAR } from '../sci.js';
import { api, createUser } from '../helpers.js';
import { tools } from '../../services/assistant/tools.js';
import { context } from '../setup.js';
import { ObjectId } from 'mongodb';

describe('Agency', () => {
  let c, call, post, condo, mandate;
  beforeEach(async () => {
    c = await createSCI();
    condo = c.condo._id;
    const base = '/hoa/' + c.hoa._id;
    const token = c.admin.token;
    expect((await api('POST', base + '/properties', { token, body: { name: 'Agency', profile: 'professional', siren: '732829320' } })).status).to.equal(200);
    call = (body, path = '', actor = token) => api(body ? 'POST' : 'GET', base + '/office/agency' + path, { token: actor, body });
    post = async (kind, data) => {
      const res = await call([{ kind, data }]);
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
    };
    await post('settings', { brand: 'Agence', activities: ['management', 'letting'] });
    await post('contact', { condo, label: 'Client', email: 'client@example.org' });
    const contact = (await call()).data.rows[0]._id;
    await post('mandate', { condo, property: c.property._id, contact, label: 'M1', date: '2020-01-01', end: '2099-12-31', basisPoints: 700 });
    mandate = (await call()).data.rows.find(r => r.kind === 'mandate')._id;
  });

  it('bills a managed property once and only during the mandate', async () => {
    const { default: config } = await import('../../config.js');
    const { default: container } = await import('../../container.js');
    const before = config.plan;
    try {
      config.plan = { pro: { name: 'Pro', price: 100, extras: { rental: 2, management: 15, letting: 5, syndic: 30 } }, vat: 20 };
      const quote = () => container.get('plan').getQuote({ type: 'hoa', professional: true, _id: new ObjectId(c.hoa._id) });
      expect(await quote()).to.include({ price: 122, total: 146.4 });
      await context.db.collection('agencyrecords').updateOne({ _id: new ObjectId(mandate) }, { $set: { end: '2021-01-01' } });
      expect((await quote()).price).to.equal(120);
    } finally { config.plan = before; }
  });

  it('reserves once, records only confirmed payments and exposes restricted MCP totals', async () => {
    await post('receipt', { mandate, date: '2024-01-01', amount: 95000, charges: 10000, label: 'BANK1' });
    await post('expense', { mandate, date: '2024-01-02', amount: 12000, label: 'BANK2' });
    const batch = [{ kind: 'reserve', data: { mandate, amount: 77050 } }];
    const results = await Promise.all([call(batch), call(batch)]);
    expect(results.filter(r => r.status === 200)).to.have.length(1);
    const { rows, movements } = (await call()).data;
    expect(rows.find(r => r.kind === 'mandate').balance).to.eql({ bank: 83000, pending: 77050, available: 0, fees: 5950, collected: 0, margin: 5950 });
    const reservation = movements.at(-1)._id;
    await post('settle', { mandate, reservation, date: movements.at(-1).date, label: 'BANK3' });
    const output = await tools.find(t => t.name === 'agency_summary').run({}, { get: async path => (await api('GET', path, { token: c.admin.token })).data });
    expect(output[0].mandates[0]).to.include({ pending: 0, bank: 5950 });
    expect(JSON.stringify(output)).not.to.include('client@example.org');
    const collect = { mandate, date: movements.at(-1).date, amount: 5950, label: 'BANK4' };
    expect((await call([{ kind: 'collect', data: { ...collect, amount: 5951 } }])).status).to.equal(400);
    await post('collect', collect);
    expect((await call()).data.rows.find(r => r.kind === 'mandate').balance).to.include({ bank: 0, collected: 5950, fees: 5950 });
    const payment = (await call()).data.movements.find(e => e.kind === 'settle');
    await post('reverse', { mandate, date: payment.date, original: payment._id, label: 'Rejected' });
    expect((await call()).data.rows.find(r => r.kind === 'mandate').balance).to.include({ bank: 77050, available: 77050, pending: 0 });
    expect((await call([{ kind: 'settle', data: { mandate, date: payment.date, reservation, label: 'BANK5' } }])).status).to.equal(400);
    expect((await call(undefined, '/' + mandate + '/report')).status).to.equal(200);
  });

  it('binds one portal contact, limits reports, receives replies and revokes access', async () => {
    const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    const portal = (body, path = '') => api(body ? 'POST' : 'GET', '/agency-portal' + path, { token: c.associate.token, body });
    const invitation = await call({ contact }, '/invite');
    expect(invitation.status).to.equal(200);
    expect((await portal(invitation.data)).status).to.equal(200);
    expect((await portal(invitation.data)).status).to.be.within(400, 499);
    expect((await portal({ contact, label: 'Subject', note: 'Question' })).status).to.equal(200);
    const card = (await portal()).data[0];
    expect(card.rows.map(r => r.kind)).to.eql(['message', 'mandate']);
    expect(card.rows[1]).not.to.have.property('actor');
    expect((await portal(undefined, '/' + mandate)).status).to.equal(200);
    const entities = context.db.collection('condominiums');
    await entities.updateOne({ _id: new ObjectId(condo) }, { $set: { archived: new Date() } });
    expect((await portal()).data).to.eql([]);
    await entities.updateOne({ _id: new ObjectId(condo) }, { $unset: { archived: '' } });
    await call({ contact, revoke: true }, '/invite');
    expect((await portal()).data).to.eql([]);
    expect((await portal(undefined, '/' + mandate)).status).to.be.within(400, 499);
  });

  it('limits each manager to assigned entities, including the report route', async () => {
    const manager = await createUser();
    const token = c.admin.token;
    const root = '/hoa/' + c.hoa._id;
    await api('POST', root + '/manager', { token, body: { email: manager.email } });
    const set = entities => api('PUT', root + '/office/portfolio', { token, body: { user: manager._id, job: 'standard', all: false, entities, cover: [] } });
    await set([]);
    const task = { kind: 'task', data: { condo, label: 'Call', person: manager._id, date: '2026-02-01' } };
    expect((await call([task])).status).to.equal(400);
    expect((await call(undefined, '', manager.token)).data.rows).to.eql([]);
    expect((await call(undefined, '/' + mandate + '/report', manager.token)).status).to.equal(400);
    await set([condo]);
    expect((await call(undefined, '', manager.token)).data.rows).to.have.length(2);
    expect((await call([{ kind: 'receipt', data: { mandate, amount: 10, charges: 0, label: 'X', date: '2024-01-01' } }], '', manager.token)).status).to.equal(400);
    await post('task', { condo, label: 'Call', person: manager._id, date: '2026-02-01', time: '10:00' });
  });

  it('uses the existing rental balance only after an explicit lease grant', async () => {
    const tenants = [{ firstname: 'Tina', lastname: 'Tenant', email: 'tenant@example.org' }];
    const lease = (await c.f('POST', '/lease', { property: c.property._id, type: 'empty', tenants, startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 500 })).data;
    const wrong = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    expect((await call([{ kind: 'tenant', data: { condo, contact: wrong, lease: lease._id } }])).status).to.equal(400);
    await post('contact', { condo, label: 'Tenant', email: tenants[0].email });
    const contact = (await call()).data.rows.find(r => r.label === 'Tenant')._id;
    await post('tenant', { condo, contact, lease: lease._id });
    const token = c.associate.token;
    const path = '/agency-portal';
    await api('POST', path, { token, body: (await call({ contact }, '/invite')).data });
    const { rows } = (await api('GET', path, { token })).data[0];
    expect(rows).to.have.length(1);
    expect(rows[0]).to.include({ kind: 'tenant', remaining: (await c.f('GET', '/lease/' + lease._id)).data.remaining });
  });

  it('previews spreadsheet contacts and tracks candidates without duplicating properties', async () => {
    const sheet = new FormData();
    sheet.append('condo', condo);
    sheet.append('file', new Blob(['Nom;Email\nAnother;a@example.org\nOther;client@example.org']), 'clients.csv');
    const preview = await call(sheet, '/preview');
    expect(preview.status, JSON.stringify(preview.data)).to.equal(200);
    expect(preview.data[1].error).to.equal('Doublon');
    await post('contact', preview.data[0].data);
    await post('listing', { condo, label: 'Flat', property: c.property._id, rent: 85000 });
    const { rows } = (await call()).data;
    const listing = rows.find(r => r.kind === 'listing')._id;
    const contact = rows.find(r => r.label === 'Another')._id;
    await post('candidate', { listing, contact, date: '2025-01-02' });
    const record = (await call()).data.rows.find(r => r.kind === 'candidate')._id;
    await post('stage', { record, previous: 'new', stage: 'visit' });
    expect((await call()).data.rows.find(r => r._id === record).stage).to.equal('visit');
    expect((await call(undefined, '/candidate/' + record)).status).to.equal(400);
    await post('stage', { record, previous: 'visit', stage: 'accepted' });
    const draft = (await call(undefined, '/candidate/' + record)).data;
    expect(draft).to.include({ condo, rent: 850, property: c.property._id });
    expect(draft.tenants[0].email).to.equal('a@example.org');
  });

  it('previews receipts, supports opening balances and blocks unbalanced or stale batches', async () => {
    const sheet = new FormData();
    sheet.append('condo', condo);
    sheet.append('kind', 'receipt');
    sheet.append('file', new Blob(['Mandat;Date;Référence;Montant;Charges\nM1;2024-02-01;A1;950,05;100\nM1;2024-02-02;A2;1,005;0']), 'bank.csv');
    const preview = await call(sheet, '/preview');
    expect(preview.status, JSON.stringify(preview.data)).to.equal(200);
    expect(preview.data[0].data).to.include({ mandate, amount: 95005, charges: 10000 });
    expect(preview.data[1].error).not.to.equal('');
    await post('opening', { mandate, date: '2024-01-01', label: 'Previous account', amount: 10000 });
    await post('receipt', preview.data[0].data);
    const before = (await call()).data.movements;
    expect(before[1].lines.fees).to.equal(-5950);
    const batch = [1000, 999999].map((amount, i) => ({ kind: 'expense', data: { mandate, date: '2024-02-02', amount, label: 'B' + i } }));
    expect((await call(batch)).status).to.equal(400);
    expect((await call()).data.movements).to.eql(before);
    expect((await call(undefined, '/' + mandate + '/report/2024-02')).status).to.equal(200);
    expect((await call(undefined, '/' + mandate + '/report/2024-13')).status).to.equal(400);
    await api('DELETE', c.base, { token: c.admin.token });
    const saved = await context.db.collection('condominiums').findOne({ _id: new ObjectId(condo) });
    expect(saved.archived).to.be.instanceOf(Date);
    expect(await context.db.collection('agencyjournal').countDocuments({ condo: saved._id })).to.equal(2);
  });

  it('rejects a different user, invalid dates, double use and partial batches', async () => {
    expect((await call(undefined, '', c.associate.token)).status).to.equal(401);
    const data = { mandate, date: '2024-02-29', amount: 101, charges: 0, label: 'Bank' };
    const action = { kind: 'receipt', data };
    expect((await call([action, action])).status).to.be.within(400, 499);
    expect((await call()).data.movements).to.eql([]);
    expect((await call([{ kind: 'receipt', data: { ...data, date: '2024-02-30' } }])).status).to.be.within(400, 499);
    await post('receipt', data);
    const original = (await call()).data.movements[0]._id;
    await post('reverse', { mandate, original, label: 'Correction', date: data.date });
    expect((await call()).data.rows.find(r => r.kind === 'mandate').balance.bank).to.equal(0);
  });
});
