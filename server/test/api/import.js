import { crc32 } from 'node:zlib';
import { expect } from 'chai';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { YEAR, createSCI } from '../sci.js';

/** The smallest spreadsheet: files which are not compressed, with the texts in the cells. */
function createXlsx(rows) {
  const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const cells = rows.map((row, y) => `<row r="${y + 1}">` + row.map((value, x) => (typeof value === 'number'
    ? `<c r="${String.fromCharCode(65 + x)}${y + 1}"><v>${value}</v></c>` : `<c r="${String.fromCharCode(65 + x)}${y + 1}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`)).join('') + '</row>').join('');
  const files = {
    '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Lots" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${cells}</sheetData></worksheet>`
  };
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const [path, content] = [Buffer.from(name), Buffer.from(text)];
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt32LE(crc32(content), 10);
    common.writeUInt32LE(content.length, 14);
    common.writeUInt32LE(content.length, 18);
    common.writeUInt16LE(path.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), common, path, content);
    const end = Buffer.alloc(14);
    end.writeUInt32LE(offset, 10);
    directory.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, end, path);
    offset += 4 + 26 + path.length + content.length;
  }
  const list = Buffer.concat(directory);
  const last = Buffer.alloc(18);
  last.writeUInt16LE(5, 4);
  last.writeUInt16LE(5, 6);
  last.writeUInt32LE(list.length, 8);
  last.writeUInt32LE(offset, 12);
  return Buffer.concat([...parts, list, Buffer.from('PK\x05\x06', 'latin1'), last]);
}

describe('Import of a condominium', () => {
  let c;
  let books;
  let owner;
  const HEAD = ['Lot', 'Type', 'Surface', 'Tantièmes', 'Occupants', 'Nom', 'Prénom', 'E-mail', 'Téléphone', 'Solde dû', 'Clé Ascenseur'];
  const send = (path, content, balances, mapping, suggest) => {
    const body = new FormData();
    body.append('file', new Blob([content]), 'lots.xlsx');
    if (mapping) body.append('mapping', JSON.stringify(mapping));
    if (suggest) body.append('suggest', '1');
    if (balances) body.append('balances', JSON.stringify(balances));
    return api('POST', c.base + path, { token: c.admin.token, body });
  };

  before(async () => {
    c = await createCondominium();
    books = getBooks(c);
    owner = await createUser();
  });

  it('previews custom headers and uses the same mapping at import', async () => {
    const file = 'Ref;Parts A;Client;Reste;Clé Garage\n12;1000;Martin;25;20';
    const { data } = await send('/import/preview', file, null, null, true);
    expect(data.incomplete).to.equal(true);
    const mapping = { start: 0, fields: ['num', 'fraction', 'lastname', 'balance', null] };
    expect((await send('/import/preview', file, null, mapping)).data.totals.balance).to.equal(25);
    expect((await send('/import', file, { 105: 25 }, { start: 0, fields: ['num', 'fraction', 'num', null, null] })).status).to.equal(400);
    const previous = c;
    c = await createCondominium();
    try {
      expect((await send('/import', file, { 105: 25 }, mapping)).status).to.equal(200);
    } finally { c = previous; }
  });

  it('Should explain what to correct', async () => {
    const { data } = await send('/import/preview', [HEAD.join(';'), '1;appartement;45,5;600;2;Martin;Léa;pas une adresse;;0;', '1;cave;;0;;;;;;;', 'A2;cave;;0;;;;;;;', '3;fusée;;0;;;;;;12;x', 'Total;;;600;;;;;;;'].join('\n'));
    expect(data.errors.map(({ line, code }) => [line, code])).to.deep.equal([[2, 'email'], [3, 'twice'], [4, 'num'], [5, 'type'], [5, 'owner'], [5, 'key']]);
    expectCode(await send('/import', HEAD.join(';') + '\n1;cave;;0;;;;;;;\nA;cave;;0;;;;;;;'), 'import_errors');
    expectCode(await send('/import/preview', 'a;b\n1;2'), 'import_columns');
    expectCode(await send('/import/preview', 'PK nothing'), 'import_file');
  });

  it('Should create the lots, the owners and the balances from a spreadsheet', async () => {
    const rows = [
      ['Copropriété du Test'], HEAD,
      [1, 'Appartement', 45.5, 550, 2, 'Doe', 'John', owner.email, '', 120.5, 3], [2, 'Cave', 5, 50, 0, 'Doe', 'John', owner.email, '', 0, ''],
      [3, 'Appartement', 60, 390, 1, 'Durand', 'Léa', '', '06 12 34 56 78', -20, 5], [4, 'Parking', 12, 10, '', 'Durand', 'Léa', '', '', 0, '']
    ];
    const file = createXlsx(rows);
    const { data: preview } = await send('/import/preview', file);
    expect(preview.errors).to.deep.equal([]);
    expect(preview).to.deep.include({ used: false, keys: ['Ascenseur'], totals: { lots: 4, owners: 2, users: 1, fraction: 1000, balance: 100.5 } });
    const refused = await send('/import', file, { 512: 1000, 105: 400 });
    expectCode(refused, 'import_balance');
    expect(refused.data.details).to.deep.equal({ difference: 700.5 });
    expect((await send('/import', file, { 601: 1 })).status).to.equal(400);
    const done = await send('/import', file, { 512: 1000, 105: 400, 103: 600, 401: 100.5 });
    expect(done.data).to.deep.equal({ lots: 4, owners: 2 });
    expect(await books.getBalances()).to.deep.equal({ '512-01': -1000, 105: 400, 103: 600, 401: 100.5, '450-1': -120.5, '450-3': 20 });
    const estates = (await books.get('/estates')).sort((a, b) => a.num - b.num);
    expect(estates.map(({ num, type, fraction }) => [num, type, fraction])).to.deep.equal([[1, 'appartment', 550], [2, 'cellar', 50], [3, 'appartment', 390], [4, 'parking_space', 10]]);
    expect(estates[0].owners[0].user).to.equal(owner._id);
    expect(estates[2].owners[0].guest).to.equal(estates[3].owners[0].guest);
    expect((await books.get('/sharekeys'))[0].shares.map(({ value }) => value)).to.deep.equal([3, 5]);
    expect((await api('GET', c.base + '/estates', { token: owner.token })).status).to.equal(200);
    expectCode(await send('/import', file, {}), 'import_used');
  });
});

