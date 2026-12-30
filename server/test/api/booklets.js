import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { PDFDocument } from '@cantoo/pdf-lib';
import { api, createCondominium, createUser } from '../helpers.js';
import { createSCI, YEAR } from '../sci.js';
import { context } from '../setup.js';

describe('Welcome booklets and condominium reports', () => {
  let home, owner, person;
  const send = (c, action, body = {}, token = c.admin.token) => api('POST', c.base + '/booklets/' + action, { token, body });
  const preview = async (c, body) => {
    const response = await fetch(context.baseUrl + c.base + '/booklets/preview', {
      method: 'POST', headers: { Authorization: 'Bearer ' + c.admin.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    expect(response.status).to.equal(200);
    expect(response.headers.get('cache-control')).to.include('no-store');
    return PDFDocument.load(await response.arrayBuffer());
  };
  before(async () => {
    home = await createCondominium();
    owner = await createUser();
    await api('POST', home.base + '/estate/' + home.estates[0]._id + '/owner', { token: home.admin.token, body: { type: 'user', user: { email: owner.email } } });
    person = (await send(home, 'options')).data.people[0].key;
  });

  it('Restricts generation and appends only selected shared PDF uploads', async () => {
    expect((await send(home, 'options', {}, owner.token)).status).to.equal(401);
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const form = new FormData();
    form.append('name', 'Annex');
    form.append('category', 'misc');
    form.append('file', new Blob([await pdf.save()], { type: 'application/pdf' }), 'annex.pdf');
    const doc = (await api('POST', home.base + '/document/upload', { token: home.admin.token, body: form })).data;
    const body = { kind: 'welcome', person, attachments: [doc._id] };
    expect((await preview(home, body)).getPageCount()).to.equal(2);
    const saved = await send(home, 'document', body);
    expect(saved.status).to.equal(200);
    const id = saved.data.document;
    expect((await api('GET', home.base + '/document/' + id, { token: owner.token })).status).to.equal(404);
    expect((await api('GET', home.base + '/mail/document/' + id, { token: home.admin.token })).data.selected).to.deep.equal([person]);
    expect((await send(home, 'preview', { ...body, attachments: [id] })).status).to.equal(400);
    expect((await send(home, 'preview', { ...body, person: 'unknown' })).status).to.equal(400);
  });

  it('Separates internal and public content, including when there are no closed years', async () => {
    const condo = new ObjectId(home.condo._id);
    await context.db.collection('logentries').insertOne({ condo, type: 'works', title: 'Private work label', date: new Date() });
    const { default: container } = await import('../../container.js');
    const { buildingReport } = await import('../../services/buildingReport.js');
    const entity = await container.get('condominium').getById(condo);
    for (const kind of ['internal', 'public']) {
      const pages = await buildingReport(container, entity, kind === 'internal', { t: (fr, en) => en, money: String, date: String });
      expect(JSON.stringify(pages).includes('Private work label')).to.equal(kind === 'internal');
      expect((await preview(home, { kind })).getPageCount()).to.equal(kind === 'internal' ? 4 : 2);
    }
    expect((await send(home, 'preview', { kind: 'public', person })).status).to.equal(400);
  });

  it('Uses the last three closed periods, ignoring draft and earlier spending', async () => {
    const c = await createCondominium();
    const condo = new ObjectId(c.condo._id);
    const db = context.db;
    const number = await db.collection('accountingnumbers').findOne({ region: 'fr', code: '601', condo: { $exists: false } });
    for (let year = 2020; year <= 2023; year++) {
      const { insertedId: exercise } = await db.collection('accountingexercices').insertOne({
        condo, state: 'closed', fromdate: new Date(year + '-01-01'), todate: new Date(year + '-12-31')
      });
      for (const state of ['confirmed', 'draft']) await db.collection('accountingentries').insertOne({
        condo, exercise, state, type: 'expense', splits: [{ accountnumber: number._id, debit: year }]
      });
    }
    const { default: container } = await import('../../container.js');
    const { buildingReport } = await import('../../services/buildingReport.js');
    const entity = await container.get('condominium').getById(condo);
    const pages = await buildingReport(container, entity, false, { t: (fr, en) => en, money: String, date: d => d && new Date(d).getUTCFullYear() });
    expect(pages[1].sections[1].rows).to.deep.equal([[2023, '2023 / 0'], [2022, '2022 / 0'], [2021, '2021 / 0']]);
  });

  for (const regime of ['ir', 'bic']) {
    it('Uses the correct recipients for ' + regime, async () => {
      const c = await createSCI({ regime });
      const lease = await c.f('POST', '/lease', { property: c.property._id, type: regime === 'bic' ? 'furnished' : 'empty',
        tenants: [{ firstname: 'Tina', lastname: 'Tenant' }], startdate: YEAR + '-01-01', rent: 500, charges: 40, deposit: 500 });
      expect(lease.status).to.equal(200);
      const { people } = (await send(c, 'options')).data;
      const tenant = people.find(p => p.group === 'tenant');
      expect(tenant.lease).to.equal(lease.data._id);
      expect(tenant.property).to.equal('Flat');
      await preview(c, { kind: 'welcome', person: tenant.key });
      const associate = people.find(p => p.group === 'associate');
      if (regime === 'ir') await preview(c, { kind: 'welcome', person: associate.key });
      else expect(associate).to.equal(undefined);
      expect((await send(c, 'preview', { kind: 'public' })).status).to.equal(400);
      expect((await send(c, 'preview', { kind: 'welcome', person })).status).to.equal(400);
    });
  }
});
