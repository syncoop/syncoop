import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';
import { YEAR, createSCI } from '../sci.js';

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);
const day = (text) => new Date(text + 'T00:00:00.000Z');

/** One rate for every half-year around today: 0.01 % by day. */
const rates = Object.fromEntries([-2, -1, 0, 1].flatMap((offset) => ['-1', '-2'].map((half) => [new Date().getUTCFullYear() + offset + half, 3.65])));

/** A condominium whose first estate has an owner, with shortcuts for its late payments. */
async function createLate(since = ago(90)) {
  const c = await createCondominium(since);
  const target = c.estates[0]._id;
  const owner = await createUser();
  await api('POST', c.base + '/estate/' + target + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
  return {
    ...c, owner, target, books: getBooks(c),
    late: (path, body, method = 'POST') => api(method, c.base + '/late/' + path, { token: c.admin.token, body }),
    notice: (date) => context.db.collection('reminders').insertOne({ condo: new ObjectId(c.condo._id), target: new ObjectId(target), payer: 'user:' + owner._id, kind: 'formal', date, amount: 1, created: new Date() })
  };
}

describe('Interest and recovery costs', () => {
  let c, books, target;
  const call = (method, path, body, token = c.admin.token) => api(method, c.base + '/late' + path, { token, body });
  const notice = (condo, id, payer, days) => context.db.collection('reminders').insertOne({ condo: new ObjectId(condo), target: new ObjectId(id), payer, kind: 'formal', date: ago(days), amount: 1, created: new Date() });
  before(async () => {
    c = await createCondominium(ago(90));
    books = getBooks(c);
    target = c.estates[0]._id;
    const owner = await createUser();
    c.owner = owner;
    await api('POST', c.base + '/estate/' + target + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    await books.write('450-1', '701', 1000, { body: { date: ago(80).toISOString() } });
  });

  describe('Calculation', () => {
    let getInterest;
    const line = (duedate, amount, values) => ({ date: day(duedate), duedate: day(duedate), amount, ...values });
    before(async () => ({ getInterest } = await import('../../services/LateFeeService.js')));

    it('Should start from the formal notice, with the rate of each half-year', () => {
      const result = getInterest({ lines: [line('2025-01-01', 1000)], payments: [], notices: [day('2025-06-01')], to: day('2025-07-31'), rates: { '2025-1': 3.65, '2025-2': 7.3 } });
      expect(result.segments.map(({ days, base, rate, amount }) => [days, base, rate, amount])).to.eql([[30, 1000, 3.65, 3], [30, 1000, 7.3, 6]]);
      expect(result.amount).to.equal(9);
    });

    it('Should follow the payments, and only count what each notice claimed', () => {
      const result = getInterest({
        lines: [line('2025-01-01', 1000), line('2025-03-15', 500), line('2025-01-02', 100, { fee: true })],
        payments: [{ date: day('2025-02-20'), amount: 400 }], notices: [day('2025-02-10'), day('2025-04-01')], to: day('2025-04-11'), rate: 3.65
      });
      expect(result.segments.map(({ days, base }) => [days, base])).to.eql([[10, 1000], [40, 600], [10, 1100]]);
    });

    it('Should use the day of a notice where the users are', () => {
      const result = getInterest({ lines: [line('2026-12-01', 1000)], payments: [], notices: [new Date('2026-12-01T23:30:00Z')], to: day('2026-12-12'), rate: 3.65 });
      expect(result.segments.map(({ from, days }) => [from.toISOString().slice(0, 10), days])).to.eql([['2026-12-02', 10]]);
    });

    it('Should say which rate is missing, and stop once everything is paid', () => {
      const values = { lines: [line('2025-01-01', 1000)], notices: [day('2025-06-01')], to: day('2025-08-01'), rates: { '2025-1': 3 } };
      expect(getInterest({ ...values, payments: [] }).missing).to.eql(['2025-2']);
      expect(getInterest({ ...values, payments: [{ date: day('2025-05-01'), amount: 1000 }] })).to.eql({ segments: [], missing: [], amount: 0 });
      expect(getInterest({ ...values, payments: [], notices: [day('2025-01-01')], to: day('2025-01-01') }).amount).to.equal(0);
    });
  });

  it('Should need a formal notice first', async () => {
    expectCode(await call('POST', '/' + target + '/interest', {}), 'fee_notice');
    expectCode(await call('POST', '/' + target + '/fee', { kind: 'cost', label: 'Letter', amount: 10 }), 'fee_notice');
    await notice(c.condo._id, target, 'user:' + c.owner._id, 40);
  });

  it('Should charge the interest once, only to this owner', async () => {
    const rates = Object.fromEntries([-1, 0].flatMap((offset) => ['-1', '-2'].map((half) => [new Date().getUTCFullYear() + offset + half, 3.65])));
    const { data: proposal, status } = await call('POST', '/' + target + '/interest', { rates });
    expect(status, JSON.stringify(proposal)).to.equal(200);
    expect(proposal.missing).to.eql([]);
    expect(proposal.segments.reduce((sum, { days }) => sum + days, 0)).to.be.within(39, 41);
    expect(proposal.amount).to.be.greaterThan(0);
    const created = await call('POST', '/' + target + '/fee', { kind: 'interest', rates });
    expect(created.status, JSON.stringify(created.data)).to.equal(200);
    expect(created.data.amount).to.equal(proposal.amount);
    expectCode(await call('POST', '/' + target + '/fee', { kind: 'interest', rates }), 'fee_none');
    expect(await books.getBalances()).to.include({ '450-1': -1000 - proposal.amount, 714: proposal.amount });
    const { data: account } = await call('GET', '/' + target);
    expect(account.fees).to.have.length(1);
    expect(account).to.not.have.any.keys('all', 'payments');
  });

  it('Should charge and cancel a recovery cost', async () => {
    expect((await call('POST', '/' + target + '/fee', { kind: 'cost', label: '', amount: 10 })).status).to.equal(400);
    expect((await call('POST', '/' + target + '/fee', { kind: 'interest', rate: 10 })).status).to.equal(400);
    const { data: fee } = await call('POST', '/' + target + '/fee', { kind: 'cost', label: 'Registered letter', amount: 7.5 });
    const { lines } = (await call('GET', '/' + target)).data;
    expect(lines.at(-1)).to.include({ remaining: 7.5, fee: true });
    const entries = await books.getEntries();
    expectCode(await api('DELETE', c.base + '/accounting/entry/' + entries.find(({ label }) => label.includes('Registered'))._id, { token: c.admin.token }), 'entry_linked');
    expect((await call('DELETE', '/fee/' + fee._id)).status).to.equal(200);
    expect((await call('GET', '/' + target)).data.lines).to.have.length(2);
    expect((await call('DELETE', '/fee/' + fee._id)).status).to.equal(404);
  });

  it('Should only be for the managers', async () => {
    expect((await call('POST', '/' + target + '/interest', {}, c.owner.token)).status).to.equal(401);
    expect((await call('POST', '/' + target + '/fee', { kind: 'cost', label: 'x', amount: 1 }, c.owner.token)).status).to.equal(401);
  });

  describe('Amounts written later with an older date', () => {
    it('Should not count the actual cost of works before they are finished', async () => {
      const own = await createLate();
      const { call: send, write, getEntries, getCategory } = own.books;
      const works = (await send('POST', '/budget', { label: 'Roof', type: 'exceptional', amount: 1000, division: { type: 'fraction' } })).data;
      const { data: fundraising } = await send('POST', '/fundraising', { label: 'Call', budgets: [works._id], splits: 1 });
      await send('PUT', '/fundraising/' + fundraising._id + '/state', { state: 'published' });
      for (const { _id } of (await getEntries()).filter(({ type, state }) => type === 'fundraising' && state === 'draft')) {
        await send('PUT', '/accounting/entry/' + _id + '/state', { state: 'confirmed' });
      }
      await send('POST', '/expense', { category: await getCategory(), label: 'Roof', fromdate: new Date().toISOString(), amount: 1000, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' }, budget: works._id });
      const condo = new ObjectId(own.condo._id);
      await context.db.collection('accountingentries').updateMany({ condo, type: 'fundraising' }, { $set: { date: ago(80) } });
      await context.db.collection('fundraisings').updateMany({ condo }, { $set: { 'splits.$[].duedate': ago(80) } });
      await context.db.collection('accountingentries').updateMany({ condo, type: 'detail' }, { $set: { date: ago(70) } });
      await write('512-01', '450-1', 600, { body: { date: ago(79).toISOString() } });
      await write('450-1', '701', 100, { body: { date: ago(60).toISOString() } });
      await own.notice(ago(50));
      const getBases = async () => (await own.late(own.target + '/interest', { rates })).data.segments?.map(({ base }) => base);
      const before = await getBases();
      const finished = await send('PUT', '/budget/' + works._id + '/finish');
      expect(finished.status, JSON.stringify(finished.data)).to.equal(200);
      expect(await getBases()).to.eql(before);
    });

    it('Should never give interest for the fees of a closed year', async () => {
      const own = await createLate();
      await own.books.write('450-1', '701', 1000, { body: { date: ago(80).toISOString() } });
      await own.notice(ago(70));
      expect((await own.late(own.target + '/fee', { kind: 'cost', label: 'Letter', amount: 500 })).status).to.equal(200);
      await own.books.age(300);
      for (const name of ['reminders', 'latefees']) {
        await context.db.collection(name).updateMany({ condo: new ObjectId(own.condo._id) }, [{ $set: { date: { $subtract: ['$date', 300 * DAY] } } }]);
      }
      const year = await own.books.getExercise();
      const closed = await own.books.call('PUT', '/accounting/exercise/' + year._id + '/state', { state: 'closed' });
      expect(closed.status, JSON.stringify(closed.data)).to.equal(200);
      const { default: Container } = await import('../../container.js');
      const condo = await context.db.collection('condominiums').findOne({ _id: new ObjectId(own.condo._id) });
      const [{ all, lines }] = await Container.get('late').getAccounts(condo, own.target);
      const total = lines.reduce((sum, { remaining }) => sum + remaining, 0);
      expect(all.filter(({ fee }) => fee).map(({ amount }) => amount)).to.eql([500]);
      expect(all.reduce((sum, { amount }) => sum + amount, 0)).to.equal(total);
      // Claimed since the day when the year was closed, and not since the first day of the next one
      expect(all.every(({ duedate }) => duedate >= day(new Date(Date.now() - DAY).toISOString().slice(0, 10)))).to.equal(true);
      expect(lines[0]).to.not.have.any.keys('claimdate');
    });
  });

  it('Should refuse an amount which is not the checked one, and flag a rate corrected later', async () => {
    const own = await createLate();
    await own.books.write('450-1', '701', 10000, { body: { date: ago(80).toISOString() } });
    await own.notice(ago(3));
    await context.db.collection('users').updateOne({ _id: new ObjectId(own.admin._id) }, { $set: { roles: ['ROLE_USER', 'ROLE_ADMIN'] } });
    const today = new Date();
    const periods = [ago(4), today].map((date) => date.getUTCFullYear() + (date.getUTCMonth() < 6 ? '-1' : '-2'));
    const confirm = async (rate) => {
      for (const period of new Set(periods)) {
        expect((await api('PUT', '/legalrates/' + period, { token: own.admin.token, body: { rate } })).status).to.equal(200);
      }
    };
    try {
      await confirm(27.5);
      const { data: proposal } = await own.late(own.target + '/interest', {});
      expectCode(await own.late(own.target + '/fee', { kind: 'interest', expected: proposal.amount + 1 }), 'fee_changed');
      expect((await own.late(own.target + '/fee', { kind: 'interest', expected: proposal.amount })).status).to.equal(200);
      const getRate = async () => (await own.late(own.target, undefined, 'GET')).data.fees[0].rate;
      expect(await getRate()).to.equal(undefined);
      await confirm(2.75);
      expect(await getRate()).to.equal('changed');
    } finally {
      await context.db.collection('legalrates').deleteMany({ period: { $in: periods } });
    }
  });

  it('Should not credit the buyer with a fee of the seller', async () => {
    const own = await createLate();
    await own.books.write('450-1', '701', 1000, { body: { date: ago(80).toISOString() } });
    await own.notice(ago(70));
    const { data: fee } = await own.late(own.target + '/fee', { kind: 'cost', label: 'Letter', amount: 50 });
    const estates = context.db.collection('estates');
    const _id = new ObjectId(own.target);
    const buyer = await createUser();
    const { owners } = await estates.findOne({ _id });
    const sold = (separated) => estates.updateOne({ _id }, { $set: { owners: [...owners.map((item) => ({ ...item, toDate: ago(1), ...(separated && { separated }) })), { user: new ObjectId(buyer._id), fromDate: ago(1) }] } });
    await sold(true);
    expectCode(await own.late('fee/' + fee._id, undefined, 'DELETE'), 'fee_separated');
    await sold(false);
    expect((await own.late('fee/' + fee._id, undefined, 'DELETE')).status).to.equal(200);
  });

  describe('Tenants', () => {
    let s;
    const rent = async (property, values) => {
      const { data, status } = await s.f('POST', '/lease', { property, tenants: [{ firstname: 'Tina', lastname: 'Tenant' }], startdate: YEAR + '-01-01', enddate: YEAR + '-03-31', rent: 1000, charges: 0, deposit: 0, ...values });
      expect(status, JSON.stringify(data)).to.equal(200);
      await notice(s.condo._id, data._id, 'lease', 60);
      return data._id;
    };
    const fee = (lease, path, body) => api('POST', s.base + '/late/' + lease + path, { token: s.admin.token, body });
    before(async () => {
      s = await createSCI({ company: { vat: 'quarter' } });
    });

    it('Should refuse the recovery costs and a chosen rate for a dwelling', async () => {
      const lease = await rent(s.property._id);
      expectCode(await fee(lease, '/fee', { kind: 'cost', label: 'Letter', amount: 7 }), 'fee_dwelling');
      expect((await fee(lease, '/interest', { rate: 8 })).status).to.equal(400);
      expect((await fee(lease, '/interest', {})).data.rights).to.eql({ cost: false, rate: false });
    });

    it('Should move the VAT when a settlement in favour of the tenant pays a fee', async () => {
      const own = await createSCI({ company: { vat: 'quarter' } });
      const office = (await own.f('POST', '/property', { label: 'Office', type: 'commercial' })).data;
      const { data: lease } = await own.f('POST', '/lease', { property: office._id, tenants: [{ firstname: 'Tina', lastname: 'Tenant' }], startdate: YEAR + '-01-01', enddate: YEAR + '-03-31', rent: 1000, charges: 100, deposit: 0, vat: 20 });
      await own.operate('rent', 3960, { lease: lease._id, date: YEAR + '-03-31' });
      await notice(own.condo._id, lease._id, 'lease', 30);
      const charged = await api('POST', own.base + '/late/' + lease._id + '/fee', { token: own.admin.token, body: { kind: 'cost', label: 'Indemnité', amount: 120 } });
      expect(charged.status, JSON.stringify(charged.data)).to.equal(200);
      await own.f('POST', '/lease/' + lease._id + '/charges', { year: YEAR, costs: 200 });
      expect((await own.f('GET', '/lease/' + lease._id)).data).to.include({ remaining: 0, advance: 0 });
      const { default: Container } = await import('../../container.js');
      const condo = await context.db.collection('condominiums').findOne({ _id: new ObjectId(own.condo._id) });
      const movements = await Container.get('scireport').getVatMovements(condo);
      const vat = movements.filter(({ key }) => key.endsWith('t')).reduce((sum, { amount }) => sum + amount, 0);
      expect(Math.round(vat * 100) / 100).to.equal(640);
      const codes = new Map((await context.db.collection('accountingnumbers').find().toArray()).map(({ _id, code }) => [String(_id), code]));
      const splits = (await context.db.collection('accountingentries').find({ condo: condo._id }).toArray()).flatMap((entry) => entry.splits);
      expect(splits.filter(({ accountnumber }) => codes.get(String(accountnumber)) === '44571').reduce((sum, { debit = 0, credit = 0 }) => sum + credit - debit, 0)).to.equal(640);
    });

    it('Should not count the rents that a credit note canceled', async () => {
      const own = await createSCI({ company: { vat: 'quarter' } });
      const office = (await own.f('POST', '/property', { label: 'Office', type: 'commercial' })).data;
      const { data: lease } = await own.f('POST', '/lease', { property: office._id, tenants: [{ firstname: 'Tina', lastname: 'Tenant' }], startdate: YEAR + '-01-01', enddate: YEAR + '-03-31', rent: 1000, charges: 0, deposit: 0, vat: 20 });
      // Already sent to the tenant: the end of the lease makes credit notes
      await context.db.collection('scirentcalls').updateMany({ lease: new ObjectId(lease._id) }, { $set: { noticed: new Date() } });
      await context.db.collection('reminders').insertOne({ condo: new ObjectId(own.condo._id), target: new ObjectId(lease._id), payer: 'lease', kind: 'formal', date: day(YEAR + '-04-10'), amount: 1, created: new Date() });
      const getBases = async () => (await api('POST', own.base + '/late/' + lease._id + '/interest', { token: own.admin.token, body: { rate: 10 } })).data.segments.map(({ base }) => base);
      expect(new Set(await getBases())).to.eql(new Set([3600]));
      expect((await own.f('PUT', '/lease/' + lease._id + '/end', { enddate: YEAR + '-01-31' })).status).to.equal(200);
      expect(new Set(await getBases())).to.eql(new Set([1200]));
    });

    it('Should charge a professional tenant without VAT, and count it when it is paid', async () => {
      const office = (await s.f('POST', '/property', { label: 'Office', type: 'commercial' })).data;
      const lease = await rent(office._id, { vat: 20 });
      const { data: interest, status } = await fee(lease, '/fee', { kind: 'interest', rate: 10 });
      expect(status, JSON.stringify(interest)).to.equal(200);
      expect(interest.amount).to.be.closeTo(3600 * 0.1 * 60 / 365, 1);
      const { data: cost } = await fee(lease, '/fee', { kind: 'cost', label: 'Indemnité forfaitaire', amount: 40 });
      let account = (await s.f('GET', '/lease/' + lease)).data;
      const call = account.calls.find(({ _id }) => _id === cost.call);
      expect(call).to.include({ type: 'fee', total: 40, remaining: 40, fees: 40 });
      expect(call).to.not.have.any.keys('number', 'vat');
      const today = new Date().toISOString().slice(0, 10);
      await s.operate('rent', account.remaining, { lease, date: today });
      account = (await s.f('GET', '/lease/' + lease)).data;
      expect(account).to.include({ remaining: 0, advance: 0 });
      const { data: income } = await s.f('GET', '/income/' + new Date().getUTCFullYear());
      const line = income.properties.find(({ property }) => property === office._id).lines;
      expect(line).to.deep.include({ 1: 3000, 3: Math.round((interest.amount + 40) * 100) / 100 });
      // Paid, then given up: it becomes an advance
      expect((await api('DELETE', s.base + '/late/fee/' + cost._id, { token: s.admin.token })).status).to.equal(200);
      expect((await s.f('GET', '/lease/' + lease)).data.advance).to.equal(40);
    });
  });
});
