import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { api, createCondominium, localDay } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

const iso = (date) => new Date(date).toISOString().slice(0, 10);
const plus = (days) => iso(localDay(days));

describe('Rentals of an SCI', () => {
  let c, container;
  before(async () => {
    ({ default: container } = await import('../../container.js'));
  });
  beforeEach(async () => {
    c = await createSCI();
  });

  const tenants = [{ firstname: 'Tina', lastname: 'Tenant', email: 'tina@example.com' }];
  const rent = (values = {}) => c.f('POST', '/lease', { property: c.property._id, type: 'empty', tenants, startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 500, ...values });
  const get = async (lease) => (await c.f('GET', '/lease/' + lease._id)).data;
  it('keeps rent balances separate when loading leases together', async () => {
    const { data: other } = await c.f('POST', '/property', { label: 'Second flat', type: 'dwelling' });
    const first = (await rent()).data;
    const second = (await rent({ property: other._id, rent: 700 })).data;
    await c.operate('rent', 100, { lease: first._id, date: YEAR + '-01-02' });
    const { data: leases } = await c.f('GET', '/leases');
    for (const [lease, outstanding] of [[first, 450], [second, 750]]) {
      const row = leases.find(item => item._id === lease._id);
      expect(row.pendingRents[0].amount).to.equal(outstanding);
      expect(row.pendingRents).to.eql((await get(lease)).pendingRents);
    }
  });

  it('records outstanding rents once and rolls back a stale batch', async () => {
    const lease = (await rent()).data;
    await c.operate('rent', 100, { lease: lease._id, date: YEAR + '-01-02' });
    const payments = (await get(lease)).pendingRents.slice(0, 3).map(({ _id, amount, duedate }) => ({
      lease: lease._id, call: _id, amount, date: iso(duedate), label: 'Rent'
    }));
    expect(payments.map(p => p.amount)).to.eql([450, 550, 550]);
    const pay = items => c.f('POST', '/rent-payments', { payments: items });
    expect((await c.call(c.associate.token)('POST', '/rent-payments', { payments })).status).to.equal(401);
    expect((await pay([payments[0], payments[2]])).status).to.equal(422);
    expect((await pay(payments.slice(0, 2))).data).to.eql({ count: 2 });
    expect((await pay(payments)).status).to.equal(422);
    expect((await pay([payments[2]])).data).to.eql({ count: 1 });
    expect((await get(lease)).calls.slice(0, 3).map(call => call.remaining)).to.eql([0, 0, 0]);
  });

  it('archives an external lease PDF privately and only proposes changes', async () => {
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const pdf = await PDFDocument.create();
    pdf.addPage().drawText('Loyer mensuel hors charges : 725,50 EUR\nProvision pour charges : 75 EUR\nDépôt de garantie : 1 450 EUR\nPayable le 5 de chaque mois\nDate de prise d’effet : 01/09/2025', { x: 30, y: 760, size: 12 });
    const lease = (await rent()).data;
    const upload = (bytes, token = c.admin.token) => {
      const body = new FormData();
      body.append('file', new Blob([bytes], { type: 'application/pdf' }), 'lease.pdf');
      return c.call(token)('POST', '/lease/' + lease._id + '/contract', body);
    };
    const bytes = await pdf.save();
    expect((await upload(bytes, c.associate.token)).status).to.equal(401);
    expect((await upload('wrong type')).status).to.equal(422);
    const response = await upload(bytes);
    expect(response.status, JSON.stringify(response.data)).to.equal(200);
    const [letter] = (await c.f('GET', '/lease/' + lease._id + '/letters')).data;
    expect(letter).to.include({ kind: 'lease', imported: true, document: response.data.document });
    expect(letter.values.suggestions).to.eql({ rent: 725.5, charges: 75, deposit: 1450, paymentday: 5, startdate: '2025-09-01' });
    const stored = await container.get('document').getById(c.condo._id, letter.document, { manager: true });
    expect(stored.forusers).to.eql([]);
    const downloaded = await container.get('document').downloadById(c.condo._id, letter.document, { manager: true });
    expect(downloaded.content.equals(Buffer.from(bytes))).to.equal(true);
    const unchanged = await get(lease);
    expect(unchanged.current).to.include({ rent: 500, charges: 50 });
    expect(unchanged.deposit).to.equal(500);
    const scan = await PDFDocument.create();
    scan.addPage();
    expect((await upload(await scan.save())).data.values.suggestions).to.eql({});
    await container.get('document').remove(c.condo._id, letter.document);
    const removed = (await c.f('GET', '/lease/' + lease._id + '/letters')).data.find(item => item._id === letter._id);
    expect(removed).not.to.have.property('document');
    expect(removed.values).not.to.have.property('suggestions');
  });

  it('ignores ambiguous amounts and invalid contract dates', async () => {
    const { readContract } = await import('../../services/leaseimport.js');
    expect(readContract('Loyer : 500 €\nLoyer : 700 €\nDate de prise d’effet : 31/02/2025\nCharges : 80 € par an')).to.eql({});
  });

  const expectCode = ({ status, data }, code) => {
    expect(status, JSON.stringify(data)).to.equal(422);
    expect(data.code).to.equal(code);
  };

  it('Should call the rents until the current month, and only once', async () => {
    const { status, data: lease } = await rent({ paymentday: 5 });
    expect(status, JSON.stringify(lease)).to.equal(200);
    await container.get('sci').runDaily();
    const { calls, late } = await get(lease);
    const periods = calls.map(({ period }) => period);
    expect(new Set(periods).size).to.equal(periods.length);
    expect(periods.slice(0, 2)).to.deep.equal([YEAR + '-01', YEAR + '-02']);
    expect(periods).to.include(iso(Date.now()).slice(0, 7));
    expect(iso(calls[0].duedate)).to.equal(YEAR + '-01-05');
    expect(late).to.equal(calls.filter((call) => call.late).length * 550);
    const drafts = (await c.f('GET', '/operations?lease=' + lease._id)).data;
    expect(drafts.map(({ category, amount, state }) => [category, amount, state])).to.deep.equal([['deposit_in', 500, 'draft']]);
  });

  it('Should notify the managers of a late rent only once', async () => {
    const { data: lease } = await rent();
    await container.get('sci').runDaily();
    await container.get('sci').runDaily();
    const { data } = await (await import('../helpers.js')).api('GET', '/notification/user?limit=10', { token: c.admin.token });
    const found = data.filter(({ route }) => route?.includes(lease._id));
    expect(found).to.have.length(1);
  });

  it('Should give the payments to the oldest rents, with a receipt only when it is entirely paid', async () => {
    const { data: lease } = await rent();
    await c.operate('rent', 800, { lease: lease._id });
    let { calls } = await get(lease);
    expect(calls.slice(0, 3).map(({ paid, remaining }) => [paid, remaining])).to.deep.equal([[550, 0], [250, 300], [0, 550]]);
    expectCode(await c.f('POST', '/call/' + calls[1]._id + '/receipt'), 'receipt_unpaid');

    const documents = container.get('document');
    const generate = documents.generatePDF;
    let generated = 0;
    documents.generatePDF = async () => ({ _id: new ObjectId(), filetype: 'pdf', count: ++generated });
    try {
      const { status, data } = await c.f('POST', '/call/' + calls[0]._id + '/receipt');
      expect(status, JSON.stringify(data)).to.equal(200);
      expect((await c.f('POST', '/call/' + calls[0]._id + '/receipt')).data.receipt).to.equal(data.receipt);
      expect(generated).to.equal(1);
      // The associates do not see it
      const { api } = await import('../helpers.js');
      const names = async (token) => (await api('GET', c.base + '/document', { token })).data.map(({ name }) => name);
      expect(await names(c.associate.token)).to.deep.equal([]);
      expect((await names(c.admin.token))[0]).to.include('Tina Tenant');
    } finally {
      documents.generatePDF = generate;
    }
    // What has a receipt cannot change
    expectCode(await c.f('PUT', '/lease/' + lease._id + '/terms', { date: YEAR + '-01-01', rent: 600, charges: 50 }), 'call_receipted');
    expect((await get(lease)).current.rent).to.equal(500);
    expectCode(await c.f('DELETE', '/lease/' + lease._id), 'lease_used');
  });

  it('Should follow the end and the new terms of the lease', async () => {
    const { data: lease } = await rent();
    expect((await c.f('PUT', '/lease/' + lease._id + '/terms', { date: YEAR + '-03-01', rent: 520, charges: 60 })).status).to.equal(200);
    expect((await c.f('PUT', '/lease/' + lease._id + '/end', { enddate: YEAR + '-04-15' })).status).to.equal(200);
    let { calls, active } = await get(lease);
    expect(active).to.equal(false);
    expect(calls.map(({ rent, charges }) => [rent, charges])).to.deep.equal([[500, 50], [500, 50], [520, 60], [260, 30]]);
    await c.f('PUT', '/lease/' + lease._id + '/end', { enddate: null });
    ({ calls } = await get(lease));
    expect(calls[3]).to.include({ rent: 520, charges: 60 });
    expect(calls.length).to.be.greaterThan(11);
    expect((await c.f('PUT', '/lease/' + lease._id + '/end', { enddate: (YEAR - 1) + '-01-01' })).status).to.equal(400);
  });

  it('Should respect the legal limits of the deposit and of the revision', async () => {
    expectCode(await rent({ deposit: 501 }), 'deposit_limit');
    const index = { type: 'IRL', quarter: (YEAR - 1) + '-T3', value: 144.51 };
    const { status, data: lease } = await rent({ index });
    expect(status, JSON.stringify(lease)).to.equal(200);
    const revise = (values) => c.f('PUT', '/lease/' + lease._id + '/revision', { quarter: YEAR + '-T3', value: 145.77, date: plus(0), ...values });
    expectCode(await revise({ date: YEAR + '-12-31' }), 'revision_early');
    expectCode(await revise({ quarter: YEAR + '-T2' }), 'revision_quarter');
    expectCode(await revise({ quarter: (YEAR - 1) + '-T3' }), 'revision_quarter');
    const { data } = await revise();
    expect(data).to.deep.equal({ rent: 504.36, previous: 500 });
    expectCode(await revise({ quarter: NEXT + '-T3' }), 'revision_early');
    await c.f('PUT', '/property/' + c.property._id, { label: 'Flat', type: 'dwelling', energyclass: 'G' });
    const { data: other } = await rent({ index });
    expectCode(await c.f('PUT', '/lease/' + other._id + '/revision', { quarter: YEAR + '-T3', value: 145.77, date: plus(0) }), 'revision_energy');
  });

  it('skips only the displayed annual rent reminder and keeps manual revision available', async () => {
    const index = { type: 'IRL', quarter: (YEAR - 1) + '-T3', value: 144.51 };
    const lease = (await rent({ index })).data;
    const reminder = async () => (await api('GET', c.base + '/tasks', { token: c.admin.token })).data.suggestions
      .find(item => item.target === lease._id && item.type === 'rent_revision');
    const { date } = await reminder();
    const path = '/lease/' + lease._id + '/skip-revision';
    expect((await c.call(c.associate.token)('PUT', path, { date })).status).to.equal(401);
    expect((await c.f('PUT', path, { date })).status).to.equal(200);
    expect((await reminder())?.date).to.not.equal(date);
    expect((await c.f('PUT', path, { date })).status).to.equal(422);
    const updated = await get(lease);
    expect(updated.nextrevision).to.equal(date);
    expect(updated.index).to.deep.include(index);
    expect(updated.current.rent).to.equal(500);
    const rentals = container.get('rental');
    const stored = { ...updated, skippedRevision: new Date(date) };
    const next = new Date(Date.UTC(NEXT + 1, 0, 1));
    const before = days => new Date(next.getTime() - days * 86400000);
    expect(rentals.getRevisionReminder(stored, c.property, before(31))).to.equal(undefined);
    expect(rentals.getRevisionReminder(stored, c.property, before(30))).to.eql(next);
    expect(rentals.getRevisionReminder({ ...stored, enddate: before(1) }, c.property, before(30))).to.equal(undefined);
  });

  it('Should propose the published index and the charges, and change both together', async () => {
    const { readSeries } = await import('../../modules/insee/index.js');
    const getXml = (id, ...values) => '<Series IDBANK="' + id + '" TITLE_FR="A > B">' + values.map(([period, value]) => '<Obs TIME_PERIOD="' + period + '" OBS_VALUE="' + value + '"/>').join('') + '</Series>';
    const service = container.get('rentindex');
    let isDown = false;
    service.fetchIndexes = async () => {
      if (isDown) {
        throw new Error('down');
      }
      return readSeries(getXml('001515333', [NEXT + '-Q3', 148.06], [YEAR + '-Q3', 145.77], [YEAR + '-Q2', 146.68], [(YEAR - 1) + '-Q3', 144.51], ['2019-Q1', 129.38])
        + getXml('010760507', [YEAR + '-Q3', 143], ['2019-Q1', 129.38]) + getXml('000000001', [YEAR + '-Q3', 1]));
    };
    service.expires = 0;
    try {
      const { data: lease } = await rent({ index: { type: 'IRL', quarter: (YEAR - 1) + '-T3', value: 144.51 } });
      const getTasks = async () => (await api('GET', c.base + '/tasks', { token: c.admin.token })).data.suggestions.filter(({ target }) => target === lease._id).map(({ type }) => type);
      expect(await getTasks()).to.include('rent_revision').and.not.include('rent_charges');
      await c.operate('property_tax', 900, { property: c.property._id, recoverable: 720 });
      expect(await getTasks()).to.include('rent_charges');
      const { status, data } = await c.f('GET', '/lease/' + lease._id + '/adjustment');
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(data).to.deep.include({ blocked: false, index: { quarter: NEXT + '-T3', value: 148.06 }, charges: { year: YEAR, costs: 720, provision: 60 } });
      const indexes = await c.f('GET', '/rentindexes');
      expect(indexes.status).to.equal(200);
      expect(indexes.data[1].region).to.equal('corsica');
      expect(indexes.data[1].values[YEAR + '-T3']).to.equal(143);
      expect(iso(data.date)).to.equal(NEXT + '-01-01');
      const revise = (charges) => c.f('PUT', '/lease/' + lease._id + '/revision', { ...data.index, date: plus(0), charges });
      expect((await revise(-1)).status).to.equal(400);
      expect((await revise(60)).data).to.deep.equal({ rent: 512.28, previous: 500 });
      expect((await get(lease)).terms.at(-1)).to.include({ rent: 512.28, charges: 60 });
      await c.f('POST', '/lease/' + lease._id + '/charges', { year: YEAR });
      expect(await getTasks()).to.not.include('rent_charges').and.not.include('rent_revision');

      // Several series have this value, or none
      expect(await service.getNext({ type: 'IRL', quarter: '2019-T1', value: 129.38 })).to.equal(undefined);
      expect(await service.getNext({ type: 'IRL', quarter: YEAR + '-T3', value: 145 })).to.equal(undefined);
      expect(await service.getNext({ type: 'INF', quarter: String(YEAR), value: 120 })).to.equal(undefined);
      // The last known values are kept
      isDown = true;
      service.expires = 0;
      expect(await service.getNext({ type: 'IRL', quarter: YEAR + '-T3', value: 145.77 })).to.deep.equal({ quarter: NEXT + '-T3', value: 148.06 });
      expect((await c.call(c.associate.token)('GET', '/lease/' + lease._id + '/adjustment')).status).to.equal(401);
    } finally {
      delete service.fetchIndexes;
      service.expires = 0;
      service.series = [];
    }
  });

  it('Should settle the charges for the days of the tenant', async () => {
    const { data: lease } = await rent({ startdate: YEAR + '-07-02' }); // 183 days
    const { data: garage } = await c.f('POST', '/property', { label: 'Garage', type: 'parking' });
    const { api } = await import('../helpers.js');
    const { data: key, status } = await api('POST', c.base + '/sharekey', { token: c.admin.token, body: { label: 'Water', shares: [{ item: c.property._id, value: 3 }, { item: garage._id, value: 1 }] } });
    expect(status, JSON.stringify(key)).to.equal(200);
    await c.operate('property_tax', 900, { property: c.property._id, recoverable: 365 });
    await c.operate('utilities', 976, { key: key._id, recoverable: 976 });
    const { data: statement } = await c.f('GET', '/lease/' + lease._id + '/charges/' + YEAR);
    const days = 183, total = statement.total;
    const costs = Math.round(365 * days / total * 100 + 732 * days / total * 100) / 100;
    expect(statement.days).to.equal(days);
    expect(statement.items.map(({ amount }) => amount)).to.deep.equal([365, 732]);
    expect(statement.costs).to.be.closeTo(costs, 0.011);
    expect(statement.provisions).to.equal(298.39); // 30 days of July, then five months
    const { data: call } = await c.f('POST', '/lease/' + lease._id + '/charges', { year: YEAR });
    expect(call).to.include({ type: 'settlement', rent: 0, charges: statement.balance });
    expectCode(await c.f('POST', '/lease/' + lease._id + '/charges', { year: YEAR }), 'settlement_refused');
    expect((await c.f('DELETE', '/call/' + call._id)).status).to.equal(200);
    expect((await c.f('GET', '/lease/' + lease._id + '/charges/' + YEAR)).data.done).to.equal(false);
  });

  it('Should remind the tenants by email', async () => {
    const { data: unknown } = await rent({ tenants: [{ firstname: 'No', lastname: 'Address' }] });
    const remind = (target, kind = 'friendly') => api('POST', c.base + '/late', { token: c.admin.token, body: { targets: [target], kind } });
    expectCode(await remind(unknown._id), 'reminder_unsent');
    const { data: lease } = await rent();
    const contact = container.get('externalcontact');
    const { canSend, sendPaymentReminder } = contact;
    const sent = [];
    contact.canSend = () => true;
    contact.sendPaymentReminder = async (tenant, values) => sent.push([tenant.email, values.total]);
    try {
      expect((await remind(lease._id)).data.done).to.have.length(1);
      expectCode(await remind(lease._id), 'reminder_recent');
    } finally {
      contact.canSend = canSend;
      contact.sendPaymentReminder = sendPaymentReminder;
    }
    const { late } = await get(lease);
    expect(sent).to.deep.equal([['tina@example.com', late]]);
    const { data: account } = await api('GET', c.base + '/late/' + lease._id, { token: c.admin.token });
    expect(account.history.map(({ kind, amount }) => [kind, amount])).to.eql([['friendly', late]]);
  });

  it('Should not use the property of a condominium or of another SCI', async () => {
    const other = await createSCI();
    expect((await rent({ property: other.property._id })).status).to.equal(400);
    const condo = await createCondominium();
    expect((await rent({ property: condo.estates[0]._id })).status).to.equal(400);
    expect((await rent({ tenants: [] })).status).to.equal(400);
    expect((await rent({ rent: -1, deposit: 0 })).status).to.equal(400);
  });
});
