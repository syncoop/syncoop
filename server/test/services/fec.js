import { expect } from 'chai';
import { fecColumns, validateFec } from '../../services/fec.js';

describe('Syncoop FEC validation', () => {
  const date = '20240229';
  const entry = (number = '1', amount = '10,01') => [
    ['AN', 'Opening', number, date, '411000', 'Tenants', '411-1', 'Alice', 'P' + number, date, 'Rent', amount, '0,00', '', '', date, '', ''],
    ['AN', 'Opening', number, date, '512000', 'Bank', '', '', 'P' + number, date, 'Rent', '0,00', amount, '', '', date, '', '']
  ];
  const file = (rows, separator = '\t') => [fecColumns, ...rows].map(row => row.join(separator)).join('\r\n') + '\r\n';
  const codes = (rows, options) => validateFec(file(rows), options).issues.map(i => i.code);

  it('accepts BOM, tabs or pipes, leap days and exact cent balances', () => {
    const balances = new Map([['411000/411-1', 1001], ['512000/', -1001]]);
    for (const delimiter of ['|', '\t']) {
      expect(validateFec('\uFEFF' + file(entry(), delimiter), { trial: balances, opening: balances }).valid).to.equal(true);
    }
  });

  it('detects opposite errors even when the file balances globally', () => {
    const rows = [...entry(), ...entry('2')];
    rows[0][11] = '10,02';
    rows[2][11] = '10,00';
    expect(validateFec(file(rows)).issues.map(i => [i.code, i.line])).to.deep.equal([['unbalanced', 2], ['unbalanced', 4]]);
  });

  it('checks headers, empty exports, width and report size', () => {
    expect(validateFec(file(entry()).replace('Debit', 'Credit')).issues[0].code).to.equal('header');
    expect(codes([])).to.deep.equal(['empty']);
    const report = validateFec(file(Array(120).fill(['short'])));
    expect(report.count).to.equal(120);
    expect(report.issues).to.have.length(100);
    expect(report.issues[0].code).to.equal('columns');
  });

  for (const [index, value, code] of [
    [8, '', 'required'], [3, '20230229', 'date'], [14, '20241301', 'date'],
    [7, '', 'pair'], [13, 'A', 'pair'], [16, '1,00', 'pair'], [4, 'x', 'account'],
    [11, '10.01', 'amount'], [11, '-10,01', 'amount'], [11, '0,00', 'amount'], [12, '0,01', 'amount']
  ]) {
    it('flags ' + fecColumns[index] + ' = "' + value + '"', () => {
      const rows = entry();
      rows[0][index] = value;
      expect(codes(rows)).to.include(code);
    });
  }

  it('flags a balanced entry copied immediately after itself', () => {
    expect(codes([...entry(), ...entry()])).to.deep.equal(['duplicate']);
  });

  it('checks sequence, repeated entries, inconsistent auxiliaries and validation order', () => {
    const later = entry('3');
    later[0][7] = 'Bob';
    later.forEach(row => { row[15] = '20240228'; });
    expect(codes([...entry(), ...later, ...entry()])).to.include.members(['sequence', 'duplicate', 'inconsistent', 'chronology']);
  });

  it('reports missing ledger rows and differences by auxiliary even with identical main totals', () => {
    const other = new Map([['411000/411-2', 1001], ['512000/', -1001]]);
    expect(codes(entry(), { trial: other, opening: other, ledger: [], from: '20240301' }))
      .to.include.members(['ledger', 'opening', 'trial', 'period']);
    expect(validateFec(file(entry())).openingChecked).to.equal(false);
  });
});
