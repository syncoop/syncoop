import { expect } from 'chai';
import { createCondominium } from '../helpers.js';
import { getBooks } from '../books.js';
import { createSCI, YEAR, NEXT } from '../sci.js';

describe('French accounting references', () => {
  const ok = ({ status, data }) => {
    expect(status, JSON.stringify(data)).to.equal(200);
    return data;
  };

  it('Annex 1 separates an overpayment from arrears even when 450 nets to zero', async () => {
    const books = getBooks(await createCondominium());
    ok(await books.write('450-1', '701', 600));
    ok(await books.write('450-2', '701', 400));
    ok(await books.write('512-01', '450-1', 725.37));
    ok(await books.write('512-01', '450-2', 274.63));
    ok(await books.write('601', '401', 1000));
    ok(await books.write('401', '512-01', 800));
    ok(await books.write('601', '401', 99, { body: { state: 'draft' } }));
    const current = await books.getExercise();
    const { filename, content, validation } = ok(await books.call('GET', '/accounting/exercise/' + current._id + '/fec?validate=true'));
    expect(validation, JSON.stringify(validation)).to.include({ valid: true, openingChecked: false });
    expect(filename).to.match(/FEC\d{8}\.txt$/);
    const rows = content.trimEnd().split('\r\n').slice(1).map(line => line.split('\t'));
    expect(rows).to.have.length(12);
    expect(rows.map(row => row[6]).filter(Boolean)).to.deep.equal(['450-1', '450-2', '450-1', '450-2']);
    expect(rows[5][4]).to.equal('450');
    expect(rows[5][12]).to.equal('725,37');
    expect(rows[8][4]).to.equal('601');
    expect(rows.every(row => row[2] && /^\d{8}$/.test(row[15]))).to.equal(true);
    await books.age();
    const year = await books.getExercise();
    const { situation } = await books.get('/accounting/exercise/' + year._id + '/statements');
    const amounts = lines => Object.fromEntries(lines.map(({ code, amount }) => [code, amount]));
    expect(amounts(situation.claims)).to.deep.equal({ '450-2': 125.37 });
    expect(amounts(situation.debts)).to.deep.equal({ '450-1': 125.37, '401': 200 });
    expect(situation.totals.treasury.amount).to.equal(200);
    expect(situation.totals.debts.amount).to.equal(325.37);
  });

  for (const regime of ['ir', 'bic']) {
    it(regime + ' – bare rental with unpaid December, recoverable tax and loan principal', async () => {
      const s = await createSCI({ regime });
      const flat = { property: s.property._id };
      const lease = ok(await s.f('POST', '/lease', {
        ...flat, kind: 'empty', tenants: [{ firstname: 'Jean', lastname: 'Test' }],
        startdate: YEAR + '-01-01', enddate: YEAR + '-12-31', rent: 1000, charges: 100, deposit: 0
      }));
      ok(await s.operate('rent', 12100, { lease: lease._id, date: YEAR + '-12-20' }));
      ok(await s.operate('rent', 1100, { lease: lease._id, date: NEXT + '-01-05' }));
      ok(await s.operate('property_tax', 980, { ...flat, recoverable: 180 }));
      ok(await s.operate('repairs', 1680, flat));
      const loan = ok(await s.f('POST', '/loan', {
        label: 'Bank', amount: 50000, rate: 2, months: 120, firstdate: NEXT + '-02-01'
      }));
      ok(await s.operate('loan_payment', 600, { ...flat, loan: loan._id, interest: 90, insurance: 10 }));
      const report = ok(await s.f('GET', '/income/' + YEAR));
      expect(report.total).to.include({ 1: 11000, 7: 20, 9: 1680, 12: 800, 16: 2500, 17: 100, 18: 8400 });
      if (regime === 'ir') {
        expect(report.associates.map(a => a.result)).to.deep.equal([5040, 3360]);
      } else {
        expect(report.owners.map(o => [o.micro.taxable, o.real.taxable])).to.deep.equal([[4620, 5040], [3080, 3360]]);
      }
      const adjustments = Object.entries({ 2: 300, 3: 50, 4: 650, 14: 200, 15: 1000 })
        .map(([line, amount]) => ({ ...flat, line, amount }));
      ok(await s.f('PUT', '/income/' + YEAR, { adjustments }));
      const revised = ok(await s.f('GET', '/income/' + YEAR));
      expect(revised.total).to.include({ 2: 300, 4: 650, 5: 12000, 15: 1000, 16: 3300, 17: 100, 18: 8600 });
      expect(revised.associates.map(a => a.result)).to.deep.equal([5160, 3440]);
      if (regime === 'bic') {
        expect(revised.owners.map(o => [o.used, o.real.taxable])).to.deep.equal([['real', 5160], ['real', 3440]]);
      }
    });
  }
});
