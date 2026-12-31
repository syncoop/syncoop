import { createInvoicePDF } from '../invoicefile.js';
import { ObjectId } from 'mongodb';
import { expect } from 'chai';
import { context } from '../setup.js';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';

const day = (value) => new Date(value).toISOString().slice(0, 10);

describe('Expenses', () => {
  let c;
  let token;
  let category;
  let exercise;
  // The exercise starts today: use the first days of the following months
  const month = (n, dayOfMonth = 1) => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + n, dayOfMonth)).toISOString();
  };
  const months = (...list) => list.map((n) => day(month(n)));

  before(async () => {
    c = await createCondominium();
    await api('POST', '/expense/category/defaults', { token: c.admin.token });
    await waitFor(async () => (await api('GET', '/expense/categories?region=fr', { token: c.admin.token })).data.length >= 4);
  });

  beforeEach(async () => {
    c = await createCondominium();
    token = c.admin.token;
    category = (await api('GET', '/expense/categories?region=fr', { token })).data.find((cat) => cat.code === 'water')._id;
    exercise = await waitFor(async () => {
      const res = await api('GET', c.base + '/accounting/exercise/current', { token });
      return res.data && res.data._id && res.data;
    }, 'No opened exercise');
  });

  it('only books approved invoices, once and in the right building', async () => {
    const path = c.base + '/expense-reviews';
    const body = { category, label: 'Water', fromdate: month(1), amount: 120, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' } };
    const reviewer = await createUser();
    await api('POST', '/hoa/' + c.hoa._id + '/manager', { token, body: { email: reviewer.email } });
    body.assigned = reviewer._id;
    expect((await api('POST', path, { token, body })).status).to.equal(400);
    expect((await api('POST', c.base + '/properties', { token, body: { name: 'Test', invoiceReviews: true } })).status).to.equal(200);
    expect((await api('POST', path, { token, body: { ...body, assigned: c.admin._id } })).status).to.equal(400);
    const submit = async () => (await api('POST', path, { token, body })).data._id;
    const first = await submit();
    expect((await api('POST', path + '/' + first, { token, body: { state: 'approved' } })).status).to.equal(404);
    const decide = (key, state, reason) => api('POST', path + '/' + key, { token: reviewer.token, body: { state, reason } });
    expect((await decide(first, 'refused')).status).to.equal(400);
    expect((await decide(first, 'refused', 'Wrong price')).status).to.equal(200);
    expect((await decide(first, 'approved')).status).to.equal(404);
    const next = await submit();
    const other = await createCondominium();
    expect((await api('POST', other.base + '/expense-reviews/' + next, { token: other.admin.token, body: { state: 'approved' } })).status).to.equal(404);
    expect((await api('GET', c.base + '/expenses', { token })).data).to.have.length(0);
    const responses = await Promise.all([decide(next, 'approved'), decide(next, 'approved')]);
    expect(responses.map(r => r.status).sort()).to.eql([200, 404]);
    expect((await api('GET', c.base + '/expenses', { token })).data).to.have.length(1);
    const list = await api('GET', path, { token });
    expect(list.data[0].state).to.equal('approved');
    expect(list.data[1].reason).to.equal('Wrong price');
  });

  it('limits council access to assigned invoices and reserves posting for managers', async () => {
    const path = c.base + '/expense-reviews';
    const member = await createUser();
    const other = await createUser();
    for (const [i, owner] of [member, other].entries()) {
      await api('POST', c.base + '/estate/' + c.estates[i]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    }
    await api('POST', c.base + '/properties', { token, body: { name: 'Test', invoiceReviews: true } });
    const governance = c.base + '/meeting/governance';
    const seat = await api('POST', governance, { token, body: { type: 'member', name: 'Council', start: '2020-01-01', end: '2099-01-01' } });
    const link = user => api('PUT', governance + '/' + seat.data._id + '/reviewer', { token, body: { user } });
    expect((await link(member._id)).status).to.equal(200);
    const form = new FormData();
    form.append('name', 'Water');
    form.append('file', new Blob([createInvoicePDF({ lines: ['Water'] })]), 'water.pdf');
    const doc = await api('POST', c.base + '/invoice', { token, body: form });
    expect(doc.status).to.equal(200);
    const body = { document: doc.data._id, assigned: 'council', category, label: 'Water', note: 'Internal', fromdate: month(1), amount: 120, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' } };
    const sent = await api('POST', path, { token, body });
    expect(sent.status, JSON.stringify(sent.data)).to.equal(200);
    const decision = path + '/' + sent.data._id;
    const act = (who, suffix = '') => api('POST', decision + suffix, { token: who, body: { state: 'approved' } });
    const list = async user => (await api('GET', path, { token: user.token })).data;
    const file = who => api('GET', decision + '/file', { token: who.token });
    expect((await file(member)).data).to.match(/^%PDF/);
    expect((await file(other)).status).to.equal(404);
    expect(await list(other)).to.eql([]);
    expect((await list(member))[0].expense).not.to.have.property('note');
    expect(await context.db.collection('notifications').countDocuments({ user: new ObjectId(member._id), title: 'notif.invoiceReview' })).to.equal(1);
    expect((await act(token)).status).to.equal(404);
    expect((await act(other.token, '/advice')).status).to.equal(404);
    expect((await act(member.token)).status).to.equal(401);
    await link(null);
    expect((await file(member)).status).to.equal(404);
    expect(await list(member)).to.eql([]);
    expect((await act(member.token, '/advice')).status).to.equal(404);
    await link(member._id);
    expect((await act(member.token, '/advice')).data.state).to.equal('endorsed');
    expect((await api('GET', c.base + '/expenses', { token })).data).to.have.length(0);
    expect((await file(member)).status).to.equal(404);
    expect((await act(token)).status).to.equal(200);
    expect((await act(token)).status).to.equal(404);
  });

  const create = async (values = {}) => {
    const res = await api('POST', c.base + '/expense', {
      token,
      body: {
        category, label: 'Water', fromdate: month(1), todate: month(4), amount: '100',
        frequency: { type: 'monthly', factor: 1 }, division: { type: 'fraction' }, ...values
      }
    });
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    return res.data._id;
  };
  // Same as the form: the whole expense is read, modified and sent back
  const edit = async (expenseid, values) => {
    const { data } = await api('GET', c.base + '/expense/' + expenseid, { token });
    const res = await api('PUT', c.base + '/expense/' + expenseid, { token, body: { ...data, ...values } });
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
  };
  const entries = async (type) => (await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token })).data
    .filter((entry) => !type || entry.type === type).sort((a, b) => a.date.localeCompare(b.date));
  const summary = (list) => list.map((entry) => [day(entry.date), entry.splits[0].debit]);
  const confirm = (entry) => api('PUT', c.base + '/accounting/entry/' + entry._id + '/state', { token, body: { state: 'confirmed' } });

  for (const type of ['once', 'monthly']) {
    it('Should include the last evening of the exercise for a ' + type + ' expense', async () => {
      const last = day(exercise.todate);
      await create({ fromdate: last + 'T20:00:00.000Z', todate: last + 'T23:59:59.999Z', frequency: { type, factor: 1 } });
      const invoices = await entries('invoice');
      expect(summary(invoices)).to.deep.equal([[last, 100]]);
      const url = c.base + '/accounting/exercise/' + exercise._id + '/number/' + invoices[0].splits[0].accountnumber + '/entries?type=invoice&fromdate=' + last + '&todate=' + last;
      expect(summary((await api('GET', url, { token })).data)).to.deep.equal([[last, 100]]);
      expect((await api('GET', url + 'T19:59:59.999Z', { token })).data).to.eql([]);
    });
  }

  it('Should recreate all the entries when nothing is paid', async () => {
    const expense = await create();
    expect(await entries()).to.have.length(16);
    await edit(expense, { amount: '200', label: 'Cold water' });
    const list = await entries();
    expect(list).to.have.length(16);
    expect(new Set(list.map((entry) => entry.label))).to.deep.equal(new Set(['Cold water']));
    expect(summary(await entries('invoice'))).to.deep.equal(months(1, 2, 3, 4).map((d) => [d, 200]));
  });

  it('Should list the expenses with their next date', async () => {
    await create();
    const { data } = await api('GET', c.base + '/expenses', { token });
    expect(data.map((expense) => day(expense.nextdate))).to.deep.equal(months(1));
  });

  it('Should only list the expenses due from the given date', async () => {
    await create();
    const list = async (from) => (await api('GET', c.base + '/expenses?fromdate=' + day(from), { token })).data.map((expense) => day(expense.nextdate));
    expect(await list(month(3))).to.deep.equal(months(3));
    expect(await list(month(5))).to.deep.equal([]);
  });

  it('Should not lose any cent', async () => {
    const { data: estates } = await api('GET', c.base + '/estates', { token });
    await api('PUT', c.base + '/estates/shares', { token, body: { estates: estates.map((estate, index) => ({ _id: estate._id, fraction: index + 1 })) } });
    await create({ amount: 100, frequency: { type: 'once', factor: 1 } });
    expect((await entries('detail')).map((entry) => entry.splits[0].debit).sort((a, b) => a - b)).to.deep.equal([33.33, 66.67]);
  });

  it('Should keep the paid periods and only recreate the next ones', async () => {
    const expense = await create();
    const payments = await entries('payment');
    await confirm(payments[0]);
    await confirm(payments[1]);
    const paid = (await entries()).filter((entry) => months(1, 2).includes(day(entry.date)));
    expect(paid).to.have.length(8);
    await edit(expense, { amount: 200 });
    await edit(expense, { amount: 300 });
    expect((await entries()).filter((entry) => months(1, 2).includes(day(entry.date)))).to.have.deep.members(paid);
    const [m1, m2, m3, m4] = months(1, 2, 3, 4);
    expect(summary(await entries('invoice'))).to.deep.equal([[m1, 100], [m2, 100], [m3, 300], [m4, 300]]);
    const drafts = (await entries('payment')).filter((entry) => entry.state === 'draft');
    expect(summary(drafts)).to.deep.equal([[m3, 300], [m4, 300]]);
    const { data: estate } = await api('GET', c.base + '/estate/' + c.estates[0]._id, { token });
    const account = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/number/' +
      (await context.db.collection('accountingnumbers').findOne({ code: '450-1', condo: (await context.db.collection('estates').find().sort({ _id: -1 }).limit(1).next()).condo }))._id + '/account', { token });
    expect(estate.num).to.equal(1);
    expect(account.data.balance).to.include({ current: 0, forecast: -480 });
  });

  it('Should recognize a paid period even if the date of its payment was changed', async () => {
    const expense = await create();
    const [payment] = await entries('payment');
    const changed = await api('PUT', c.base + '/accounting/entry/' + payment._id, { token, body: { ...payment, date: new Date().toISOString() } });
    expect(changed.status, JSON.stringify(changed.data)).to.equal(200);
    await confirm(payment);
    await edit(expense, { amount: 200 });
    expect(summary(await entries('invoice')).map(([, amount]) => amount)).to.deep.equal([100, 200, 200, 200]);
    expect(await entries('payment')).to.have.length(4);
  });

  it('Should only keep the past periods of an expense directly paid by the bank', async () => {
    const { data: categories } = await api('GET', '/expense/categories?region=fr', { token });
    const { data: numbers } = await api('GET', c.base + '/accounting/numbers', { token });
    const financial = numbers.filter((number) => number.nclass === 'financial').map((number) => number._id);
    const direct = categories.find((cat) => financial.includes(cat.accountnumber.credit));
    expect(direct, 'No category directly paid').to.not.equal(undefined);
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - 1000);
    const expense = await create({ category: direct._id, fromdate: today.toISOString(), todate: undefined, frequency: { type: 'yearly', factor: 1 } });
    expect((await entries('payment')).map((entry) => entry.state)).to.deep.equal(['confirmed']);
    await edit(expense, { amount: 200 });
    expect((await entries('payment')).map((entry) => entry.splits[0].debit)).to.deep.equal([100]);

    const future = await create({ category: direct._id });
    await edit(future, { amount: 200 });
    expect((await entries('payment')).map((entry) => entry.splits[0].debit)).to.deep.equal([100, 200, 200, 200, 200]);
  });

  it('Should follow a change of the end date or frequency, and accept to remove optional values', async () => {
    const expense = await create({ note: 'A note' });
    await edit(expense, { todate: month(2) });
    expect(summary(await entries('invoice')).map(([d]) => d)).to.deep.equal(months(1, 2));
    await edit(expense, { todate: month(5), frequency: { type: 'monthly', factor: '2' } });
    expect(summary(await entries('invoice')).map(([d]) => d)).to.deep.equal(months(1, 3, 5));
    await edit(expense, { todate: null, note: '', frequency: { type: 'monthly', factor: 1 } });
    expect((await entries('invoice')).length).to.be.within(11, 12);
    const { data } = await api('GET', c.base + '/expense/' + expense, { token });
    expect(data).to.not.have.any.keys('todate', 'note');
  });

  it('Should stay on the last day of the shorter months', async () => {
    await create({ fromdate: month(1, 31), todate: undefined });
    const dates = (await entries('invoice')).map((entry) => day(entry.date));
    expect(new Set(dates.map((d) => d.slice(0, 7))).size).to.equal(dates.length);
    expect(dates.length).to.be.at.least(10);
  });

  it('Should only share the expense between the selected estates', async () => {
    await create({ frequency: { type: 'once', factor: 1 }, division: { type: 'fraction', estates: [c.estates[1]._id] } });
    expect(summary(await entries('detail'))).to.deep.equal([[months(1)[0], 100]]);
  });

  it('Should not touch the entries of a closed exercise', async () => {
    const expense = await create({ fromdate: new Date().toISOString(), todate: month(1) });
    const before = await entries();
    await context.db.collection('accountingexercices').updateOne({ _id: new ObjectId(exercise._id) }, { $set: { state: 'closed' } });
    await edit(expense, { amount: 500 });
    expect(await entries()).to.have.deep.members(before);
  });

  it('Should change nothing when the update is refused', async () => {
    const expense = await create();
    const before = await entries();
    const { data } = await api('GET', c.base + '/expense/' + expense, { token });
    const res = await api('PUT', c.base + '/expense/' + expense, { token, body: { ...data, amount: 'abc' } });
    expect(res.status).to.equal(400);
    expect(await entries()).to.have.deep.members(before);
  });

  it('Should delete the unpaid entries with the expense, and keep the paid periods', async () => {
    const expense = await create();
    const other = await create({ label: 'Other', frequency: { type: 'once', factor: 1 } });
    const payments = (await entries('payment')).filter((entry) => entry.expense === expense);
    // The second month is paid, not the first one
    await confirm(payments[1]);
    const kept = (await entries()).filter((entry) => entry.expense === other || day(entry.date) === months(2)[0]);
    expect(kept).to.have.length(8);
    const res = await api('DELETE', c.base + '/expense/' + expense, { token });
    expect(res.data.deleted).to.equal(1);
    expect((await api('GET', c.base + '/expense/' + expense, { token })).status).to.equal(404);
    expect(await entries()).to.have.deep.members(kept);
  });

  it('Should not touch a closed exercise when an expense is deleted', async () => {
    const expense = await create();
    const before = await entries();
    await context.db.collection('accountingexercices').updateOne({ _id: new ObjectId(exercise._id) }, { $set: { state: 'closed' } });
    await api('DELETE', c.base + '/expense/' + expense, { token });
    expect(await entries()).to.have.deep.members(before);
  });
});