describe('Opening balances of an SCI', () => {
  it('Should record what existed before, then remove it', async () => {
    const s = await createSCI({ regime: 'is' });
    const { data: loan } = await s.f('POST', '/loan', { label: 'Loan', property: s.property._id, amount: 60000, rate: 0, months: 60, firstdate: YEAR - 1 + '-01-05' });
    const { data: lease } = await s.f('POST', '/lease', { property: s.property._id, tenants: [{ firstname: 'Tom', lastname: 'Tenant' }], startdate: YEAR - 1 + '-02-01', rent: 500, charges: 0, deposit: 500, paymentday: 1 });
    await s.f('POST', '/asset', { label: 'Land', property: s.property._id, component: 'land', value: 20000, years: 0, startdate: YEAR - 1 + '-01-01' });
    await s.f('POST', '/asset', { label: 'Building', property: s.property._id, component: 'structure', value: 80000, years: 50, startdate: YEAR - 1 + '-01-01' });
    const { data: proposal } = await s.f('GET', '/opening');
    expect(proposal).to.include({ done: false, closed: false });
    expect(proposal.properties).to.deep.equal([{ target: s.property._id, label: 'Flat', land: 20000, amount: 100000 }]);
    expect(proposal.loans).to.deep.equal([{ target: loan._id || (await s.f('GET', '/loans')).data[0]._id, label: 'Loan', amount: 48000 }]);
    expect(proposal.deposits[0]).to.include({ target: lease._id, amount: 500 });
    expect(proposal.capital.map(({ amount }) => amount)).to.deep.equal([600, 400]);
    expect(proposal.depreciation).to.be.closeTo(1600, 5);

    const body = { ...proposal, bank: 5000, currents: [{ ...proposal.currents[0], amount: 50000 }] };
    const { status, data } = await s.f('POST', '/opening', body);
    expect(status, JSON.stringify(data)).to.equal(200);
    const retained = Math.round((5000 + 100000 - proposal.depreciation - 48000 - 500 - 1000 - 50000) * 100) / 100;
    expect(data).to.deep.equal({ retained });
    const [exercise] = (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data;
    const { data: statements } = await s.getStatements(exercise._id);
    const find = (list, code) => list.find((line) => line.code === code)?.amount;
    expect(statements.assetgap).to.equal(0);
    expect([find(statements.assets, '512-01'), find(statements.assets, '211'), find(statements.assets, '213')]).to.deep.equal([5000, 20000, 80000]);
    expect(find(statements.liabilities, '110')).to.equal(retained);
    expect(statements.totals.assets).to.equal(statements.totals.liabilities);
    expect((await s.f('GET', '/lease/' + lease._id)).data.depositpaid).to.equal(500);
    expectCode(await s.f('POST', '/opening', body), 'opening_done');

    expect((await s.f('DELETE', '/opening')).status).to.equal(200);
    const lost = await s.f('POST', '/opening', { ...body, bank: 0, properties: [] });
    expect(lost.data.retained).to.be.below(0);
    const { data: negative } = await s.getStatements(exercise._id);
    expect(find(negative.liabilities, '110')).to.equal(undefined);
    expect(find(negative.liabilities, '119')).to.equal(lost.data.retained);
  });
});
