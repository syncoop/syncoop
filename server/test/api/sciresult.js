import { expect } from 'chai';
import { api } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

describe('Results of an SCI', () => {
  let c;
  const expectCode = ({ status, data }, code) => {
    expect(status, JSON.stringify(data)).to.equal(422);
    expect(data.code).to.equal(code);
  };
  const pick = (list, code) => list.find((line) => line.code === code)?.amount;

  /** Confirm or remove what the creation prepared. */
  const clearDrafts = async () => {
    for (const { _id } of (await c.f('GET', '/operations?state=draft')).data) {
      await c.f('PUT', '/operation/' + _id + '/confirm');
    }
  };
  const getExercise = async (year = YEAR) => (await api('GET', c.base + '/accounting/exercises', { token: c.admin.token })).data.find(({ label }) => label === String(year));

  describe('Income tax', () => {
    beforeEach(async () => {
      c = await createSCI();
      const { data: lease } = await c.f('POST', '/lease', {
        property: c.property._id, type: 'empty', tenants: [{ firstname: 'T', lastname: 'T' }], startdate: YEAR + '-01-01', enddate: YEAR + '-12-31', rent: 1000, charges: 100
      });
      await c.operate('rent', 6600, { lease: lease._id });
      await c.operate('rent', 6600, { lease: lease._id, date: YEAR + '-12-20' });
      const flat = { property: c.property._id };
      await c.operate('insurance', 200, flat);
      await c.operate('repairs', 1500, flat);
      await c.operate('property_tax', 1100, { ...flat, recoverable: 150 });
      await c.operate('condo_provisions', 2000, { ...flat, recoverable: 700 });
      await c.operate('management', 300);
      const { data: loan } = await c.f('POST', '/loan', { label: 'Bank', amount: 50000, rate: 2, months: 120, firstdate: NEXT + '-02-01' });
      await c.operate('loan_payment', 500, { ...flat, loan: loan._id, interest: 80, insurance: 20 });
      await c.operate('works', 9999, flat); // A new building is never an expense
    });

    it('Should give the lines of the form, and the part of each associate', async () => {
      const { data, status } = await c.f('GET', '/income/' + YEAR);
      expect(status, JSON.stringify(data)).to.equal(200);
      const { 1: rents, 5: gross, 7: flat, 8: insurance, 9: repairs, 12: tax, 13: provisions } = data.total;
      expect({ rents, gross, flat, insurance, repairs, tax, provisions }).to.deep.equal({ rents: 12000, gross: 12000, flat: 20, insurance: 200, repairs: 1500, tax: 950, provisions: 2000 });
      expect(data.total[6]).to.equal(300);
      expect(data.total[16]).to.equal(4970);
      expect(data.total[17]).to.equal(100);
      expect(data.total[18]).to.equal(6930);
      expect(data.unassigned).to.equal(true); // The fees are for the whole company
      expect(data.properties[0]).to.include({ charges: 1200, recoverable: 850 });
      expect(data.associates.map(({ gross, expenses, interests, result }) => [gross, expenses, interests, result])).to.deep.equal([[7200, 2982, 60, 4158], [4800, 1988, 40, 2772]]);
    });

    it('Should apply the corrections of the user, and the agreement between associates', async () => {
      const [a, b] = c.associates.map(({ _id }) => _id);
      await c.f('POST', '/move', { date: YEAR + '-07-02', from: a, to: b, count: 60 });
      expect((await c.f('GET', '/income/' + YEAR)).data.associates.map(({ result }) => result + 0)).to.deep.equal([0, 6930]);
      const adjustments = [{ line: '14', property: c.property._id, amount: 500 }];
      const { status, data } = await c.f('PUT', '/income/' + YEAR, { prorata: true, adjustments });
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(data.total[18]).to.equal(7430);
      expect(data.associates.reduce((sum, { result }) => sum + result, 0)).to.be.closeTo(7430, 0.001);
      expect(data.associates[0].result).to.be.closeTo(7430 * 0.6 * 182 / 365, 15);
      expect((await c.f('PUT', '/income/' + YEAR, { adjustments: [{ line: '18', amount: 1 }] })).status).to.equal(400);
      expect((await c.f('GET', '/income/abc')).status).to.equal(400);
    });

    it('Should close the year without depreciation nor tax', async () => {
      await clearDrafts();
      const { _id } = await getExercise();
      const { status, data } = await c.f('PUT', '/statements/' + _id + '/close', {});
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(data.closed).to.equal(true);
      expect(data.tax.tax).to.equal(0);
      expect(data.totals.assets).to.equal(data.totals.liabilities);
      expectCode(await c.operate('repairs', 1), 'sci_closed');
    });
  });

  describe('Corporate tax', () => {
    let exercise;
    beforeEach(async () => {
      c = await createSCI({ regime: 'is', company: { capital: 1000, reducedrate: true } });
      await clearDrafts();
      const flat = { property: c.property._id, date: YEAR + '-01-01' };
      await c.operate('current_in', 199000, { associate: c.associates[0]._id, date: YEAR + '-01-01' });
      expect((await c.operate('purchase', 190000, { ...flat, land: 40000 })).status).to.equal(200);
      const { data: lease } = await c.f('POST', '/lease', {
        property: c.property._id, type: 'empty', tenants: [{ firstname: 'T', lastname: 'T' }], startdate: YEAR + '-01-01', enddate: YEAR + '-12-31', rent: 2000, charges: 0
      });
      await c.operate('rent', 22000, { lease: lease._id, date: YEAR + '-12-01' }); // One month is still due
      await c.operate('repairs', 4000, flat);
      exercise = await getExercise();
    });

    const addAssets = async () => {
      await c.f('POST', '/asset', { label: 'Land', component: 'land', property: c.property._id, value: 40000, years: 0, startdate: YEAR + '-01-01' });
      await c.f('POST', '/asset', { label: 'Structure', component: 'structure', property: c.property._id, value: 150000, years: 50, startdate: YEAR + '-01-01' });
    };

    it('Should give the balance sheet and the income statement, before and after the closing', async () => {
      expect((await c.getStatements(exercise._id)).data.assetgap).to.equal(190000);
      expectCode(await c.f('PUT', '/statements/' + exercise._id + '/close', {}), 'close_assets');
      await addAssets();
      const { data: before } = await c.getStatements(exercise._id);
      // 24,000 € of rents - 4,000 € - 3,000 € of depreciation, taxed at 15%
      expect(before.tax).to.include({ tax: 2550, taxable: 17000, losses: 0 });
      expect(before.result).to.equal(14450);
      const { status, data } = await c.f('PUT', '/statements/' + exercise._id + '/close', {});
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(data).to.include({ closed: true, result: 14450 });
      expect(data.tax).to.include({ base: 17000, reducedbase: 17000, usedlosses: 0 });
      expect(data.totals).to.deep.equal(before.totals);
      expect(data.totals.assets).to.equal(data.totals.liabilities);
      expect(pick(data.assets, '512-01')).to.equal(28000);
      expect(pick(data.assets, '411-1')).to.equal(2000);
      expect(pick(data.assets, '2813')).to.equal(-3000);
      expect(pick(data.liabilities, '444')).to.equal(2550);
      expectCode(await c.f('PUT', '/statements/' + exercise._id + '/close', {}), 'close_early');
      expectCode(await api('POST', c.base + '/accounting/exercise/' + exercise._id + '/entry', { token: c.admin.token, body: { label: 'Late', type: 'detail', splits: [] } }), 'exercise_closed');

      // The next year starts with the same balances
      const next = await getExercise(NEXT);
      expect(next.state).to.equal('opened');
      const { data: file } = await api('GET', c.base + '/accounting/exercise/' + next._id + '/fec?validate=true', { token: c.admin.token });
      expect(file.validation, JSON.stringify(file.validation)).to.include({ valid: true, openingChecked: true });
      const { data: opening } = await c.getStatements(next._id);
      expect(pick(opening.assets, '512-01')).to.equal(28000);
      expect(pick(opening.liabilities, '120')).to.equal(14450);
      const { data: forms } = await c.f('GET', '/statements/' + next._id + '/forms');
      expect(forms.pendingResult).to.equal(14450);
      expect(forms.a[134]).to.equal(0);
      expect(forms.a[180]).to.equal(forms.a[110] - forms.a[112]);
      expect(opening.totals.assets).to.equal(opening.totals.liabilities);
    });

    it('Should allocate the result with the dividends', async () => {
      await addAssets();
      await c.f('PUT', '/statements/' + exercise._id + '/close', {});
      const allocate = (body) => c.f('PUT', '/statements/' + exercise._id + '/allocation', { date: new Date().toISOString().slice(0, 10), ...body });
      expectCode(await allocate({ dividends: 14450.01 }), 'allocation_limit');
      expectCode(await allocate({ dividends: -1 }), 'allocation_limit');
      const { status, data } = await allocate({ dividends: 10000, reserves: 1000 });
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(data.parts.map(({ amount }) => amount)).to.deep.equal([6000, 4000]);
      expect(data.carried).to.equal(3450);
      expectCode(await allocate({ dividends: 1 }), 'allocation_done');
      const next = await getExercise(NEXT);
      const { data: { liabilities, totals } } = await c.getStatements(next._id);
      expect(['110', '1068', '457-1', '457-2'].map((code) => pick(liabilities, code))).to.deep.equal([3450, 1000, 6000, 4000]);
      expect(totals.assets).to.equal(totals.liabilities);
      const drafts = (await c.f('GET', '/operations?state=draft')).data;
      expect(drafts.map(({ category, amount }) => [category, amount]).sort()).to.deep.equal([['dividends', 4000], ['dividends', 6000]]);
    });

    it('Should carry a loss, without any dividend', async () => {
      await addAssets();
      await c.operate('management', 30000, { date: YEAR + '-05-01' });
      const { data } = await c.f('PUT', '/statements/' + exercise._id + '/close', { adjustments: 1000 });
      expect(data.result).to.equal(-13000);
      expect(data.tax).to.deep.equal({ tax: 0, losses: 12000, taxable: -12000, base: 0, reducedbase: 0, usedlosses: 0 });
      const allocate = (body) => c.f('PUT', '/statements/' + exercise._id + '/allocation', body);
      expectCode(await allocate({ dividends: 1 }), 'allocation_limit');
      expect((await allocate({})).status).to.equal(200);
      const next = await getExercise(NEXT);
      const { data: opening } = await c.getStatements(next._id);
      expect(opening.totals.assets).to.equal(opening.totals.liabilities);
      expect(opening.tax.losses).to.be.at.least(12000);
    });

    it('Should not close a year which is not over, or with drafts', async () => {
      await addAssets();
      await c.operate('repairs', 1, { state: 'draft', property: c.property._id });
      expectCode(await c.f('PUT', '/statements/' + exercise._id + '/close', {}), 'close_drafts');
      expectCode(await api('PUT', c.base + '/accounting/exercise/' + exercise._id + '/state', { token: c.admin.token, body: { state: 'closed' } }), 'sci_closing');
      expect((await c.call(c.associate.token)('PUT', '/statements/' + exercise._id + '/close', {})).status).to.equal(401);
      await c.operate('repairs', 1, { date: NEXT + '-01-01', property: c.property._id });
      const next = await getExercise(NEXT);
      expectCode(await c.f('PUT', '/statements/' + next._id + '/close', {}), 'close_early');
    });

    it('Should remove a sold property from the accounts', async () => {
      await addAssets();
      await c.operate('sale', 210000, { property: c.property._id, date: YEAR + '-12-31' });
      const { status, data } = await c.f('PUT', '/statements/' + exercise._id + '/close', {});
      expect(status, JSON.stringify(data)).to.equal(200);
      expect(pick(data.expenses, '657')).to.equal(187000);
      expect(pick(data.income, '757')).to.equal(210000);
      expect(pick(data.assets, '213')).to.equal(undefined);
      // 17,000 € and the profit of the sale: 23,000 €
      expect(data.tax.taxable).to.equal(40000);
      expect(data.totals.assets).to.equal(data.totals.liabilities);
    });

    it('Should export the entries in the standard file', async () => {
      await addAssets();
      await c.f('PUT', '/statements/' + exercise._id + '/close', {});
      const { data: { filename, content } } = await c.f('GET', '/statements/' + exercise._id + '/entries');
      const shared = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/fec', { token: c.admin.token });
      expect(shared.status).to.equal(200);
      expect(shared.data).to.deep.equal({ filename, content });
      const checked = await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/fec?validate=true', { token: c.admin.token });
      expect(checked.data.validation, JSON.stringify(checked.data.validation)).to.include({ valid: true, openingChecked: false });
      expect(filename).to.equal('123456789FEC' + YEAR + '1231.txt');
      const rows = content.slice(0, -2).split('\r\n').map((line) => line.split('\t'));
      expect(rows.every((row) => row.length === 18)).to.equal(true);
      const lines = rows.slice(1);
      // LPF A47 A-1, commercial accounting. Check the delivered text independently.
      expect(rows[0]).to.deep.equal(('JournalCode JournalLib EcritureNum EcritureDate CompteNum CompteLib CompAuxNum CompAuxLib ' +
        'PieceRef PieceDate EcritureLib Debit Credit EcritureLet DateLet ValidDate Montantdevise Idevise').split(' '));
      const entries = new Map();
      const balances = {};
      for (const row of lines) {
        const key = row[0] + '/' + row[2];
        for (const index of [0, 1, 2, 5, 8, 10]) expect(row[index].trim(), key).to.not.equal('');
        for (const index of [3, 9, 15]) expect(row[index], key).to.match(/^\d{8}$/);
        expect(row[4], key).to.match(/^\d{3}/);
        const [debit, credit] = row.slice(11, 13).map(value => {
          expect(value, key).to.match(/^\d+,\d{2}$/);
          return Number(value.replace(',', ''));
        });
        expect([debit, credit].filter(Boolean), key).to.have.length(1);
        const amount = debit - credit;
        entries.set(key, (entries.get(key) || 0) + amount);
        balances[row[4]] = (balances[row[4]] || 0) + amount;
      }
      for (const [key, balance] of entries) expect(balance, key).to.equal(0);
      expect(balances).to.include({
        '411000': 200000, '281300': -300000, '681000': 300000, '695000': 255000, '444000': -255000
      });
      const numbers = [...new Set(lines.map((row) => Number(row[2])))];
      expect(numbers).to.deep.equal(numbers.map((_, index) => index + 1));
      const dates = lines.map((row) => row[15]);
      expect(dates).to.deep.equal([...dates].sort());
      const cents = (index) => lines.reduce((sum, row) => sum + Number(row[index].replace(',', '')), 0);
      expect(cents(11)).to.equal(cents(12));
      expect(lines.find((row) => row[6] === '411-1').slice(4, 8)).to.deep.equal(['411000', lines.find((row) => row[6] === '411-1')[5], '411-1', 'T T']);
    });

    it('Should suggest components for the property', async () => {
      const { data } = await c.f('POST', '/components', { property: c.property._id, land: 40000, building: 150000, startdate: YEAR + '-01-01' });
      expect(data.reduce((sum, { value }) => sum + value, 0)).to.equal(190000);
      expect((await c.getStatements(exercise._id)).data.assetgap).to.equal(0);
      expect((await c.f('GET', '/income/' + YEAR)).data.code).to.equal('sci_regime');
    });
  });
});
