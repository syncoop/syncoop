import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, localDay } from '../helpers.js';
import { YEAR, createSCI } from '../sci.js';
import { context } from '../setup.js';

const DAY = 86400000;
const once = { type: 'once', factor: 1 };
const fraction = { type: 'fraction' };
const iso = (days = 0) => new Date(Date.now() + days * DAY).toISOString();
const IBAN = 'FR7630006000011234567890189';

describe('Money, second review', function () {
  this.timeout(60000);
  let container;
  before(async () => {
    ({ default: container } = await import('../../container.js'));
  });

  async function prepare(from) {
    const c = await createCondominium(from);
    const books = getBooks(c);
    const category = await books.getCategory();
    const ok = async (method, path, body) => {
      const { status, data } = await books.call(method, path, body);
      expect(status, method + ' ' + path + ' ' + JSON.stringify(data)).to.equal(200);
      return data;
    };
    return {
      c, books, ok, category,
      condo: () => context.db.collection('condominiums').findOne({ _id: new ObjectId(c.condo._id) }),
      budget: (label, type, amount) => ok('POST', '/budget', { label, type, amount, division: fraction }),
      spend: (amount, values) => ok('POST', '/expense', { category, label: 'Expense', fromdate: iso(), amount, frequency: once, division: fraction, ...values }),
      async confirm(type) {
        for (const entry of (await books.getEntries()).filter((item) => item.type === type && item.state === 'draft')) {
          await ok('PUT', '/accounting/entry/' + entry._id + '/state', { state: 'confirmed' });
        }
      },
      async publish(budget, values = {}) {
        const call = await ok('POST', '/fundraising', { label: 'Call', budgets: [budget._id], splits: 1, ...values });
        await ok('PUT', '/fundraising/' + call._id + '/state', { state: 'published' });
        return call;
      },
      async close() {
        const year = await books.getExercise();
        await ok('PUT', '/accounting/exercise/' + year._id + '/state', { state: 'closed' });
        return year;
      },
      getDues: async () => (await books.get('/late?all=true')).map(({ late, lines }) => ({ late, due: lines.filter(({ next }) => !next).reduce((sum, { remaining }) => sum + remaining, 0) })),
      find: (label) => context.db.collection('accountingentries').find({ condo: new ObjectId(c.condo._id), label }).toArray()
    };
  }

  it('Should continue the expenses in the new year', async () => {
    const t = await prepare();
    await t.spend(10, { label: 'Monthly', frequency: { type: 'monthly', factor: 1 } });
    const { length } = await t.find('Monthly');
    await t.books.age(370);
    // The previous year is not closed yet
    await t.spend(77, { label: 'New year' });
    expect((await t.find('New year')).length).to.equal(4);
    const entries = await t.find('Monthly');
    expect(entries.length).to.be.greaterThan(length);
    const invoices = entries.filter(({ type }) => type === 'invoice').map(({ period }) => period.toISOString().slice(0, 10));
    expect(new Set(invoices).size).to.equal(invoices.length);
    // Nothing is created again with the closing
    await container.get('accounting').confirmDueEntries();
    await t.close();
    expect((await t.find('Monthly')).length).to.equal(entries.length);
    expectCode(await t.books.call('POST', '/expense', { category: t.category, label: 'Late', fromdate: iso(-300), amount: 5, frequency: once, division: fraction }), 'entry_date');
  });

  it('Should book today an electronic invoice of a closed year', async () => {
    const t = await prepare();
    await t.books.age();
    await t.close();
    const expense = await container.get('einvoice').createExpense(await t.condo(), { total: 120, date: new Date(iso(-200)) }, { category: t.category, label: 'Electronic' });
    expect(new Date(expense.fromdate).toISOString().slice(0, 10)).to.equal(iso().slice(0, 10));
    expect((await t.find('Electronic')).length).to.equal(4);
  });

  it('Should finish the works in the same way once their paid expense is removed', async () => {
    const results = [];
    for (const removed of [false, true]) {
      const t = await prepare();
      const works = await t.budget('Roof', 'exceptional', 1000);
      await t.publish(works);
      await t.confirm('fundraising');
      const expense = await t.spend(1000, { budget: works._id });
      await t.confirm('payment');
      await t.books.age();
      await t.close();
      const current = await t.books.get('/expense/' + expense._id);
      expectCode(await t.books.call('PUT', '/expense/' + expense._id, { ...current, budget: null }), 'expense_budget');
      if (removed) {
        await t.ok('DELETE', '/expense/' + expense._id);
        expect((await t.books.call('GET', '/expense/' + expense._id)).status).to.equal(404);
        expect(await t.books.get('/expenses')).to.deep.equal([]);
      }
      await t.ok('PUT', '/budget/' + works._id + '/finish');
      results.push(await t.books.getBalances());
    }
    expect(results[1]).to.deep.equal(results[0]);
    expect(results[0]).not.to.have.property('12');
  });

  it('Should keep a call of the next year in that year', async () => {
    const t = await prepare();
    const regular = await t.budget('Regular', 'regular', 1300);
    await t.publish(regular, { splits: 13, duedate: iso(395) });
    await t.books.age(400);
    await container.get('fundraising').confirmDueCalls();
    const year = await t.books.getExercise();
    const all = (await t.find(/^Call/)).filter(({ type, state }) => type === 'fundraising' && state === 'confirmed');
    const later = all.filter(({ date }) => date > new Date(year.todate));
    expect(later.length).to.be.greaterThan(0);
    later.forEach(({ exercise }) => expect(exercise.toString()).not.to.equal(year._id));
    const total = later.reduce((sum, { splits }) => sum + splits[0].debit, 0);
    await t.close();
    // Still due in the new year, unlike the ones of the closed year
    expect((await t.books.getBalances())['701']).to.equal(Math.round(total * 100) / 100);
  });

  it('Should still claim what is due between the end of the year and its closing', async () => {
    const t = await prepare();
    const works = await t.budget('Roof', 'exceptional', 1000);
    await t.publish(works);
    await t.confirm('fundraising');
    const sum = async () => (await t.getDues()).reduce((total, { due }) => total + due, 0);
    expect(await sum()).to.equal(1000);
    await t.books.age(367);
    expect(await sum()).to.equal(1000);
    await t.close();
    expect(await sum()).to.equal(1000);
  });

  it('Should claim the real cost of the finished works', async () => {
    const t = await prepare();
    const works = await t.budget('Roof', 'exceptional', 1000);
    await t.publish(works);
    await t.confirm('fundraising');
    await t.spend(500, { budget: works._id });
    await t.confirm('payment');
    await t.ok('PUT', '/budget/' + works._id + '/finish');
    expect((await t.getDues()).reduce((total, { due }) => total + due, 0)).to.equal(500);
  });

  it('Should keep the payment of a closed year when its expense changes', async () => {
    const t = await prepare();
    const expense = await t.spend(300);
    await t.books.age();
    await t.close();
    const getDrafts = async () => (await t.find('Expense')).filter(({ state }) => state === 'draft').length;
    expect(await getDrafts()).to.equal(1);
    const current = await t.books.get('/expense/' + expense._id);
    await t.ok('PUT', '/expense/' + expense._id, { ...current, note: 'Note' });
    expect(await getDrafts()).to.equal(1);
    await t.ok('DELETE', '/expense/' + expense._id);
    expect(await getDrafts()).to.equal(1);
  });

  it('Should not charge twice an expense whose bank payment was canceled', async () => {
    const t = await prepare(new Date(Date.now() - 30 * DAY));
    const [{ _id: account }] = await t.books.get('/bank');
    const body = new FormData();
    body.append('file', new Blob(['Date;Libellé;Montant\n' + localDay() + ';PRLV EAU;-100,00']), 'file.csv');
    await api('POST', t.c.base + '/bank/account/' + account + '/import', { token: t.c.admin.token, body });
    const get = async () => (await t.books.get('/bank/account/' + account + '/transactions'))[0];
    const match = async () => t.ok('PUT', '/bank/transaction/' + (await get())._id + '/match', { choice: { type: 'expense', category: t.category } });
    await match();
    const balances = await t.books.getBalances();
    await t.ok('DELETE', '/accounting/entry/' + (await get()).links[0]);
    expect((await get()).state).to.equal('new');
    await match();
    expect(await t.books.getBalances()).to.deep.equal(balances);
    expect(await t.books.get('/expenses')).to.have.length(1);
    await t.ok('PUT', '/bank/transaction/' + (await get())._id + '/undo');
    expect(await t.books.getBalances()).to.deep.equal({});
    expect(await t.books.get('/expenses')).to.have.length(0);
  });

  it('Should give the payments of the seller to the seller', async () => {
    const t = await prepare(new Date(Date.now() - 30 * DAY));
    const estate = t.c.estates[0]._id;
    const setOwner = (lastname, values) => t.ok('POST', '/estate/' + estate + '/owner', { type: 'guest', guest: { contact: { firstname: 'Lea', lastname } }, ...values });
    await setOwner('Seller');
    const regular = await t.budget('Regular', 'regular', 1000);
    await t.publish(regular);
    await t.confirm('fundraising');
    await t.ok('PUT', '/debits/creditor', { name: 'C', ics: 'FR72ZZZ123456', iban: IBAN, city: 'S', country: 'FR' });
    const mandate = await t.ok('POST', '/debits/mandate', { target: estate, name: 'S', iban: IBAN, city: 'S', country: 'FR', signed: localDay(-1) });
    const batch = await t.ok('POST', '/debits', { date: localDay(2), label: 'Debits', lines: [{ mandate: mandate._id, amount: 600 }] });
    const { settled } = await setOwner('Buyer', { settle: true, date: iso() });
    expect(settled).to.deep.equal({ account: '450-1-A1', amount: 600 });
    await t.ok('PUT', '/debits/' + batch._id + '/collect', { date: localDay() });
    const balances = await t.books.getBalances();
    expect(balances).not.to.have.any.keys('450-1', '450-1-A1');
    // An online payment refunded since, and one of the buyer
    const { owners } = await context.db.collection('estates').findOne({ _id: new ObjectId(estate) });
    const condo = await t.condo();
    const write = (index, moves) => container.get('payment').writeEntries(condo, { target: estate, provider: 'stripe', label: 'Card', payer: 'guest:' + owners[index].guest }, { paid: 0, fee: 0, refunded: 0, ...moves }, new Date());
    await write(0, { refunded: 50 });
    await write(1, { paid: 70 });
    expect(await t.books.getBalances()).to.include({ '450-1-A1': -50, '450-1': 70 });
  });

  it('Should open an account for a seller who owed nothing', async () => {
    const t = await prepare(new Date(Date.now() - 30 * DAY));
    const estate = t.c.estates[0]._id;
    const setOwner = (lastname, values) => t.ok('POST', '/estate/' + estate + '/owner', { type: 'guest', guest: { contact: { firstname: 'Lea', lastname } }, ...values });
    await setOwner('Seller');
    expect(await setOwner('Buyer', { settle: true, date: iso() })).not.to.have.property('settled');
    const { owners } = await context.db.collection('estates').findOne({ _id: new ObjectId(estate) });
    const get = async (index) => String(await container.get('estatesale').getPayerNumber(await t.condo(), estate, 'guest:' + owners[index].guest));
    const seller = await get(0);
    expect(seller).to.equal(await t.books.getNumber('450-1-A1'));
    expect(await get(0)).to.equal(seller);
    expect(await get(1)).to.equal(await t.books.getNumber('450-1'));
  });

  it('Should check a payment once more before it expires', async () => {
    const c = await createCondominium();
    const payments = context.db.collection('onlinepayments');
    const create = async (days, state = 'created') => (await payments.insertOne({
      condo: new ObjectId(c.condo._id), kind: 'charge', target: new ObjectId(), provider: 'stripe', reference: 'cs_' + days, state, amount: 1, created: new Date(Date.now() - days * DAY), checked: new Date(0)
    })).insertedId;
    const [paid, unpaid, silent, over] = [await create(2.5), await create(2.6), await create(2.7), await create(5)];
    const service = container.get('payment');
    service.refresh = async (payment) => {
      if ([silent, over].some((item) => item.equals(payment._id))) {
        throw new Error('No answer');
      }
      if (paid.equals(payment._id)) {
        await payments.updateOne({ _id: paid }, { $set: { state: 'paid' } });
      }
      return payments.findOne({ _id: payment._id });
    };
    try {
      await service.runOften();
    } finally {
      delete service.refresh;
    }
    const states = await Promise.all([paid, unpaid, silent, over].map(async (_id) => (await payments.findOne({ _id })).state));
    await payments.deleteMany({ condo: new ObjectId(c.condo._id) });
    expect(states).to.deep.equal(['paid', 'expired', 'created', 'expired']);
  });

  it('Should claim again a rent whose payment was refused by the bank', async () => {
    const s = await createSCI();
    const { data: lease } = await s.f('POST', '/lease', { property: s.property._id, tenants: [{ firstname: 'T', lastname: 'T', email: 't@example.com' }], startdate: YEAR + '-01-01', enddate: YEAR + '-02-28', rent: 1000, charges: 0, deposit: 0 });
    const get = async () => (await s.f('GET', '/lease/' + lease._id)).data;
    const getIncome = async () => JSON.stringify((await s.f('GET', '/income/' + YEAR)).data);
    await s.operate('rent', 1000, { lease: lease._id, date: YEAR + '-01-05' });
    const income = await getIncome();
    await s.operate('rent', 1000, { lease: lease._id, date: YEAR + '-02-05' });
    await s.operate('rent_refund', 1000, { lease: lease._id, date: YEAR + '-02-12' });
    const data = await get();
    expect(data).to.include({ late: 1000, remaining: 1000, advance: 0 });
    expect(await getIncome()).to.equal(income);
    const call = data.calls.find(({ remaining }) => remaining > 0);
    expect(call.period).to.equal(YEAR + '-02');
    expect((await s.f('POST', '/call/' + call._id + '/receipt')).status).not.to.equal(200);
    await s.operate('rent', 1000, { lease: lease._id, date: YEAR + '-02-20' });
    expect(await get()).to.include({ late: 0, remaining: 0, advance: 0 });
  });

  it('Should not carry forward a refunded VAT credit', async () => {
    const s = await createSCI({ regime: 'is', company: { vat: 'quarter' } });
    const shop = (await s.f('POST', '/property', { label: 'Shop', type: 'commercial' })).data;
    await s.operate('works', 2400, { property: shop._id, vat: 400, date: YEAR + '-02-10' });
    expect((await s.f('POST', '/vat/' + YEAR + '-01')).status).to.equal(200);
    const getLines = async (month) => (await s.f('GET', '/vat/' + YEAR + '-' + month)).data.lines;
    expect(await getLines('04')).to.include({ 22: 400, 27: 400 });
    expect((await s.operate('vat_refund', 400, { date: YEAR + '-05-10' })).status).to.equal(200);
    expect(await getLines('04')).to.include({ 22: 0, 27: 0 });
  });

  it('Should declare the VAT of a year before its closing', async () => {
    const s = await createSCI({ regime: 'is', company: { vat: 'quarter' } });
    for (const { _id } of (await s.f('GET', '/operations?state=draft')).data) {
      await s.f('PUT', '/operation/' + _id + '/confirm');
    }
    await s.operate('other_income', 1200, { vat: 200, date: YEAR + '-11-10' });
    const year = (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data.find(({ label }) => label === String(YEAR));
    const close = () => s.f('PUT', '/statements/' + year._id + '/close', {});
    expectCode(await close(), 'close_vat');
    expect((await s.f('POST', '/vat/' + YEAR + '-10')).status).to.equal(200);
    const { status, data } = await close();
    expect(status, JSON.stringify(data)).to.equal(200);
  });
});
