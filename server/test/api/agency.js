import { expect } from 'chai';
import { createSCI, YEAR } from '../sci.js';
import { api, createUser, localDay } from '../helpers.js';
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

  it('keeps mandate date changes and rejects stale renewals and overlap', async () => {
    const change = { mandate, previous: '2099-12-31', end: '2025-12-31', label: 'Termination' };
    await post('term', change);
    expect((await call([{ kind: 'term', data: change }])).status).to.equal(400);
    const row = (await call()).data.rows.find(r => r._id === mandate);
    expect(row.amendments[0]).to.include(change);
    expect((await call(undefined, '/' + mandate + '/draft')).data).to.match(/^%PDF/);
    await post('mandate', { condo, property: row.property, contact: row.contact, date: '2026-03-01', end: '2099-12-31', label: 'M2', basisPoints: 600 });
    const renew = { mandate, previous: change.end, end: '2026-03-01', label: 'Renewal' };
    expect((await call([{ kind: 'term', data: renew }])).status).to.equal(400);
    await post('term', { ...renew, end: '2026-02-28' });
  });

  it('locks a reviewed month and rejects stale closing requests', async () => {
    const data = { mandate, date: '2024-01-01', label: 'BANK1', amount: 95000, charges: 10000 };
    await post('receipt', data);
    const close = { mandate, month: '2024-01', bank: 95000, sequence: 1 };
    expect((await call([{ kind: 'close', data: { ...close, sequence: 0 } }])).status).to.equal(400);
    await post('close', close);
    expect((await call([{ kind: 'receipt', data: { ...data, label: 'BANK2' } }])).status).to.equal(400);
    await post('receipt', { ...data, date: '2024-02-01', label: 'BANK2' });
  });

  it('prepares monthly fees including one-off services, collections and later credits', async () => {
    const fee = { mandate, date: '2024-01-02', label: 'Visite', serviceRef: 'ETAT-01', amount: 12000 };
    const attempt = data => call([{ kind: 'serviceFee', data }]);
    expect((await attempt(fee)).status).to.equal(400);
    await post('opening', { mandate, date: '2024-01-01', label: 'Opening', amount: 20000 });
    await post('serviceFee', fee);
    expect((await attempt({ ...fee, serviceRef: 'etat-01' })).status).to.equal(400);
    const { rows, movements } = (await call()).data;
    expect(rows.find(r => r._id === mandate).balance).to.include({ bank: 20000, available: 8000, fees: 12000 });
    await post('reverse', { mandate, date: '2024-02-01', original: movements[1]._id, label: 'Erreur' });
    const summary = async month => (await call(undefined, '/fees/' + month)).data[0];
    expect(await summary('2024-01')).to.include({ fees: 12000, net: null, vat: null, outstanding: 12000 });
    expect(await summary('2024-02')).to.include({ fees: -12000, outstanding: 0 });
    await post('receipt', { mandate, date: '2024-03-01', amount: 10000, charges: 0, label: 'RC1' });
    await post('collect', { mandate, date: '2024-03-02', amount: 500, label: 'CO1' });
    expect(await summary('2024-03')).to.include({ fees: 700, collected: 500, outstanding: 200 });
    expect((await call(undefined, '/fees/2024-13')).status).to.equal(400);
  });

  it('retains the cash floor and reverses the exact fee split', async () => {
    await context.db.collection('agencyrecords').updateOne({ _id: new ObjectId(mandate) }, { $set: { retention: 10000, vatRate: 2000 } });
    const date = '2024-01-01';
    await post('receipt', { mandate, date, label: 'BANK1', amount: 95000, charges: 10000 });
    const { rows, movements } = (await call()).data;
    expect(rows.find(r => r.kind === 'mandate').transferable).to.equal(79050);
    expect(movements[0]).to.include({ feeNet: 4958, feeVat: 992 });
    expect((await call(undefined, '/fees/2024-01')).data[0]).to.include({ net: 4958, vat: 992, fees: 5950 });
    expect((await call([{ kind: 'reserve', data: { mandate, amount: 89050 } }])).status).to.equal(400);
    await post('reverse', { mandate, date, original: movements[0]._id, label: 'Correction' });
    expect((await call()).data.movements[1]).to.include({ feeNet: -4958, feeVat: -992 });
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
    const request = { date: localDay(2), iban: 'FR1420041010050500013M02606', lines: [{ reservation, iban: 'FR7630006000011234567890189' }] };
    const xml = await call(request, '/transfers');
    expect(xml.status, xml.data).to.equal(200);
    expect(xml.data).to.include('pain.001.001.09').and.include('<CtrlSum>770.50</CtrlSum>').and.include('R' + reservation);
    expect((await call({ ...request, lines: [...request.lines, ...request.lines] }, '/transfers')).status).to.equal(400);
    expect((await call({ ...request, iban: 'FR00' }, '/transfers')).status).to.equal(400);
    await post('settle', { mandate, reservation, date: movements.at(-1).date, label: 'BANK3' });
    expect((await call(request, '/transfers')).status).to.equal(400);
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
    expect(card.rows[1]).to.include({ available: 0, pending: 0 });
    expect((await portal(undefined, '/' + mandate + '/2024-05')).status).to.equal(200);
    expect((await portal(undefined, '/' + mandate + '/2024-13')).status).to.equal(400);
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

  async function createLease() {
    const date = YEAR + '-01-01';
    const lease = (await c.f('POST', '/lease', { property: c.property._id, type: 'empty', startdate: date,
      tenants: [{ firstname: 'Tina', lastname: 'Tenant' }], rent: 500, charges: 50, deposit: 500 })).data._id;
    const balance = async () => (await c.f('GET', '/lease/' + lease)).data.remaining;
    return { date, lease, balance };
  }

  it('reuses the rent account to find missing monthly receipts', async () => {
    const { date, lease } = await createLease();
    const month = async () => (await call(undefined, '/month/' + condo + '/' + date.slice(0, 7))).data;
    expect((await month())[0]).to.include({ lease, mandate, remaining: 550, ready: false });
    await post('receipt', { mandate, lease, date, label: 'PAID', amount: 55000, charges: 5000 });
    expect((await month())[0]).to.include({ remaining: 0, ready: true });
  });

  it('matches an imported receipt to an existing rent without paying twice', async () => {
    const { date, lease, balance } = await createLease();
    const payment = await c.f('POST', '/operation', { category: 'rent', label: 'Rent', date, amount: 150, lease });
    const operation = payment.data._id;
    const before = await balance();
    const rents = async () => (await call(undefined, '/' + mandate + '/rents')).data;
    expect(await rents()).to.eql([{ operation, lease, date, amount: 15000 }]);
    const sheet = new FormData();
    sheet.append('condo', condo);
    sheet.append('kind', 'receipt');
    sheet.append('file', new Blob(['Mandat;Date;Référence;Montant;Charges;Bail;Opération\nM1;' + date + ';A1;150;0;' + lease + ';' + operation]), 'bank.csv');
    const [row] = (await call(sheet, '/preview')).data;
    expect(row.data).to.include({ lease, operation });
    const attempt = data => call([{ kind: 'receipt', data: { ...row.data, ...data } }]);
    expect((await attempt({ amount: 14999 })).status).to.equal(400);
    await post('receipt', row.data);
    expect(await rents()).to.eql([]);
    expect((await attempt({ label: 'A2' })).status).to.equal(400);
    expect(await balance()).to.equal(before);
    const [entry] = (await call()).data.movements;
    await post('reverse', { mandate, original: entry._id, label: 'Correction', date });
    expect(await balance()).to.equal(before);
    expect(await rents()).to.have.length(1);
  });

  it('posts and reverses a linked rent exactly once across both books', async () => {
    const { date, lease, balance } = await createLease();
    const before = await balance();
    const data = { mandate, lease, date, label: 'BANK1', amount: 12575, charges: 575 };
    const payment = { kind: 'receipt', data };
    expect((await call([{ kind: 'receipt', data: { ...data, lease: new ObjectId().toString() } }])).status).to.equal(400);
    expect((await call([payment, payment])).status).to.equal(400);
    expect(await balance()).to.equal(before);
    await post('receipt', data);
    expect((await call([payment])).status).to.equal(400);
    expect(await balance()).to.equal(before - 125.75);
    const [entry] = (await call()).data.movements;
    expect(entry.lines.fees).to.equal(-840);
    expect(entry.operation).to.match(/^[a-f0-9]{24}$/);
    for (const method of ['PUT', 'DELETE']) {
      const response = await c.f(method, '/operation/' + entry.operation, method === 'PUT' ? { amount: 100 } : undefined);
      expect(response.data.code).to.equal('operation_agency');
    }
    await post('reverse', { mandate, original: entry._id, label: 'Correction', date });
    expect(await balance()).to.equal(before);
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

  it('keeps publication explicit and selects agency credentials before global settings', async () => {
    const { modules } = await import('../../modules/index.js');
    const sent = [];
    const service = { name: 'Test', fields: [{ key: 'key', secret: true }], check: async () => ({}),
      globalAccount: () => ({ key: 'global' }), isDefault: () => true };
    const feed = { ...service, kind: 'listingfeed', id: 'testfeed', publish: (credentials, payload) => sent.push({ credentials, payload }),
      withdraw: (credentials, payload) => sent.push({ credentials, payload }) };
    const ai = { ...service, kind: 'aiprovider', id: 'testai', generate(credentials, { input }) {
      const payload = JSON.parse(input);
      expect(payload).to.eql({ title: 'Flat', rentEUR: 850, text: 'Public' });
      return payload.title + ' draft';
    } };
    modules.push(feed, ai);
    try {
      await post('listing', { condo, label: 'Flat', property: c.property._id, rent: 85000, note: 'Internal only' });
      const { rows, channels } = (await call()).data;
      const key = rows.find(r => r.kind === 'listing')._id;
      const path = '/listing/' + key;
      expect(channels.find(c => c.id === feed.id)).to.include({ global: true });
      const body = { action: 'draft', provider: ai.id, text: 'Public', global: true, test: false };
      expect((await call(body, path)).data).to.eql({ draft: 'Flat draft' });
      expect(sent).to.have.length(0);
      const url = '/hoa/' + c.hoa._id + '/office/agency/listingfeed/' + feed.id;
      expect((await api('PUT', url, { token: c.admin.token, body: { key: 'local' } })).status).to.equal(200);
      const publish = { ...body, action: 'publish', provider: feed.id };
      expect((await call(publish, path)).status).to.equal(400);
      expect((await call({ ...publish, global: false }, path)).status).to.equal(200);
      expect(sent[0].credentials.key).to.equal('local');
      expect(sent[0].payload).to.eql({ key, title: 'Flat', rent: 85000, text: 'Public' });
      expect((await call({ ...publish, global: false, action: 'withdraw' }, path)).status).to.equal(200);
      expect(sent[1].payload).to.eql({ key });
    } finally { modules.splice(modules.indexOf(feed), 2); }
  });

  it('keeps sales opt-in, records stage history and rejects conflicting viewings', async () => {
    const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    const base = { condo, contact, date: '2026-04-04', person: c.admin._id, label: 'Visit' };
    const sale = { ...base, amount: 30000000 };
    expect((await call([{ kind: 'sale', data: sale }])).status).to.equal(400);
    await post('settings', { brand: 'Agence', activities: ['management', 'letting', 'sales'] });
    await post('sale', sale);
    await post('prospect', { ...base, origin: 'Web' });
    await post('intervention', { ...base, property: c.property._id });
    await post('listing', { condo, label: 'Flat', property: c.property._id, rent: 85000 });
    const listing = (await call()).data.rows.find(r => r.kind === 'listing')._id;
    const viewing = { ...base, listing, time: '10:00' };
    await post('viewing', viewing);
    expect((await call([{ kind: 'viewing', data: viewing }])).status).to.equal(400);
    const record = (await call()).data.rows.find(r => r.kind === 'viewing')._id;
    await post('stage', { record, previous: 'scheduled', stage: 'cancelled' });
    await post('viewing', viewing);
    await post('settings', { brand: 'Agence', activities: ['management', 'letting'] });
    const { rows, stages } = (await call()).data;
    expect(rows.find(r => r._id === record).transitions[0]).to.include({ from: 'scheduled', to: 'cancelled' });
    expect(stages).not.to.have.property('sale');
    expect(rows.some(r => r.kind === 'sale')).to.equal(false);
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
