import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { api } from '../helpers.js';
import { createSCI } from '../sci.js';

const now = new Date();
/** A day of a month, before or after the current one. */
const at = (months, date = 1) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, date)).toISOString().slice(0, 10);
const tenants = [{ firstname: 'Tina', lastname: 'Tenant', email: 'tina@example.com' }];
const aid = { office: 'caf', claimnumber: '1234567', direct: true, amount: 200 };

describe('Housing benefits of the tenants', () => {
  let s, lease, container;
  const get = async () => (await s.f('GET', '/lease/' + lease._id)).data;
  const create = async (values = {}) => {
    const { status, data } = await s.f('POST', '/lease', { property: s.property._id, kind: 'empty', tenants, startdate: at(-4), rent: 500, charges: 50, deposit: 0, aid, ...values });
    expect(status, JSON.stringify(data)).to.equal(200);
    lease = data;
  };
  const step = (name, done = true) => s.f('PUT', '/lease/' + lease._id + '/aid', { step: name, done });
  const getTasks = async () => (await api('GET', s.base + '/tasks', { token: s.admin.token })).data.suggestions.map(({ type }) => type);
  const pay = (amount, date, payer) => s.operate('rent', amount, { lease: lease._id, date, payer });

  before(async () => {
    ({ default: container } = await import('../../container.js'));
  });
  beforeEach(async () => {
    s = await createSCI();
  });

  it('Should tell when the unpaid rents have to be reported, and when they are paid', async () => {
    await create();
    // 550 are due, less the 200 which the office pays the month after: the limit is reached with the second rent
    const { aidstate: { arrears } } = await get();
    expect(arrears.since.slice(0, 10)).to.equal(at(-3, 2));
    expect(arrears.limit.slice(0, 10)).to.equal(at(-1, 2));
    expect(arrears.months[0]).to.deep.equal({ label: at(-4).slice(0, 7), amount: 550 });
    expect(await getTasks()).to.include('aid_arrears');
    await container.get('sci').runDaily();
    await container.get('sci').runDaily();
    const { data: notifications } = await api('GET', '/notification/user?limit=20', { token: s.admin.token });
    expect(notifications.filter(({ title }) => title === 'notif.aidurgent')).to.have.length(1);
    expect(notifications.map(({ title }) => title)).not.to.include('notif.aidarrears');
    expect((await step('settled')).status).to.equal(400);
    expect((await step('arrears')).status).to.equal(200);
    expect((await get()).aidstate.arrears).to.have.property('reported');
    expect(await getTasks()).to.not.include('aid_arrears');
    await pay(550 * 6, at(0));
    expect((await get()).aidstate).to.have.property('settled').and.not.equal(undefined);
    expect(await getTasks()).to.include('aid_settled');
    await step('settled');
    expect(await getTasks()).to.not.include('aid_settled');
    expect((await s.call(s.associate.token)('PUT', '/lease/' + lease._id + '/aid', { step: 'arrears', done: true })).status).to.equal(401);
    expect((await s.call(s.associate.token)('GET', '/lease/' + lease._id)).data.aid).to.not.have.property('claimnumber');
  });

  it('Should wait for the part of the office, and separate it in the documents', async () => {
    await create();
    for (let month = -4; month <= 0; ++month) {
      await pay(350, at(month));
      if (month < 0) {
        await pay(200, at(month + 1), 'aid');
      }
    }
    const { calls, late, own } = await get();
    expect(own).to.equal(350);
    expect(late).to.equal(0);
    expect(calls[0]).to.include({ remaining: 0, aid: 200 });
    expect(calls[4]).to.include({ remaining: 200, pending: 200, awaiting: true });
    // Nothing is claimed for it, neither by a reminder nor by an online payment
    const dues = await container.get('late').getDues({ _id: new ObjectId(s.condo._id), type: 'sci' });
    expect(dues.get(lease._id).due).to.equal(0);
    const documents = container.get('document');
    const generate = documents.generatePDF;
    documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf' });
    try {
      const { status, data } = await s.f('POST', '/lease/' + lease._id + '/letter', { kind: 'notice', call: calls[4]._id });
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(data.values.figures).to.include({ total: 550, aid: 200, office: 'caf' });
      expect((await s.f('POST', '/call/' + calls[4]._id + '/receipt')).data.code).to.equal('receipt_unpaid');
      expect((await s.f('GET', '/call/' + calls[0]._id)).data).to.include({ aid: 200 });
    } finally {
      documents.generatePDF = generate;
    }
  });

  it('Should recognize the payment of the office in the bank account', async () => {
    await create();
    const call = async (method, path, body) => (await api(method, s.base + path, { token: s.admin.token, body })).data;
    const [{ _id: account }] = await call('GET', '/bank');
    const [year, month, date] = at(0).split('-');
    const body = new FormData();
    body.append('file', new Blob(['Date;Libelle;Montant\n' + [date, month, year].join('/') + ';VIR CAF DU BAS RHIN;200,00\n']), 'bank.csv');
    await call('POST', '/bank/account/' + account + '/import', body);
    const [item] = await call('GET', '/bank/account/' + account + '/transactions');
    expect(item.suggestion).to.deep.include({ sure: true, choice: { type: 'lease', parts: [{ target: lease._id, amount: 200 }] } });
    await call('PUT', '/bank/transaction/' + item._id + '/match', { choice: item.suggestion.choice });
    expect((await s.f('GET', '/operations?lease=' + lease._id)).data[0]).to.include({ category: 'rent', payer: 'aid', amount: 200 });
  });

  it('Should follow the departure and the rent of July, only for a dwelling', async () => {
    await create({ startdate: at(-14), enddate: at(-1, 5) });
    expect(await getTasks()).to.include('aid_departure');
    await step('departure');
    expect(await getTasks()).to.not.include('aid_departure');
    await step('departure', false);
    expect(await getTasks()).to.include('aid_departure');
    await s.f('PUT', '/lease/' + lease._id + '/end', { enddate: null });
    const deadlines = (await s.f('GET', '/deadlines')).data.filter(({ type }) => type === 'aid_rent');
    expect(deadlines).to.have.length(1);
    expect(deadlines[0].date.slice(5, 10)).to.equal('12-31');
    const { rent } = (await get()).aidstate;
    expect(!!rent).to.equal(![3, 4, 5].includes(now.getUTCMonth()));
    if (rent) {
      expect(rent).to.include({ rent: 500, charges: 50, done: false });
      await step('rent');
      expect(await getTasks()).to.not.include('aid_rent');
    }
    const shop = (await s.f('POST', '/property', { label: 'Shop', type: 'commercial' })).data;
    expect((await s.f('POST', '/lease', { property: shop._id, kind: 'commercial', tenants, startdate: at(-1), rent: 500, charges: 0, deposit: 0, aid })).status).to.equal(400);
  });
});
