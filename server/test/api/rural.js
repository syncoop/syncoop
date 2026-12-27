import { expect } from 'chai';
import { expectCode } from '../books.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

const tenants = [{ firstname: 'Ferdinand', lastname: 'Farmer' }];

describe('Rural lease', () => {
  let getMonthlyCall, s, land;
  const lease = (values) => s.f('POST', '/lease', { property: land._id, kind: 'rural', tenants, startdate: YEAR + '-01-01', rent: 3000, charges: 100, deposit: 0, paymentday: 1, paymentmonths: [11], ...values });
  const get = async ({ data }) => (await s.f('GET', '/lease/' + data._id)).data;

  before(async () => {
    ({ getMonthlyCall } = await import('../../services/scirules.js'));
    s = await createSCI();
    land = (await s.f('POST', '/property', { label: 'Terres', type: 'other' })).data;
  });

  it('Should divide the rent of a year between the payments, after the months they are for', () => {
    const plan = { startdate: '2024-11-11', enddate: '2033-11-10', paymentday: 11, terms: [{ date: '2024-11-11', rent: 1000, charges: 0 }] };
    const getAll = (paymentmonths) => Array.from({ length: 12 * 11 }, (_, index) => getMonthlyCall({ ...plan, paymentmonths }, new Date(Date.UTC(2024, index, 1)).toISOString().slice(0, 7))).filter(Boolean);
    const yearly = getAll([11]);
    expect(yearly.map(({ period, rent }) => [period, rent])).to.eql(Array.from({ length: 9 }, (_, index) => [2025 + index + '-11', 1000]));
    expect(yearly[0].covers).to.eql({ fromdate: new Date('2024-11-11T00:00:00.000Z'), todate: new Date('2025-11-10T00:00:00.000Z') });
    // Three payments: the cents are not lost, and the first one is not for a whole period
    const several = getAll([10, 2, 6]);
    expect(several.slice(0, 4).map(({ period }) => period)).to.eql(['2025-02', '2025-06', '2025-10', '2026-02']);
    expect(several[0].rent).to.be.below(333.33);
    expect(several.slice(1, 4).map(({ rent }) => rent)).to.eql([333.33, 333.34, 333.33]);
    // The last one is after the end of the lease
    expect(several.at(-1).period).to.equal('2034-02');
    expect(several.at(-1).covers.todate).to.eql(new Date('2033-11-10T00:00:00.000Z'));
  });

  it('Should check its payments and its index', async () => {
    expectCode(await lease({ paymentmonths: undefined }), 'lease_paymentmonths');
    expectCode(await lease({ kind: 'other' }), 'lease_paymentmonths');
    expectCode(await lease({ property: s.property._id }), 'lease_kind');
    expect((await lease({ paymentmonths: [13] })).status).to.equal(400);
    expectCode(await lease({ index: { type: 'ILC', quarter: '2025-T1', value: 100 } }), 'lease_index');
    expectCode(await lease({ index: { type: 'INF', quarter: '2025-T1', value: 100 } }), 'lease_index');
    expectCode(await lease({ kind: 'other', paymentmonths: undefined, index: { type: 'INF', quarter: '2025', value: 100 } }), 'lease_index');
  });

  it('Should call the rent once a year, and follow the index', async () => {
    const created = await lease({ index: { type: 'INF', quarter: String(YEAR), value: 100 } });
    expect(created.status, JSON.stringify(created.data)).to.equal(200);
    const found = await get(created);
    const first = found.calls[0];
    expect(first).to.include({ period: YEAR + '-11', rent: 2498.63, charges: 83.29 }); // 304 days
    expect(first.duedate.slice(0, 10)).to.equal(YEAR + '-11-01');
    expect(found.calls.filter(({ period }) => period.startsWith(YEAR + '-'))).to.have.length(1);
    expect(found.usual).to.equal(3100);
    expect(found.renewal.enddate.slice(0, 10)).to.equal(YEAR + 8 + '-12-31');
    expect(found.renewal.notice.slice(0, 10)).to.equal(YEAR + 7 + '-06-30');
    // The accounts have it when it is due
    expect(first.entry).to.be.a('string');
    const date = NEXT + 1 + '-01-01';
    expectCode(await s.f('PUT', '/lease/' + found._id + '/revision', { date, quarter: NEXT + '-T1', value: 110 }), 'revision_quarter');
    const revised = await s.f('PUT', '/lease/' + found._id + '/revision', { date, quarter: String(NEXT), value: 110 });
    expect(revised.data, JSON.stringify(revised.data)).to.include({ rent: 3300, previous: 3000 });
  });

  it('Should not write its contract, nor change its kind', async () => {
    const { data } = await lease();
    expectCode(await s.f('POST', '/lease/' + data._id + '/letter', { kind: 'lease', values: {} }), 'letter_rural');
    expectCode(await s.f('PUT', '/lease/' + data._id, { tenants, paymentday: 1, deposit: 0, kind: 'other' }), 'lease_rural');
    expect((await s.f('PUT', '/lease/' + data._id, { tenants, paymentday: 9, deposit: 0, note: 'Parcelle A 12' })).status).to.equal(200);
    expect(await get({ data })).to.include({ kind: 'rural', paymentday: 1, note: 'Parcelle A 12' });
  });
});
