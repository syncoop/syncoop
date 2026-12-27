import { expect } from 'chai';
import { getBooks } from '../books.js';
import { api, createCondominium } from '../helpers.js';
import { createSCI } from '../sci.js';

describe('Meters', () => {
  let c, ids;
  const call = (method, path, body) => api(method, c.base + '/meters' + path, { token: c.admin.token, body });
  const read = (date, ...values) => call('POST', '/readings', { date, values: values.map((value, index) => ({ meter: ids[index], ...(typeof value === 'object' ? value : { value }) })) });
  const use = (from, to) => call('GET', '/consumption?type=water_cold&from=' + from + '&to=' + to);
  before(async () => {
    c = await createCondominium(new Date('2025-01-01'));
    ids = [];
    for (const [number, target] of [['A', c.estates[0]._id], ['B', c.estates[1]._id], ['MAIN', undefined]]) {
      const { data, status } = await call('POST', '', { type: 'water_cold', number, target });
      expect(status, JSON.stringify(data)).to.equal(200);
      ids.push(data._id);
    }
  });

  it('Should refuse a value lower than the previous one, and save nothing then', async () => {
    expect((await read('2025-01-01', 100, 50, 1000)).data).to.eql({ saved: 3 });
    const refused = await read('2025-07-01', 130, 40);
    expect(refused.data).to.deep.include({ code: 'reading_lower', details: { number: 'B' } });
    expect((await call('GET', '')).data[0].readings).to.have.length(1);
    expect((await read('2999-01-01', 200)).status).to.equal(400);
  });

  it('Should count a replaced meter, and correct a reading', async () => {
    await read('2025-07-01', { value: 130, reset: 0 }, 60, 1045);
    await read('2025-12-31', 20, 61, 1100);
    await read('2025-12-31', 20, 80, 1100);
    const { data } = await use('2025-01-01', '2025-12-31');
    expect(data.items.map(({ value }) => value)).to.eql([50, 30]);
    expect(data).to.include({ total: 80, main: 100, unit: 'm³' });
  });

  it('Should divide an expense by what was used', async () => {
    const { data: key, status } = await call('POST', '/key', { type: 'water_cold', from: '2025-01-01', to: '2025-12-31', label: 'Water 2025' });
    expect(status, JSON.stringify(key)).to.equal(200);
    const books = getBooks(c);
    const { status: created } = await api('POST', c.base + '/expense', { token: c.admin.token, body: { category: await books.getCategory(), label: 'Water', fromdate: '2025-06-15', amount: 160, frequency: { type: 'once' }, division: { type: 'key', key: key._id } } });
    expect(created).to.equal(200);
    expect(await books.getBalances((await books.get('/accounting/exercises'))[0]._id)).to.include({ '450-1': -100, '450-2': -60 });
  });

  it('Should keep a fixed part for everybody, such as the one of the heating', async () => {
    const period = { type: 'water_cold', from: '2025-01-01', to: '2025-12-31' };
    const fractions = c.estates.slice(0, 2).map(({ fraction }) => fraction);
    const sum = fractions[0] + fractions[1];
    const { data } = await call('GET', '/consumption?type=water_cold&from=2025-01-01&to=2025-12-31&fixed=30&base=fraction');
    expect(data.shares.map(({ value }) => value)).to.eql([50, 30].map((used, index) => Math.round((used / 80 * 70 + fractions[index] / sum * 30) * 1e6) / 1e6));
    // Somebody without meter still pays the fixed part of the key
    const { data: base } = await api('POST', c.base + '/sharekey', { token: c.admin.token, body: { label: 'Heating', shares: c.estates.map(({ _id }) => ({ item: _id, value: 1 })) } });
    const { data: key, status } = await call('POST', '/key', { ...period, fixed: 30, base: base._id, label: 'Heating 2025' });
    expect(status, JSON.stringify(key)).to.equal(200);
    expect(key.shares).to.have.length(c.estates.length);
    expect(key.shares.reduce((total, { value }) => total + value, 0)).to.be.closeTo(100, 0.001);
    expect((await call('POST', '/key', { ...period, fixed: 100, label: 'x' })).status).to.equal(400);
    expect((await call('POST', '/key', { ...period, fixed: 30, base: '0'.repeat(24), label: 'x' })).data.code).to.equal('key_unknown');
  });

  it('Should say which meters are not read', async () => {
    const { data } = await call('POST', '', { type: 'water_cold', number: 'C', target: c.estates[0]._id });
    expect((await use('2025-01-01', '2025-12-31')).data.missing).to.eql(['C']);
    expect((await call('POST', '/key', { type: 'water_cold', from: '2025-01-01', to: '2025-12-31', label: 'x' })).data.code).to.equal('reading_missing');
    expect((await call('DELETE', '/' + data._id)).status).to.equal(200);
  });

  it('Should not wait for the main meter to divide', async () => {
    const { data } = await call('POST', '', { type: 'water_cold', number: 'NEW-MAIN' });
    await call('POST', '/readings', { date: '2025-12-31', values: [{ meter: data._id, value: 5 }] });
    expect((await use('2025-01-01', '2025-12-31')).data.missing).to.eql([]);
    await call('DELETE', '/' + data._id);
  });

  it('Should do the same for the properties of an SCI', async () => {
    const s = await createSCI();
    const body = { type: 'gas', number: 'G', target: s.property._id };
    expect((await api('POST', s.base + '/meters', { token: s.admin.token, body })).status).to.equal(200);
    expect((await call('POST', '', body)).status).to.equal(400);
  });
});
