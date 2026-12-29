import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser, localDay } from '../helpers.js';
import { context } from '../setup.js';
import { YEAR, createSCI } from '../sci.js';

const DAY = 86400000;

describe('Late payments', () => {
  let c, books, owner, container, sent, contact, kept;
  const call = (method, path = '', body = undefined, token = c.admin.token) => api(method, c.base + '/late' + path, { token, body });
  const getOne = async (index = 0) => (await call('GET', '/' + c.estates[index]._id)).data;
  const remind = (kind, targets = [c.estates[0]._id]) => call('POST', '', { targets, kind });
  const age = (days) => context.db.collection('reminders').updateMany({ condo: new ObjectId(c.condo._id) }, [{ $set: { date: { $subtract: ['$date', days * DAY] } } }]);
  before(async () => {
    ({ default: container } = await import('../../container.js'));
    contact = container.get('externalcontact');
    kept = { canSend: contact.canSend, sendPaymentReminder: contact.sendPaymentReminder };
    sent = [];
    contact.canSend = () => true;
    contact.sendPaymentReminder = async (person, values, language) => sent.push({ to: person.email, language, ...values });
    c = await createCondominium(new Date(Date.now() - 60 * DAY), 'fr');
    books = getBooks(c);
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
  });
  after(() => Object.assign(contact, kept));

  it('Should use the payments for the oldest amounts first', async () => {
    const { settle } = await import('../../services/LateService.js');
    const line = (day, amount) => ({ date: new Date(day), duedate: new Date(day), amount });
    const lines = settle([line('2026-03-01', 50), line('2026-01-01', 100), line('2026-02-01', 100)], 130);
    expect(lines.map(({ remaining }) => remaining)).to.eql([0, 70, 50]);
  });

  it('Should propose the next step, and never send by itself', async () => {
    expect((await getOne()).late).to.equal(0);
    expectCode(await remind('friendly'), 'reminder_none');
    await books.write('450-1', '701', 300, { body: { date: new Date(Date.now() - 55 * DAY).toISOString() } });
    await books.write('450-1', '701', 50, { body: { date: new Date(localDay()).toISOString() } });
    await books.write('512', '450-1', 100);
    const account = await getOne();
    expect(account).to.include({ late: 200, step: 'friendly', num: 1 });
    const indicators = await api('GET', c.base + '/indicators', { token: c.admin.token });
    expect(indicators.data).to.include({ due: 300, arrears: 200, lateLots: 1 });
    expect(account.lines.map(({ remaining }) => remaining)).to.eql([200, 50]);
    expect((await api('GET', c.base + '/tasks', { token: c.admin.token })).data.suggestions).to.deep.include({ type: 'late_friendly', count: 1 });
    expect(sent).to.eql([]);
  });

  it('Should send a friendly reminder, then prepare the formal notice', async () => {
    const { data } = await remind('friendly', [c.estates[0]._id, c.estates[1]._id]);
    expect(data.done).to.have.length(1);
    expect(data.failed).to.have.length(1); // Without owner
    expect(sent[0]).to.include({ to: owner.email, total: 200, language: 'fr', num: 1 });
    expect((await getOne()).step).to.equal(undefined);
    await age(16);
    expect((await getOne()).step).to.equal('formal');
    const formal = await remind('formal');
    expect(formal.status, JSON.stringify(formal.data)).to.equal(200);
    const [{ document }] = formal.data.done;
    // Only the managers can open it, and it is ready to be sent to this owner
    expect((await api('GET', c.base + '/document/' + document, { token: owner.token })).status).to.equal(404);
    const { data: options } = await api('GET', c.base + '/mail/document/' + document, { token: c.admin.token });
    expect(options).to.include({ kind: 'formalnotice' });
    expect(options.selected).to.eql(['user:' + owner._id]);
    await age(31);
    expect((await getOne()).step).to.equal('legal');
    expect((await getOne()).history.map(({ kind }) => kind)).to.eql(['formal', 'friendly']);
    await api('DELETE', c.base + '/document/' + document, { token: c.admin.token });
    expect((await getOne()).history[0]).to.not.have.property('document');
  });

  it('Should only be for the managers', async () => {
    expect((await call('GET', '', undefined, owner.token)).status).to.equal(401);
    expect((await call('POST', '', { kind: 'friendly', targets: [c.estates[0]._id] }, owner.token)).status).to.equal(401);
    expect((await remind('other')).status).to.equal(400);
  });

  it('Should wait for the date of a call for funds, and not claim the expenses twice', async () => {
    const other = await createCondominium(new Date(Date.now() - 60 * DAY));
    const own = getBooks(other);
    const target = other.estates[0]._id;
    await api('POST', other.base + '/estate/' + target + '/owner', { token: other.admin.token, body: { type: 'user', user: { email: owner.email } } });
    await own.write('450-1', '701', 100);
    const entry = await context.db.collection('accountingentries').findOne({ condo: new ObjectId(other.condo._id) });
    await context.db.collection('accountingentries').updateOne({ _id: entry._id }, { $set: { type: 'fundraising', date: new Date(Date.now() - 5 * DAY) } });
    await context.db.collection('fundraisings').insertOne({ condo: entry.condo, state: 'published', label: 'Call', budgets: [], splits: [{ requestdate: entry.date, duedate: new Date(Date.now() + 5 * DAY), amounts: [], entries: [{ estate: new ObjectId(target), accountingentries: [entry._id] }] }] });
    const category = await own.getCategory();
    expect((await api('POST', other.base + '/expense', { token: other.admin.token, body: { category, label: 'Water', fromdate: new Date().toISOString(), amount: 80, frequency: { type: 'once' }, division: { type: 'fraction' } } })).status).to.equal(200);
    const get = async () => (await api('GET', other.base + '/late/' + target, { token: other.admin.token })).data;
    const account = await get();
    expect(account).to.include({ late: 0, step: 'before' });
    expect(account.upcoming.map(({ remaining }) => remaining)).to.eql([100]);
    expect((await api('GET', other.base + '/payments/links', { token: other.admin.token })).data[0].due).to.equal(100);
    expect((await api('POST', other.base + '/late', { token: other.admin.token, body: { kind: 'before', targets: [target] } })).status).to.equal(200);
    expect((await get()).step).to.equal(undefined);
  });

  it('Should use the same follow-up for the tenants of an SCI', async () => {
    const s = await createSCI({ language: 'fr' });
    const created = await s.f('POST', '/lease', { property: s.property._id, tenants: [{ firstname: 'Tina', lastname: 'Tenant', email: 'tina@example.com' }], startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 0, dueday: 5 });
    expect(created.status, JSON.stringify(created.data)).to.equal(200);
    const get = async () => (await api('GET', s.base + '/late', { token: s.admin.token })).data[0];
    expect((await get()).step).to.equal('friendly');
    const { data } = await api('POST', s.base + '/late', { token: s.admin.token, body: { kind: 'friendly', targets: [created.data._id] } });
    expect(data.done).to.have.length(1);
    expect(sent.at(-1)).to.include({ to: 'tina@example.com', isLease: true });
    expect((await get()).history).to.have.length(1);
  });
});
