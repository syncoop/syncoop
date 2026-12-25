import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';
import { context } from '../setup.js';

const DAY = 86400000;
const tenants = [{ firstname: 'Tom', lastname: 'Tenant', email: 'tom@example.com' }];

describe('What must not go wrong with the money', () => {
  let container;
  before(async () => {
    ({ default: container } = await import('../../container.js'));
  });

  describe('in a condominium', () => {
    let c, books;
    const createBudget = async (type, amount) => (await books.call('POST', '/budget', { label: type, type, amount, division: { type: 'fraction' } })).data;
    const raise = async (budget) => (await books.call('POST', '/fundraising', { label: 'Call', budgets: [budget._id], splits: 1 })).data;
    const publish = ({ _id }) => books.call('PUT', '/fundraising/' + _id + '/state', { state: 'published' });
    const confirm = async () => {
      for (const { _id } of (await books.getEntries()).filter(({ type, state }) => type === 'fundraising' && state === 'draft')) {
        await books.call('PUT', '/accounting/entry/' + _id + '/state', { state: 'confirmed' });
      }
    };
    beforeEach(async () => {
      c = await createCondominium();
      books = getBooks(c);
    });

    it('Should not give back a canceled call at the closing', async () => {
      expect((await publish(await raise(await createBudget('regular', 1000)))).status).to.equal(200);
      await confirm();
      expect(await books.getBalances()).to.eql({ 701: 1000, '450-1': -600, '450-2': -400 });
      const first = (await books.getEntries()).find(({ type, state, splits }) => type === 'fundraising' && state === 'confirmed' && splits[0].debit === 600);
      expect((await books.call('DELETE', '/accounting/entry/' + first._id)).status).to.equal(200);
      await books.age();
      const year = await books.getExercise();
      const { status, data } = await books.call('PUT', '/accounting/exercise/' + year._id + '/state', { state: 'closed' });
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(await books.getBalances(year._id)).to.eql({});
    });

    it('Should not call the owners for finished works', async () => {
      const works = await createBudget('exceptional', 1000);
      await publish(await raise(works));
      await confirm();
      const draft = await raise(works);
      const finished = await books.call('PUT', '/budget/' + works._id + '/finish');
      expect(finished.status, JSON.stringify(finished.data)).to.equal(200);
      expectCode(await publish(draft), 'works_finished');
    });

    it('Should keep the dates of the owners in order', async () => {
      const change = async (date) => books.call('POST', '/estate/' + c.estates[0]._id + '/owner', { type: 'user', user: { email: (await createUser()).email }, ...(date && { date }) });
      const day = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
      expect((await change(day(-10))).status).to.equal(200);
      expectCode(await change(day(-20)), 'owner_date');
      expect((await change(day(-10))).status).to.equal(200);
      expect((await change()).status).to.equal(200);
      const { owners } = await context.db.collection('estates').findOne({ _id: new ObjectId(c.estates[0]._id) });
      owners.filter(({ toDate }) => toDate).forEach(({ fromDate, toDate }) => expect(toDate >= fromDate).to.equal(true));
      expect(owners.length).to.equal(3);
    });

    it('Should continue to check the plan of an organisation, and forget its letter providers', async () => {
      const payments = context.db.collection('onlinepayments');
      const hoa = (await api('POST', '/hoa', { token: c.admin.token, body: { name: 'Empty', address: { street: '1 rue du Test', city: 'Strasbourg', postalcode: '67000', country: 'FR' }, processing: (await import('../helpers.js')).config.legal.processing } })).data;
      const { insertedId } = await payments.insertOne({ condo: new ObjectId(hoa._id), kind: 'plan', target: new ObjectId(), provider: 'stripe', reference: 'cs_x', state: 'pending', amount: 1, created: new Date(Date.now() - DAY), checked: new Date(0) });
      const service = container.get('payment');
      const checked = [];
      service.refresh = async ({ _id }) => checked.push(_id.toString());
      await service.runOften();
      delete service.refresh;
      expect(checked).to.include(insertedId.toString());
      expect((await payments.findOne({ _id: insertedId })).state).to.equal('pending');
      await payments.deleteOne({ _id: insertedId });

      const connections = context.db.collection('mailconnections');
      await connections.insertOne({ hoa: new ObjectId(hoa._id), provider: 'ar24', credentials: 'x' });
      expect((await api('DELETE', '/hoa/' + hoa._id, { token: c.admin.token })).status).to.equal(200);
      expect(await connections.countDocuments({ hoa: new ObjectId(hoa._id) })).to.equal(0);
    });
  });

  describe('in an SCI', () => {
    let documents, generatePDF, contact;
    before(async () => {
      documents = container.get('document');
      contact = container.get('externalcontact');
      generatePDF = documents.generatePDF;
      documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
    });
    after(() => {
      documents.generatePDF = generatePDF;
    });

    it('Should not record twice a transfer whose match was partly removed', async () => {
      const s = await createSCI();
      const token = s.admin.token;
      const leases = [];
      for (const rent of [1000, 500]) {
        leases.push((await s.f('POST', '/lease', { property: s.property._id, tenants, startdate: YEAR + '-02-01', rent, charges: 0, deposit: 0 })).data._id);
      }
      const [{ _id: account }] = (await api('GET', s.base + '/bank', { token })).data;
      const body = new FormData();
      body.append('file', new Blob(['Date;Libellé;Montant\n' + YEAR + '-02-03;VIR;1500,00']), 'file.csv');
      await api('POST', s.base + '/bank/account/' + account + '/import', { token, body });
      const get = async () => (await api('GET', s.base + '/bank/account/' + account + '/transactions', { token })).data[0];
      const match = async () => api('PUT', s.base + '/bank/transaction/' + (await get())._id + '/match', { token, body: { choice: { type: 'lease', parts: [{ target: leases[0], amount: 1000 }, { target: leases[1], amount: 500 }] } } });
      const getRents = async () => (await s.f('GET', '/operations')).data.filter(({ category }) => category === 'rent').map(({ amount }) => amount).sort((a, b) => a - b);
      expect((await match()).status).to.equal(200);
      const [removed] = (await s.f('GET', '/operations')).data.filter(({ amount }) => amount === 500);
      expect((await s.f('DELETE', '/operation/' + removed._id)).status).to.equal(200);
      expect((await get()).state).to.equal('new');
      expect(await getRents()).to.eql([1000]);
      const again = await match();
      expect(again.status, JSON.stringify(again.data)).to.equal(200);
      expect(await getRents()).to.eql([500, 1000]);
      expect((await get())).to.include({ state: 'matched' }).and.not.have.property('rest');
    });

    it('Should not change nor lose the number of an invoice', async () => {
      const s = await createSCI({ company: { vat: 'quarter' } });
      const shop = (await s.f('POST', '/property', { label: 'Shop', type: 'commercial' })).data;
      const { data: lease } = await s.f('POST', '/lease', { property: shop._id, tenants, startdate: YEAR + '-01-01', enddate: YEAR + '-03-31', rent: 1000, charges: 0, deposit: 0, vat: 20 });
      const getNumbers = async () => (await s.f('GET', '/lease/' + lease._id)).data.calls.map(({ number }) => number);
      const all = ['1', '2', '3'].map((number) => YEAR + '-000' + number);
      expect(await getNumbers()).to.eql(all);
      expect((await s.f('PUT', '/lease/' + lease._id + '/terms', { date: YEAR + '-02-01', rent: 1100, charges: 0 })).status).to.equal(200);
      expect(await getNumbers()).to.eql(all);
      const { calls: [, second] } = (await s.f('GET', '/lease/' + lease._id)).data;
      const { status } = await s.f('POST', '/lease/' + lease._id + '/letter', { kind: 'notice', call: second._id });
      expect(status).to.equal(200);
      expectCode(await s.f('PUT', '/lease/' + lease._id + '/terms', { date: YEAR + '-02-01', rent: 1200, charges: 0 }), 'invoice_issued');
      expect((await s.f('GET', '/lease/' + lease._id)).data.terms.at(-1).rent).to.equal(1100);
      expect((await s.f('PUT', '/lease/' + lease._id + '/terms', { date: YEAR + '-03-01', rent: 1200, charges: 0 })).status).to.equal(200);
      expect(await getNumbers()).to.eql(all);
    });

    it('Should send a receipt or a notice again after a failure, without another document', async () => {
      const s = await createSCI();
      const day = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
      const create = async (values) => (await s.f('POST', '/lease', { property: s.property._id, tenants, charges: 0, deposit: 0, ...values })).data;
      const paid = await create({ startdate: day(-1), rent: 300, emails: { receipts: true } });
      const { calls: [call] } = (await s.f('GET', '/lease/' + paid._id)).data;
      await s.operate('rent', call.total, { lease: paid._id, date: new Date().toISOString() });
      const waiting = await create({ startdate: day(0), enddate: day(0), rent: 3000, emails: { notices: true } });
      const sent = [];
      const run = () => container.get('sci').runDaily();
      const count = () => context.db.collection('scileaseletters').countDocuments({ lease: new ObjectId(waiting._id) });
      const count2 = () => context.db.collection('documents').countDocuments({ condo: new ObjectId(s.condo._id), category: 'rentals' });
      contact.sendLeaseDocument = async () => false;
      try {
        await run();
        await run();
        const documentcount = await count2();
        expect(await count()).to.equal(1);
        contact.sendLeaseDocument = async (tenant, { kind }) => sent.push(kind);
        await run();
        await run();
        expect(sent.sort()).to.eql(['notice', 'receipt']);
        expect(await count2()).to.equal(documentcount);
      } finally {
        delete contact.sendLeaseDocument;
      }
    });

    it('Should close the year of the sale of an asset without any value left', async () => {
      const s = await createSCI({ regime: 'is' });
      for (const { _id } of (await s.f('GET', '/operations?state=draft')).data) {
        await s.f('PUT', '/operation/' + _id + '/confirm');
      }
      const flat = { property: s.property._id };
      await s.operate('current_in', 60000, { associate: s.associates[0]._id, date: YEAR + '-01-01' });
      expect((await s.operate('purchase', 50000, { ...flat, land: 30000, date: YEAR + '-01-01' })).status).to.equal(200);
      await s.f('POST', '/asset', { label: 'Land', component: 'land', ...flat, value: 30000, years: 0, startdate: YEAR + '-01-01' });
      await s.f('POST', '/asset', { label: 'Old', component: 'structure', ...flat, value: 20000, years: 1, startdate: YEAR + '-01-01' });
      const year = async (label) => (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data.find((item) => item.label === String(label));
      const close = async (label) => s.f('PUT', '/statements/' + (await year(label))._id + '/close', {});
      await s.operate('sale', 40000, { ...flat, date: YEAR + '-12-31' });
      const { status, data } = await close(YEAR);
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(data.assets.some(({ code, amount }) => ['211', '213', '2813'].includes(code) && amount)).to.equal(false);
      expect(await year(NEXT)).to.be.an('object');
    });
  });
});
