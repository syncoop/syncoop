import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, localDay } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';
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

  it('Should charge the seller for the expenses when there are no calls for funds', async () => {
    const t = await prepare(new Date(Date.now() - 30 * DAY));
    const estate = t.c.estates[0]._id;
    const setOwner = (lastname, values) => t.ok('POST', '/estate/' + estate + '/owner', { type: 'guest', guest: { contact: { firstname: 'Lea', lastname } }, ...values });
    await setOwner('Seller');
    await t.spend(700);
    await t.spend(300);
    await t.ok('POST', '/accounting/receipt', { from: 'owner', estate, amount: 200, date: iso(), label: 'Payment' });
    const [{ due }] = await t.getDues();
    expect(due).to.equal(400);
    const { figures } = await t.ok('POST', '/estate/' + estate + '/sale', { date: iso() });
    expect(figures.due.regular).to.equal(400);
    expect(figures.overpaid).to.equal(0);
    expect((await setOwner('Buyer', { settle: true, date: iso() })).settled).to.deep.equal({ account: '450-1-A1', amount: 400 });
    expect(await t.books.getBalances()).to.include({ '450-1-A1': -400 }).and.not.have.property('450-1');
    expect((await t.getDues())[0].due).to.equal(0);
    // The next calls are entirely for the buyer
    const regular = await t.budget('Regular', 'regular', 2000);
    await t.publish(regular);
    await t.confirm('fundraising');
    expect((await t.getDues()).map((item) => item.due)).to.deep.equal([1200, 800]);
    expect((await setOwner('Next', { settle: true, date: iso() })).settled).to.deep.equal({ account: '450-1-A2', amount: 1200 });
    expect((await t.getDues())[0].due).to.equal(0);
  });

  it('Should not change the fixed assets of a closed year', async () => {
    const s = await createSCI({ regime: 'is' });
    for (const { _id } of (await s.f('GET', '/operations?state=draft')).data) {
      await s.f('PUT', '/operation/' + _id + '/confirm');
    }
    await s.operate('purchase', 10000, { property: s.property._id, date: YEAR + '-01-01' });
    const values = { label: 'Flat', component: 'structure', value: 10000, years: 10, startdate: YEAR + '-01-01', property: s.property._id };
    const asset = (await s.f('POST', '/asset', values)).data;
    expect((await s.f('PUT', '/asset/' + asset._id, { ...values, years: 20 })).status).to.equal(200);
    const year = (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data.find(({ label }) => label === String(YEAR));
    const { status, data } = await s.f('PUT', '/statements/' + year._id + '/close', {});
    expect(status, JSON.stringify(data)).to.equal(200);
    const change = (body) => s.f('PUT', '/asset/' + asset._id, { ...values, years: 20, ...body });
    for (const body of [{ value: 9000 }, { years: 10 }, { startdate: NEXT + '-01-01' }, { component: 'land', years: 0 }, { disposaldate: YEAR + '-05-01' }]) {
      expectCode(await change(body), 'asset_closed');
    }
    expectCode(await s.f('DELETE', '/asset/' + asset._id), 'asset_closed');
    expectCode(await s.f('POST', '/asset', values), 'asset_closed');
    expectCode(await s.f('POST', '/components', { property: s.property._id, building: 1000, startdate: YEAR + '-02-01' }), 'asset_closed');
    // What does not change the accounts, and the assets of this year
    expect((await change({ label: 'Walls', component: 'facade', disposaldate: NEXT + '-01-01' })).status).to.equal(200);
    const recent = (await s.f('POST', '/asset', { ...values, startdate: NEXT + '-01-01' })).data;
    expect((await s.f('PUT', '/asset/' + recent._id, { ...values, startdate: NEXT + '-01-01', value: 5 })).status).to.equal(200);
    expect((await s.f('DELETE', '/asset/' + recent._id)).status).to.equal(200);
  });

  it('Should declare the VAT in the order of the periods', async () => {
    const s = await createSCI({ regime: 'is', company: { vat: 'quarter' } });
    await s.operate('other_income', 1200, { vat: 200, date: YEAR + '-02-10' });
    expectCode(await s.f('POST', '/vat/' + YEAR + '-04'), 'vat_order');
    expect((await s.f('POST', '/vat/' + YEAR + '-01')).status).to.equal(200);
    // The ones without any amount can be missing
    expect((await s.f('POST', '/vat/' + YEAR + '-07')).status).to.equal(200);
  });

  it('Should declare the VAT added to a period already declared, or removed from it', async () => {
    const s = await createSCI({ regime: 'is', company: { vat: 'quarter' } });
    const get = async (month) => (await s.f('GET', '/vat/' + YEAR + '-' + month)).data;
    const declare = async (month) => expect((await s.f('POST', '/vat/' + YEAR + '-' + month)).status).to.equal(200);
    const income = (await s.operate('other_income', 1200, { vat: 200, date: YEAR + '-02-10' })).data;
    const repairs = (await s.operate('repairs', 360, { property: s.property._id, vat: 60, date: YEAR + '-02-11' })).data;
    await declare('01');
    expect((await get('04')).empty).to.equal(true);
    const forgotten = (await s.operate('repairs', 240, { property: s.property._id, vat: 40, date: YEAR + '-03-10' })).data;
    await s.operate('other_income', 600, { vat: 100, date: YEAR + '-03-11' });
    const second = await get('04');
    expect(second.late).to.deep.equal({ collected: 100, deductible: 40 });
    expect(second.lines).to.include({ A1: 500, '08': 500, '08t': 100, 15: 0, 16: 100, 20: 0, 21: 40, 23: 40, 28: 60 });
    // Not in a later return while this one is missing
    expectCode(await s.f('POST', '/vat/' + YEAR + '-07'), 'vat_order');
    await declare('04');
    expect((await get('07')).lines).to.include({ 16: 0, 21: 0, 22: 0, 28: 0 });
    // Deducted once, then removed
    const remove = async ({ _id }) => expect((await s.f('DELETE', '/operation/' + _id)).status).to.equal(200);
    await remove(repairs);
    await remove(forgotten);
    expect((await get('07')).lines).to.include({ 15: 100, 16: 100, 21: 0, 28: 100 });
    await declare('07');
    expect((await get('10')).empty).to.equal(true);
    // The return can be undone: its amounts are missing again
    const list = (await s.f('GET', '/vat')).data;
    await s.f('DELETE', '/vat/' + list.find(({ period }) => period === YEAR + '-07')._id);
    expect((await get('10')).lines).to.include({ 15: 100, 28: 100 });
    // An income which is canceled is given back
    await remove(income);
    expect((await get('07')).lines).to.include({ A1: 0, '08t': 0, 15: 100, 21: 200, 27: 100, 28: 0 });
    await declare('07');
    // Nothing is left on the accounts of the VAT, except the credit
    const balances = await getBooks(s).getBalances();
    expect(balances).to.include({ 44567: -100 }).and.not.have.any.keys('44571', '44566', '44562');
  });

  it('Should not carry forward a VAT credit whose refund is recorded late', async () => {
    const s = await createSCI({ regime: 'is', company: { vat: 'quarter' } });
    await s.operate('works', 2400, { property: s.property._id, vat: 400, date: YEAR + '-02-10' });
    expect((await s.f('POST', '/vat/' + YEAR + '-01')).status).to.equal(200);
    await s.operate('other_income', 120, { vat: 20, date: YEAR + '-05-10' });
    expect((await s.f('POST', '/vat/' + YEAR + '-04')).status).to.equal(200);
    const getLines = async () => (await s.f('GET', '/vat/' + YEAR + '-07')).data.lines;
    expect(await getLines()).to.include({ 22: 380 });
    expect((await s.operate('vat_refund', 380, { date: YEAR + '-06-20' })).status).to.equal(200);
    expect(await getLines()).to.include({ 22: 0, 27: 0 });
  });

  it('Should not settle the charges of a year which is not over', async () => {
    const s = await createSCI();
    const rent = async (values) => (await s.f('POST', '/lease', { property: s.property._id, type: 'empty', tenants: [{ firstname: 'Tom', lastname: 'Tenant' }], startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 0, day: 1, ...values })).data;
    const lease = await rent();
    const settle = ({ _id }, year) => s.f('POST', '/lease/' + _id + '/charges', { year, costs: 5000 });
    expectCode(await settle(lease, NEXT), 'settlement_early');
    expect((await settle(lease, YEAR)).status).to.equal(200);
    // The tenant left: nothing more is expected
    if (localDay() > NEXT + '-01-01') {
      const left = await rent({ enddate: NEXT + '-01-01' });
      const { status, data } = await settle(left, NEXT);
      expect(status, JSON.stringify(data)).to.equal(200);
    }
  });

  it('Should repay a loan of works from the date given with its money', async () => {
    const t = await prepare();
    const works = await t.budget('Roof', 'exceptional', 1000);
    const loan = await t.ok('POST', '/funding', { type: 'loan', label: 'Bank', amount: 600, date: iso(), rate: 0, count: 3, every: 1, firstdate: iso(30), budget: works._id });
    await t.books.age(370);
    await t.close();
    const receive = (values) => t.books.call('POST', '/funding/' + loan._id + '/receipt', { date: iso(), amount: 600, ...values });
    expectCode(await receive(), 'loan_firstdate');
    expectCode(await receive({ firstdate: iso(-5) }), 'loan_firstdate');
    expect((await receive({ firstdate: iso(5) })).status).to.equal(200);
    const get = async () => (await t.books.get('/fundings'))[0];
    expect(await get()).to.include({ done: 0, received: 600, remaining: 600 });
    await t.books.age(10);
    await container.get('funding').recordAllPayments();
    expect(await get()).to.include({ done: 1, remaining: 400 });
    expect(await t.books.getBalances()).to.include({ '704': 200, '712': 600, '512-01': -400 });
  });

  it('Should finish the works after a call of one estate is removed', async () => {
    const t = await prepare();
    const works = await t.budget('Roof', 'exceptional', 1000);
    const { _id } = await t.publish(works);
    const drafts = (await t.books.getEntries()).filter(({ state }) => state === 'draft');
    const removed = drafts.find(({ type, splits }) => type === 'fundraising' && splits.some(({ debit }) => debit === 400));
    await t.ok('DELETE', '/accounting/entry/' + removed._id);
    // With its own refund
    expect((await t.books.getEntries()).filter(({ state }) => state === 'draft').length).to.equal(drafts.length - 2);
    const get = () => t.books.call('GET', '/fundraising/' + _id);
    expect((await get()).data.splits.map(({ entries }) => entries.length)).to.deep.equal([1]);
    await t.confirm('fundraising');
    await t.spend(1000, { budget: works._id });
    await t.ok('PUT', '/budget/' + works._id + '/finish');
    expect(await t.books.getBalances()).to.include({ '450-1': -600, '450-2': -400 });

    // Nothing is left of a call without any estate
    const other = await t.publish(await t.budget('Year', 'regular', 100));
    for (const entry of (await t.books.getEntries()).filter(({ type, state }) => state === 'draft' && type === 'fundraising')) {
      await t.ok('DELETE', '/accounting/entry/' + entry._id);
    }
    expect((await t.books.get('/fundraisings')).some((item) => item._id === other._id)).to.equal(false);
  });

  it('Should only cancel a direct debit with its file', async () => {
    const person = { name: 'S', iban: IBAN, city: 'S', country: 'FR', signed: localDay(-1) };
    const check = async (ok, target, remove, code) => {
      await ok('PUT', '/debits/creditor', { ...person, ics: 'FR72ZZZ123456', signed: undefined });
      const mandate = await ok('POST', '/debits/mandate', { ...person, target });
      const batch = await ok('POST', '/debits', { date: localDay(2), label: 'Debits', lines: [{ mandate: mandate._id, amount: 50 }] });
      const { links } = await ok('PUT', '/debits/' + batch._id + '/collect', { date: localDay() });
      expectCode(await remove(links[0]), code);
      expect((await ok('GET', '/debits'))[0].state).to.equal('collected');
      await ok('PUT', '/debits/' + batch._id + '/cancel');
      expect((await ok('GET', '/debits'))[0].state).to.equal('created');
      return links[0];
    };
    const t = await prepare();
    const entry = await check(t.ok, t.c.estates[0]._id, (link) => t.books.call('DELETE', '/accounting/entry/' + link), 'entry_linked');
    expect((await t.books.getEntries()).find(({ _id }) => _id === entry)).to.have.property('reversedby');

    const s = await createSCI();
    const lease = (await s.f('POST', '/lease', { property: s.property._id, type: 'empty', tenants: [{ firstname: 'Tom', lastname: 'Tenant' }], startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 0, day: 1 })).data;
    const ok = async (method, path, body) => {
      const { status, data } = await api(method, s.base + path, { token: s.admin.token, body });
      expect(status, method + ' ' + path + ' ' + JSON.stringify(data)).to.equal(200);
      return data;
    };
    const operation = await check(ok, lease._id, async (link) => {
      expectCode(await s.f('PUT', '/operation/' + link, { amount: 10 }), 'operation_debit');
      return s.f('DELETE', '/operation/' + link);
    }, 'operation_debit');
    expect((await s.f('GET', '/operations')).data.some(({ _id }) => _id === operation)).to.equal(false);
  });
});
