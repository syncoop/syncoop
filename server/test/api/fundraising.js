import { expect } from 'chai';
import { context } from '../setup.js';
import { api, createCondominium, createUser, waitFor } from '../helpers.js';

const day = (value) => new Date(value).toISOString().slice(0, 10);
const DAY = 86400000;

describe('Fundraisings', () => {
  let c;
  let token;
  let budgets;
  const today = new Date(day(new Date()));
  // Same day in some months, or the last one of the shorter months
  const inMonths = (n) => {
    const last = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + n + 1, 0)).getUTCDate();
    return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + n, Math.min(today.getUTCDate(), last)));
  };

  beforeEach(async () => {
    c = await createCondominium();
    token = c.admin.token;
    await waitFor(async () => (await api('GET', c.base + '/accounting/exercise/current', { token })).data?._id);
    await setExerciseEnd(new Date(inMonths(12).getTime() - DAY));
    budgets = [];
    for (const amount of [1200, 600]) {
      budgets.push((await api('POST', c.base + '/budget', { token, body: { label: 'B' + amount, type: 'regular', amount, division: { type: 'fraction' } } })).data._id);
    }
  });

  const setExerciseEnd = (todate) => context.db.collection('accountingexercices').updateMany({ state: 'opened' }, { $set: { todate } });
  const post = (values = {}) => api('POST', c.base + '/fundraising', { token, body: { label: 'Call', budgets, splits: '3', ...values } });
  const create = async (values) => {
    const res = await post(values);
    expect(res.status, JSON.stringify(res.data)).to.equal(200);
    return get(res.data._id);
  };
  const get = async (id) => (await api('GET', c.base + '/fundraising/' + id, { token })).data;
  const put = (id, body) => api('PUT', c.base + '/fundraising/' + id, { token, body });
  const publish = (id) => api('PUT', c.base + '/fundraising/' + id + '/state', { token, body: { state: 'published' } });

  it('Should spread the calls until the end of the exercise, the number being sent as a text', async () => {
    const { splits } = await create();
    const step = Math.floor(((inMonths(12).getTime() - DAY) >= inMonths(11).getTime() && today.getUTCDate() === 1 ? 11 : 12) / 3);
    expect(splits.map((split) => day(split.requestdate))).to.deep.equal([0, 1, 2].map((n) => day(inMonths(n * step))));
    expect(splits.map((split) => day(split.duedate))).to.deep.equal(splits.map((split) => day(new Date(split.requestdate).getTime() + 14 * DAY)));
    expect(splits.map((split) => split.amounts)).to.deep.equal([[400, 200], [400, 200], [400, 200]]);
  });

  it('Should not call more than once a month', async () => {
    await setExerciseEnd(inMonths(3));
    const { splits } = await create({ splits: 12 });
    expect(splits.map((split) => day(split.requestdate))).to.deep.equal([0, 1, 2].map((n) => day(inMonths(n))));
  });

  it('Should call for everything at once when the exercise ends this month', async () => {
    await setExerciseEnd(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)));
    const { splits } = await create();
    expect(splits.map((split) => split.amounts)).to.deep.equal([[1200, 600]]);
    expect(day(splits[0].requestdate)).to.equal(day(today));
  });

  it('Should use the chosen due date', async () => {
    const last = new Date(inMonths(2).getTime() - 5 * DAY);
    const near = new Date(today.getTime() + 5 * DAY);
    const list = (await create({ splits: 2, duedate: day(last) })).splits;
    expect(list.every((split) => new Date(split.duedate) <= last)).to.equal(true);
    expect(day((await create({ splits: 1, duedate: day(near) })).splits[0].duedate)).to.equal(day(near));
    expect((await post({ duedate: day(today.getTime() - DAY) })).status).to.equal(400);
    expect((await post({ duedate: 'tomorrow' })).status).to.equal(400);
  });

  it('Should keep real dates and amounts when it is edited from the form', async () => {
    const fundraising = await create({ splits: 2 });
    fundraising.splits[0].amounts = ['700', '100'];
    fundraising.splits[0].requestdate = day(inMonths(1));
    fundraising.splits.push({ requestdate: day(inMonths(8)), duedate: day(inMonths(9)), entries: [], amounts: ['5', '6'] });
    expect((await put(fundraising._id, fundraising)).status).to.equal(200);
    const stored = await context.db.collection('fundraisings').findOne({ label: 'Call' }, { sort: { _id: -1 } });
    expect(stored.splits.map((split) => split.amounts)).to.deep.equal([[700, 100], [600, 300], [5, 6]]);
    stored.splits.forEach((split) => expect([split.requestdate, split.duedate].every((date) => date instanceof Date)).to.equal(true));
    expect((await publish(fundraising._id)).status).to.equal(200);
    expect((await get(fundraising._id)).splits.map((split) => split.entries.length)).to.deep.equal([2, 2, 2]);
  });

  it('Should refuse amounts which do not match the budgets', async () => {
    const fundraising = await create({ splits: 2 });
    expect((await put(fundraising._id, { ...fundraising, budgets: [budgets[0]] })).status).to.equal(400);
    await context.db.collection('fundraisings').updateMany({}, { $set: { 'splits.$[].amounts': [100] } });
    expect((await publish(fundraising._id)).status).to.equal(400);
    expect((await get(fundraising._id)).state).to.equal('draft');
  });

  it('Should only charge the owners once when it is published several times', async () => {
    const { _id } = await create({ splits: 1 });
    await Promise.all([publish(_id), publish(_id), publish(_id)]);
    await publish(_id);
    expect((await get(_id)).splits[0].entries).to.have.length(2);
    const { data: exercise } = await api('GET', c.base + '/accounting/exercise/current', { token });
    const { data: entries } = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token });
    expect(entries.filter((entry) => entry.type === 'fundraising')).to.have.length(2);
  });

  it('Should be cancelable while it is a draft', async () => {
    const { _id } = await create();
    expect((await api('PUT', c.base + '/fundraising/' + _id + '/state', { token, body: { state: 'canceled' } })).status).to.equal(200);
    await publish(_id);
    const fundraising = await get(_id);
    expect(fundraising.state).to.equal('canceled');
    expect(fundraising.splits.flatMap((split) => split.entries)).to.deep.equal([]);
  });

  it('Should not be modified once it is published, nor published without its entries', async () => {
    const fundraising = await create({ splits: 1 });
    expect((await put(fundraising._id, { ...fundraising, state: 'published', label: 'New' })).status).to.equal(200);
    expect(await get(fundraising._id)).to.include({ state: 'draft', label: 'New' });
    await publish(fundraising._id);
    const published = await get(fundraising._id);
    expect((await put(fundraising._id, { ...published, label: 'Other' })).status).to.equal(400);
    expect(await get(fundraising._id)).to.deep.equal(published);
  });

  describe('Deletion', () => {
    const remove = (id) => api('DELETE', c.base + '/fundraising/' + id, { token });
    const getEntries = async () => {
      const { data: exercise } = await api('GET', c.base + '/accounting/exercise/current', { token });
      return (await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token })).data;
    };
    const setState = (entryid, state) => api('PUT', c.base + '/accounting/entry/' + entryid + '/state', { token, body: { state } });
    const createPublished = async (values) => {
      const { _id } = await create(values);
      await publish(_id);
      return get(_id);
    };

    it('Should remove the fundraising and its calls when none is confirmed', async () => {
      const kept = await createPublished({ splits: 1 });
      const { _id } = await createPublished({ splits: 2 });
      expect(await getEntries()).to.have.length(12);
      expect((await remove(_id)).data).to.deep.equal({ deleted: 1, kept: 0 });
      expect((await api('GET', c.base + '/fundraising/' + _id, { token })).status).to.equal(404);
      expect((await getEntries()).map((entry) => entry._id)).to.have.members(kept.splits[0].entries.flatMap((entry) => entry.accountingentries));
    });

    it('Should keep the confirmed calls only', async () => {
      const fundraising = await createPublished({ splits: 3 });
      const calls = [fundraising.splits[0].entries[0], fundraising.splits[0].entries[1], fundraising.splits[1].entries[1]];
      for (const call of calls) {
        await setState(call.accountingentries[0], 'confirmed');
      }
      expect((await remove(fundraising._id)).data).to.deep.equal({ deleted: 0, kept: 3 });
      const left = await get(fundraising._id);
      expect(left.state).to.equal('published');
      expect(left.splits).to.deep.equal([
        fundraising.splits[0],
        { ...fundraising.splits[1], entries: [calls[2]] }
      ]);
      const entries = await getEntries();
      expect(entries.map((entry) => entry._id)).to.have.members(calls.flatMap((call) => call.accountingentries));
      expect(entries.filter((entry) => entry.type === 'fundraising' && entry.state === 'draft')).to.have.length(0);
      // Nothing more to remove
      expect((await remove(fundraising._id)).data).to.deep.equal({ deleted: 0, kept: 3 });
      expect(await getEntries()).to.have.length(6);
    });

    it('Should not keep the fundraising for a canceled call', async () => {
      const fundraising = await createPublished({ splits: 1 });
      const canceled = fundraising.splits[0].entries[0].accountingentries[0];
      await setState(canceled, 'canceled');
      expect((await remove(fundraising._id)).data).to.deep.equal({ deleted: 1, kept: 0 });
      expect((await getEntries()).map((entry) => entry._id)).to.deep.equal([canceled]);
    });
  });

  it('Should remember the document of each call until it is removed', async () => {
    const { default: container } = await import('../../container.js');
    const service = container.get('fundraising');
    const documents = container.get('document');
    const { _id } = await create({ splits: 2 });
    await publish(_id);
    const { splits } = await get(_id);
    const generatePDF = documents.generatePDF;
    const urls = [];
    documents.generatePDF = async (condoid, urlkey, parameters) => {
      urls.push(documents.getPDFUrl(urlkey, parameters));
      const { ObjectId } = await import('mongodb');
      return { _id: new ObjectId(), filetype: 'pdf' };
    };
    let doc;
    try {
      const call = await service.getByAccountingEntry(c.condo._id, splits[1].entries[0].accountingentries[0]);
      doc = await service.generateFundraisingDocument(call.fundraising, call.splitindex, call.entry);
    } finally {
      documents.generatePDF = generatePDF;
    }
    expect(urls[0]).to.match(new RegExp('/fundraising/' + _id + '/' + splits[1].entries[0].estate + '\\?split=1$'));
    const getDocuments = async () => (await get(_id)).splits.map((split) => split.entries.map((entry) => entry.document));
    expect(await getDocuments()).to.deep.equal([[undefined, undefined], [doc._id.toString(), undefined]]);
    await api('DELETE', c.base + '/document/' + doc._id, { token });
    expect(await getDocuments()).to.deep.equal([[undefined, undefined], [undefined, undefined]]);
  });

  it('Should only show and notify the document of a call to the owner of the estate and the managers', async () => {
    const { default: container } = await import('../../container.js');
    const { ObjectId } = await import('mongodb');
    const { writeFile, mkdir } = await import('node:fs/promises');
    const documents = container.get('document');
    const [past, owner, neighbour] = [await createUser(), await createUser(), await createUser()];
    const setOwner = (index, body) => api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token, body });
    await setOwner(0, { type: 'user', user: { email: past.email } });
    await setOwner(0, { type: 'user', user: { email: owner.email } });
    await setOwner(1, { type: 'user', user: { email: neighbour.email } });
    const { _id } = await create({ splits: 1 });
    await publish(_id);
    const generatePDF = documents.generatePDF;
    documents.generatePDF = async (condoid) => {
      const doc = { _id: new ObjectId(), filetype: 'pdf' };
      const dir = process.env.UPLOAD_DIRECTORY + '/' + condoid;
      await mkdir(dir, { recursive: true });
      await writeFile(dir + '/' + doc._id + '.pdf', '%PDF');
      return doc;
    };
    const generate = async (index) => {
      const fundraising = await container.get('fundraising').getFundraising(c.condo._id, _id);
      const entry = fundraising.splits[0].entries.find((call) => call.estate.toString() === c.estates[index]._id);
      return (await container.get('fundraising').generateFundraisingDocument(fundraising, 0, entry))._id.toString();
    };
    const getAccess = async (user, docid) => {
      const url = c.base + '/document';
      const list = (await api('GET', url, { token: user.token })).data;
      const statuses = [(await api('GET', url + '/' + docid, { token: user.token })).status, (await api('GET', url + '/' + docid + '/download', { token: user.token })).status];
      const notified = await context.db.collection('notifications').countDocuments({ user: new ObjectId(user._id), route: { $regex: docid } });
      return [Array.isArray(list) && list.some((doc) => doc._id === docid), ...statuses, notified];
    };
    try {
      const docid = await generate(0);
      expect(await getAccess(owner, docid)).to.deep.equal([true, 200, 200, 1]);
      expect(await getAccess(c.admin, docid)).to.deep.equal([true, 200, 200, 0]);
      expect(await getAccess(neighbour, docid)).to.deep.equal([false, 404, 404, 0]);
      // The past owner has no more access to the condominium
      expect(await getAccess(past, docid)).to.deep.equal([false, 401, 401, 0]);
      // An owner without account: only the managers
      await setOwner(1, { type: 'guest', guest: { contact: { firstname: 'Guest', lastname: 'Owner', email: 'guest@test.com' } } });
      const guestdoc = await generate(1);
      expect(await getAccess(owner, guestdoc)).to.deep.equal([false, 404, 404, 0]);
      expect(await getAccess(c.admin, guestdoc)).to.deep.equal([true, 200, 200, 0]);
      // The other documents stay shared
      const body = new FormData();
      body.append('name', 'Rules');
      body.append('category', 'condominium_rules');
      body.append('file', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), 'rules.pdf');
      const shared = (await api('POST', c.base + '/document/upload', { token, body })).data._id;
      expect(await getAccess(owner, shared)).to.deep.equal([true, 200, 200, 1]);
    } finally {
      documents.generatePDF = generatePDF;
    }
  });

  it('Should name the documents after the estates and notify the managers once by call', async () => {
    const { default: container } = await import('../../container.js');
    const { ObjectId } = await import('mongodb');
    const documents = container.get('document');
    const owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    const { _id } = await create({ splits: 2 });
    const generatePDF = documents.generatePDF;
    documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
    try {
      expect((await publish(_id)).data.delivery).to.deep.equal({ created: 2, failures: 0 });
      const { splits } = await get(_id);
      expect(splits[0].entries.every(entry => entry.document)).to.equal(true);
      expect(splits[1].entries.some(entry => entry.document)).to.equal(false);
      await container.get('fundraising').confirmDueCalls();
      await container.get('fundraising').confirmDueCalls();
    } finally {
      documents.generatePDF = generatePDF;
    }
    const names = (await api('GET', c.base + '/document', { token })).data.map((doc) => doc.name);
    expect(names).to.have.members(['Call 1/2 - Estate 1', 'Call 1/2 - Estate 2']);
    const getNotified = async (user) => (await context.db.collection('notifications').find({ user: new ObjectId(user._id) }).toArray())
      .map(({ title, label, route }) => [title, label, route.split('/')[3]]);
    expect(await getNotified(c.admin)).to.deep.equal([['notif.newcall', 'Call 1/2', 'fundraising']]);
    expect(await getNotified(owner)).to.deep.equal([['notif.newdoc', 'Call 1/2 - Estate 1', 'document']]);
  });

  it('Sends a future instalment once even with concurrent clicks and a later scheduled run', async () => {
    const { default: container } = await import('../../container.js');
    const { ObjectId } = await import('mongodb');
    const documents = container.get('document');
    const original = documents.generatePDF;
    const draft = await create({ splits: 1 });
    draft.splits[0].requestdate = new Date(today.getTime() + DAY);
    await put(draft._id, draft);
    const send = index => api('POST', c.base + '/fundraising/' + draft._id + '/send', { token, body: { index } });
    expect((await send(0)).status).to.equal(400);
    try {
      documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
      expect((await publish(draft._id)).data.delivery.created).to.equal(0);
      expect((await send(1)).status).to.equal(400);
      const results = await Promise.all([send(0), send(0)]);
      expect(results.map(result => result.data.created)).to.have.members([0, 2]);
      const entries = (await get(draft._id)).splits[0].entries;
      const ids = entries.map(entry => new ObjectId(entry.accountingentries[0]));
      const books = context.db.collection('accountingentries');
      expect(await books.countDocuments({ _id: { $in: ids }, state: 'draft' })).to.equal(2);
      await books.updateMany({ _id: { $in: ids } }, { $set: { date: today } });
      await container.get('fundraising').confirmDueCalls();
      expect(await books.countDocuments({ _id: { $in: ids }, state: 'confirmed' })).to.equal(2);
      expect((await get(draft._id)).splits[0].entries).to.deep.equal(entries);
      expect((await api('GET', c.base + '/document', { token })).data).to.have.length(2);
    } finally {
      documents.generatePDF = original;
    }
  });

  it('Retries only missing documents after a partial publication', async () => {
    const { default: container } = await import('../../container.js');
    const { ObjectId } = await import('mongodb');
    const documents = container.get('document');
    const original = documents.generatePDF;
    const { _id } = await create({ splits: 1 });
    let count = 0;
    try {
      documents.generatePDF = async () => {
        if (++count === 2) throw new Error('Printing failed');
        return { _id: new ObjectId(), filetype: 'pdf' };
      };
      expect((await publish(_id)).data.delivery).to.deep.equal({ created: 1, failures: 1 });
      const url = c.base + '/fundraising/' + _id + '/send';
      const retry = await api('POST', url, { token, body: { index: 0 } });
      expect(retry.data).to.deep.equal({ created: 1, failures: 0 });
      expect(count).to.equal(3);
      expect((await get(_id)).splits[0].entries.every(entry => entry.document)).to.equal(true);
    } finally {
      documents.generatePDF = original;
    }
  });

  it('Should make later the document of a call which failed, and notify once an owner of several lots', async () => {
    const { default: container } = await import('../../container.js');
    const { ObjectId } = await import('mongodb');
    const documents = container.get('document');
    const service = container.get('fundraising');
    const owner = await createUser();
    for (const estate of c.estates.slice(0, 2)) {
      await api('POST', c.base + '/estate/' + estate._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    }
    const { _id } = await create({ splits: 2 });
    const generatePDF = documents.generatePDF;
    const getDocuments = async () => (await get(_id)).splits.flatMap(({ entries }) => entries).filter(({ document }) => document).length;
    try {
      documents.generatePDF = async () => { throw new Error('No browser'); };
      expect((await publish(_id)).data.delivery.failures).to.equal(1);
      expect(await service.confirmDueCalls()).to.be.greaterThan(0);
      expect(await getDocuments()).to.equal(0);
      documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
      expect(await service.confirmDueCalls()).to.equal(0);
      expect(await getDocuments()).to.equal(2);
      const issued = (await get(_id)).splits.flatMap(split => split.entries).filter(entry => entry.document);
      expect(new Set(issued.map(entry => entry.document)).size).to.equal(1);
      expect(JSON.stringify(await get(_id))).not.to.contain('pending');
    } finally {
      documents.generatePDF = generatePDF;
    }
    await container.get('notification').pushNotificationToAllUsers({ title: 'notif.once', description: 'notif.once', condo: c.condo._id, category: 'other' });
    expect(await context.db.collection('notifications').countDocuments({ user: new ObjectId(owner._id), title: 'notif.once' })).to.equal(1);
  });

  it('Should give to the co-owners the association shown on their calls', async () => {
    const owner = await createUser();
    const path = c.base + '/hoa';
    expect((await api('GET', path, { token: owner.token })).status).to.equal(401);
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    const { data } = await api('GET', path, { token: owner.token });
    expect(data).to.have.all.keys('_id', 'name', 'address');
    expect(data.name).to.equal('My HOA');
  });

  it('Should not publish a fundraising that nobody would pay', async () => {
    const { _id } = await create({ splits: 1 });
    for (const estate of c.estates) {
      await api('DELETE', c.base + '/estate/' + estate._id, { token });
    }
    expect((await api('GET', c.base + '/estates', { token })).data).to.deep.equal([]);
    expect((await publish(_id)).status).to.equal(400);
    expect((await get(_id)).state).to.equal('draft');
  });

  it('Should filter the budgets by type and store real amounts', async () => {
    await api('POST', c.base + '/budget', { token, body: { label: 'Roof', type: 'exceptional', amount: '12.345', division: { type: 'fraction' } } });
    const list = async (type) => (await api('GET', c.base + '/budgets?type=' + type, { token })).data;
    expect((await list('exceptional')).map(({ label, amount }) => [label, amount])).to.deep.equal([['Roof', 12.35]]);
    expect(await list('regular')).to.have.length(2);
    const [budget] = await list('exceptional');
    expect((await api('PUT', c.base + '/budget/' + budget._id, { token, body: { ...budget, amount: '20.5' } })).status).to.equal(200);
    expect((await list('exceptional'))[0].amount).to.equal(20.5);
    expect((await api('POST', c.base + '/budget', { token, body: { label: 'Empty', type: 'regular', division: { type: 'fraction' } } })).data.amount).to.equal(0);
  });

  it('Should update a guest', async () => {
    const { default: container } = await import('../../container.js');
    const guests = container.get('guest');
    const contact = { firstname: 'Jane', lastname: 'Doe', email: 'jane@test.com' };
    const { _id, invitcode } = await guests.create({ contact });
    await guests.update(_id.toString(), { _id: _id.toString(), contact: { ...contact, firstname: 'Mary' } });
    const stored = await context.db.collection('guests').findOne({ _id });
    expect(stored.contact.firstname).to.equal('Mary');
    expect(stored.invitcode).to.equal(invitcode);
  });
});
