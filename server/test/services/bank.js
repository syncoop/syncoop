import { expect } from 'chai';

const day = (value) => new Date(value + 'T00:00:00.000Z');
const IBAN = 'FR7630006000011234567890189';
const pick = ({ date, amount, label }) => [date.toISOString().slice(0, 10), amount, label];

describe('Bank files', () => {
  let getMod97, isIban, parseAmount, parseCfonbAmount, parseDate, readStatement, getRuleKey, buildDirectDebits, isCreditorId, toBasicText;
  const read = (content, encoding = 'utf8') => readStatement(Buffer.from(content, encoding));

  before(async () => {
    ({ getMod97, isIban, parseAmount, parseCfonbAmount, parseDate, readStatement } = await import('../../services/bankformats.js'));
    ({ getRuleKey } = await import('../../services/BankService.js'));
    ({ buildDirectDebits, isCreditorId, toBasicText } = await import('../../services/SepaService.js'));
  });

  it('Should read the amounts and the dates', () => {
    expect(['1 234,56', '1.234,56', '-12,5', '1,234.56', '12.00 €', '(5,00)', '+3', '−7,10', 'abc', ''].map(parseAmount)).to.deep.equal([1234.56, 1234.56, -12.5, 1234.56, 12, -5, 3, -7.1, undefined, undefined]);
    expect(['31/12/2026', '2026-12-31', '20261231120000', '31.12.26', '31/02/2026', 'x'].map(parseDate)).to.deep.equal([day('2026-12-31'), day('2026-12-31'), day('2026-12-31'), day('2026-12-31'), undefined, undefined]);
    expect(['0000000012345{', '0000000012345}', '0000000001234E', '0000000001234N'].map((value) => parseCfonbAmount(value, '2'))).to.deep.equal([1234.5, -1234.5, 123.45, -123.45]);
  });

  it('Should check the identifiers', () => {
    expect([IBAN, 'FR7630006000011234567890188', 'DE89370400440532013000', ''].map(isIban)).to.deep.equal([true, false, true, false]);
    const check = String(98 - getMod97('123456FR00')).padStart(2, '0');
    expect(['FR' + check + 'ZZZ123456', 'FR' + check + 'ABC123456', 'FR' + check + 'ZZZ123457', 'FR'].map(isCreditorId)).to.deep.equal([true, true, false, false]);
  });

  it('Should read a CSV file, whatever its columns', () => {
    const debit = read('Compte;12345\nSolde au 31/12/2026;1 000,00\n\nDate;Libellé;Débit euros;Crédit euros\n30/12/2026;"PRLV; EDF";-45,20;\n31/12/2026;VIR ÉMILE;;300,00\n;Total;;\n', 'latin1');
    expect(debit.transactions.map(pick)).to.deep.equal([['2026-12-30', -45.2, 'PRLV; EDF'], ['2026-12-31', 300, 'VIR ÉMILE']]);
    const single = read('\ufeffDate opération,Montant,Libellé,Tiers\r\n2026-12-30,"-45.20",Facture,"EDF ""Pro"""\r\n');
    expect(single.transactions.map(pick)).to.deep.equal([['2026-12-30', -45.2, 'EDF "Pro" Facture']]);
    const both = read('Date;Valeur;Libellé;Débit;Crédit\n30/12/2026;31.12.2026;EDF;45,20;\n');
    expect(both.transactions.map(pick)).to.deep.equal([['2026-12-30', -45.2, 'EDF']]);
    expect(both.transactions[0].valuedate).to.deep.equal(day('2026-12-31'));
    expect(read('Date;Libellé;Valeur\n30/12/2026;EDF;-45,20\n').transactions.map(pick)).to.deep.equal([['2026-12-30', -45.2, 'EDF']]);
    expect(() => read('a;b\n1;2')).to.throw().with.property('code', 'bank_columns');
    expect(() => read('%PDF-1.4')).to.throw().with.property('code', 'bank_format');
  });

  it('Should read an OFX file', () => {
    const result = read('OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><ACCTID>123</BANKACCTFROM><BANKTRANLIST>\n<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261230<TRNAMT>-45,20<FITID>1<NAME>EDF &amp; Cie<MEMO>Facture\n</STMTTRN><STMTTRN><DTPOSTED>20261231000000[+1:CET]<TRNAMT>+300.00<NAME>MARTIN</NAME></STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>1254.80<DTASOF>20261231</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>');
    expect(result.transactions.map(pick)).to.deep.equal([['2026-12-30', -45.2, 'EDF & Cie Facture'], ['2026-12-31', 300, 'MARTIN']]);
    expect(result).to.deep.include({ balance: 1254.8, balancedate: day('2026-12-31'), iban: undefined });
  });

  it('Should read a CAMT.053 file', () => {
    const entry = (sign, amount, status, details) => `<Ntry><Amt Ccy="EUR">${amount}</Amt><CdtDbtInd>${sign}</CdtDbtInd><Sts>${status}</Sts><BookgDt><Dt>2026-12-30</Dt></BookgDt>${details}</Ntry>`;
    const result = read(`<?xml version="1.0"?><n:Document xmlns:n="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><n:BkToCstmrStmt>`.replaceAll('n:', '') + `<Stmt><Acct><Id><IBAN>${IBAN}</IBAN></Id></Acct>
      <Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">1</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>2026-12-29</Dt></Dt></Bal>
      <Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">20.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><Dt><Dt>2026-12-30</Dt></Dt></Bal>
      ${entry('CRDT', '300.00', 'BOOK', `<NtryDtls><TxDtls><Refs><EndToEndId>LOYER12</EndToEndId></Refs><RltdPties><Dbtr><Pty><Nm>Léa Martin</Nm></Pty></Dbtr><DbtrAcct><Id><IBAN>${IBAN}</IBAN></Id></DbtrAcct></RltdPties><RmtInf><Ustrd>Loyer</Ustrd></RmtInf></TxDtls></NtryDtls>`)}
      ${entry('DBIT', '45.20', 'BOOK', '<AddtlNtryInf>PRLV EDF</AddtlNtryInf>')}${entry('DBIT', '1.00', 'PDNG', '')}</Stmt></BkToCstmrStmt></Document>`);
    expect(result.transactions.map(pick)).to.deep.equal([['2026-12-30', 300, 'Léa Martin Loyer'], ['2026-12-30', -45.2, 'PRLV EDF']]);
    expect(result.transactions[0]).to.include({ counterparty: 'Léa Martin', iban: IBAN, reference: 'LOYER12' });
    expect(result).to.deep.include({ iban: IBAN, balance: -20, balancedate: day('2026-12-30') });
  });

  it('Should read a CFONB 120 file', () => {
    const line = (values) => values.reduce((text, [at, value]) => text.slice(0, at - 1) + value + text.slice(at - 1 + value.length), ' '.repeat(120));
    const account = [[3, '30006'], [12, '00001'], [17, 'EUR2'], [22, '12345678901']];
    const content = [
      line([[1, '01'], ...account, [35, '291226'], [91, '0000000010000{']]),
      line([[1, '04'], ...account, [33, '05'], [35, '301226'], [43, '301226'], [49, 'VIR SEPA RECU'], [91, '0000000003000{']]),
      line([[1, '05'], ...account, [35, '301226'], [46, 'NPY'], [49, 'LEA MARTIN']]),
      line([[1, '04'], ...account, [35, '311226'], [43, '311226'], [49, 'PRLV EDF'], [91, '0000000000452}']]),
      line([[1, '07'], ...account, [35, '311226'], [91, '0000000012548{']])
    ];
    for (const text of [content.join('\r\n'), content.join('')]) {
      const result = read(text);
      expect(result.transactions.map(pick)).to.deep.equal([['2026-12-30', 300, 'VIR SEPA RECU LEA MARTIN'], ['2026-12-31', -45.2, 'PRLV EDF']]);
      expect(result).to.deep.include({ balance: 1254.8, balancedate: day('2026-12-31') });
    }
  });

  it('Should only keep what is the same every month', () => {
    expect(getRuleKey({ label: 'PRLV SEPA EDF Facture 12/2026 décembre REF9876', amount: -5 })).to.equal('- prlv sepa edf facture');
    expect(getRuleKey({ label: '123 456', amount: 5 })).to.equal(undefined);
  });

  it('Should write the direct debits for the bank', () => {
    expect(toBasicText('Œuvre d’Élodie & fils « été » //', 70)).to.equal("Oeuvre d'Elodie fils ete");
    const person = { name: 'Élodie Müller', iban: IBAN, city: 'Strasbourg', postalcode: '67000', country: 'FR' };
    const content = buildDirectDebits({
      created: new Date('2026-12-24T10:00:00Z'), creditor: { ...person, name: 'Résidence', ics: 'FR72ZZZ123456', bic: 'AGRIFRPP' },
      batch: { _id: '0123456789abcdef01234567', num: 1, date: day('2027-01-05'), label: 'Appel T1', lines: [{ amount: 100.1, details: { ...person, reference: 'M-1', signed: day('2026-01-02') } }, { amount: 50.2, details: { ...person, reference: 'M-2', signed: '2026-01-02T00:00:00.000Z' } }] }
    });
    expect(content).to.include('<?xml version="1.0" encoding="UTF-8"?>').and.include('pain.008.001.08').and.include('<CtrlSum>150.30</CtrlSum>').and.include('<InstdAmt Ccy="EUR">100.10</InstdAmt>');
    expect(content).to.include('<Nm>Elodie Muller</Nm>').and.include('<ReqdColltnDt>2027-01-05</ReqdColltnDt>').and.include('<BICFI>AGRIFRPP</BICFI>').and.include('<Id>NOTPROVIDED</Id>').and.include('<DtOfSgntr>2026-01-02</DtOfSgntr>');
  });
});
