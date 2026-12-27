import { expect } from 'chai';
import { api, createCondominium } from '../helpers.js';
import { createSCI } from '../sci.js';

describe('Import of the meter readings', () => {
  let c;
  const send = (path, lines, fields = {}, target = c) => {
    const body = new FormData();
    Object.entries(fields).forEach(([key, value]) => body.append(key, value));
    body.append('file', new Blob([lines.join('\n')]), 'readings.csv');
    return api('POST', target.base + '/meters/import' + path, { token: target.admin.token, body });
  };
  const getAll = async (target = c) => (await api('GET', target.base + '/meters', { token: target.admin.token })).data;
  before(async () => {
    c = await createCondominium(new Date('2025-01-01'));
    const { data } = await api('POST', c.base + '/meters', { token: c.admin.token, body: { type: 'water_cold', number: 'A-001', target: c.estates[0]._id } });
    await api('POST', c.base + '/meters/readings', { token: c.admin.token, body: { date: '2025-01-01', values: [{ meter: data._id, value: 100 }] } });
  });

  it('Should show what would be saved, and save nothing yet', async () => {
    const lines = ['Relevé annuel;;;;', 'N° compteur;Type;Lot;Date de relevé;Nouvel index;Estimé', 'a001;Eau froide;1;31/12/2025;150,125;oui', 'B2;ECS;2;31/12/2025;12;', 'C3;;2;31/12/2025;5;', 'D4;Eau froide;99;31/12/2025;5;', 'A001;;1;31/12/2025;160;', 'B2;ECS;2;31/12/2999;12;', 'E5;Gaz;;31/12/2025;abc;', 'Total;;;;167;'];
    const { data, status } = await send('/preview', lines);
    expect(status, JSON.stringify(data)).to.equal(200);
    expect(data.lines.map(({ line, error }) => [line, error])).to.eql([[3, undefined], [4, undefined], [5, 'type'], [6, 'lot'], [7, 'twice'], [8, 'future'], [9, 'value']]);
    expect(data).to.deep.include({ count: 2, meters: 1, missing: { date: false, type: true } });
    // Three decimals, unlike an amount
    expect(data.lines[0]).to.include({ value: 150.125, type: 'water_cold', unit: 'm³', new: false });
    expect(await getAll()).to.have.length(1);
    expect((await send('/preview', lines, { type: 'water_hot' })).data).to.include({ count: 3, meters: 2 });
    expect((await send('/preview', ['Lot;Solde', '1;5'])).data.code).to.equal('meter_columns');
  });

  it('Should save the readings with the start of their period, and correct them the second time', async () => {
    const lines = ['Numéro;Type;Lot;Date ancien index;Ancien index;Index', 'A001;;;01/01/2025;999;150', 'B2;ECS;2;01/01/2025;10,5;12,25', 'MAIN;Eau froide;;;;900'];
    expect((await send('/preview', lines)).data).to.deep.include({ count: 0, missing: { date: true, type: false } });
    expect((await send('', lines)).data.code).to.equal('meter_nothing');
    const { data, status } = await send('', lines, { date: '2025-12-31' });
    expect(status, JSON.stringify(data)).to.equal(200);
    expect(data).to.eql({ saved: 4, meters: 2, skipped: 0 });
    const all = await getAll();
    const [a, b, main] = ['A-001', 'B2', 'MAIN'].map((number) => all.find((meter) => meter.number === number));
    // The reading which was already there is not replaced by the start of the period
    expect(a.readings.map(({ value }) => value)).to.eql([100, 150]);
    expect(b).to.include({ type: 'water_hot', target: c.estates[1]._id });
    expect(b.readings.at(-1).used).to.equal(1.75);
    expect(main.target).to.equal(undefined);
    const again = await send('/preview', lines, { date: '2025-12-31' });
    expect(again.data).to.include({ count: 3, meters: 0 });
    expect(again.data.lines.every(({ replaced }) => replaced)).to.equal(true);
  });

  it('Should leave out an index lower than the one before, or higher than the one after', async () => {
    const lines = ['Compteur;Date;Index', 'A001;30/06/2025;155', 'A001;31/12/2026;140', 'B2;30/06/2025;11'];
    const { data } = await send('/preview', lines);
    // The second one is lower too, once its day has come
    expect(data.lines[0].error).to.equal('lower');
    expect(data.lines[1].error).to.be.oneOf(['future', 'lower']);
    expect(data.lines[2].error).to.equal(undefined);
    expect((await send('', lines)).data).to.include({ saved: 1, skipped: 2 });
  });

  it('Should find the properties of an SCI by their name, and check the rights', async () => {
    const s = await createSCI();
    const lines = ['PDL;Bien;Type;Date;Index', '123;' + s.property.label.toUpperCase() + ';Electricité;31/12/2025;10'];
    expect((await send('', lines, {}, s)).data).to.include({ saved: 1, meters: 1 });
    expect((await getAll(s))[0]).to.include({ target: s.property._id, type: 'electricity' });
    expect((await send('', lines, {}, { base: c.base, admin: s.admin })).status).to.equal(401);
  });
});
