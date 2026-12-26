import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';
import { YEAR, createSCI } from '../sci.js';

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);
const day = (text) => new Date(text + 'T00:00:00.000Z');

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
