import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { expect } from 'chai';

/** Pages of lines, with the words as [x, text] or, for the amounts, [right edge, text, true]. */
export async function createStatement(pages) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = pdf.addPage([595, 842]);
    lines.forEach((words, index) => words.forEach(([x, text, isRight]) => page.drawText(text, { x: isRight ? x - font.widthOfTextAtSize(text, 9) : x, y: 780 - index * 13, size: 9, font })));
  }
  return Buffer.from(await pdf.save());
}

const debit = (text) => [470, text, true];
const credit = (text) => [560, text, true];

describe('Bank statements in PDF', () => {
  let read, isPDF;
  before(async () => {
    ({ readStatementPDF: read, isPDF } = await import('../../services/bankpdf.js'));
  });
  const short = ({ transactions }) => transactions.map(({ date, amount, label }) => [date.toISOString().slice(0, 10), amount, label]);
  const refuse = async (pages, code) => {
    const error = await read(await createStatement(pages)).then(() => undefined, (item) => item);
    expect(error?.code).to.equal(code);
  };
  const HEADER = [[40, 'Date'], [85, 'Valeur'], [130, 'Libellé'], [440, 'Débit'], [530, 'Crédit']];

  it('Should read the columns, the labels on several lines and the dates without year', async () => {
    const file = await createStatement([[
      [[40, 'IBAN FR76 3000 6000 0112 3456 7890 189']],
      HEADER,
      [[130, 'SOLDE CREDITEUR AU 15.12.2025'], credit('1 000,00')],
      [[40, '28.12'], [85, '29.12'], [130, 'VIR SEPA RECU'], credit('1 550,00')],
      [[130, 'DE TINA TENANT']],
      [[40, '02.01'], [85, '02.01'], [130, 'PRLV EDF FACTURE 12,50 EUR'], debit('45,20')],
      []
    ], [
      HEADER,
      [[40, '05.01'], [85, '05.01'], [130, 'CHEQUE 123'], debit('2 600,00')],
      [[130, 'TOTAL DES OPERATIONS'], debit('2 645,20'), credit('1 550,00')],
      [[130, 'SOLDE DEBITEUR AU 15.01.2026'], debit('95,20')],
      [[40, 'Garantie des dépôts : voir nos conditions']]
    ]]);
    expect(isPDF(file)).to.equal(true);
    const result = await read(file);
    expect(short(result)).to.deep.equal([['2025-12-28', 1550, 'VIR SEPA RECU DE TINA TENANT'], ['2026-01-02', -45.2, 'PRLV EDF FACTURE 12,50 EUR'], ['2026-01-05', -2600, 'CHEQUE 123']]);
    expect(result).to.include({ format: 'pdf', iban: 'FR7630006000011234567890189', balance: -95.2 });
    expect(result.balancedate.toISOString().slice(0, 10)).to.equal('2026-01-15');
  });

  it('Should read one column with signs, and a column of balances', async () => {
    const header = [[40, 'Date'], [130, 'Opération'], [430, 'Montant'], [535, 'Solde']];
    const result = await read(await createStatement([[
      [[40, 'Relevé du 1er au 31 janvier 2026']], header,
      [[130, 'Ancien solde'], credit('100,00')],
      [[40, '03/01/2026'], [130, 'Virement'], debit('+50,00'), credit('150,00')],
      [[40, '04/01/2026'], [130, 'Carte'], debit('-20,00'), credit('130,00')],
      [[130, 'Nouveau solde'], credit('130,00')]
    ]]));
    expect(short(result).map(([, amount]) => amount)).to.deep.equal([50, -20]);
    expect(result.balance).to.equal(130);
  });

  it('Should refuse what cannot be checked', async () => {
    const line = [[40, '03/01/2026'], [130, 'Virement'], credit('50,00')];
    await refuse([[HEADER, [[130, 'Ancien solde'], credit('100,00')], line, [[130, 'Nouveau solde'], credit('160,00')]]], 'bank_pdf_check');
    await refuse([[HEADER, line]], 'bank_pdf_check');
    await refuse([[[[40, 'Bonjour']]]], 'bank_pdf');
    await refuse([[]], 'bank_pdf');
  });
});
