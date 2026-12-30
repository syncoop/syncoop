import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { getBooks } from '../books.js';
import { createSCI, YEAR } from '../sci.js';

// Independently calculated amounts in euros, credit balances positive.
const cases = {
  is: [
    { profit: 10000, tax: 2500, losses: 0, result: 7500, dividends: 1500, reserves: 1000, carry: 5000 },
    { profit: -9000, tax: 0, losses: 9000, result: -9000, carry: -4000 },
    { profit: 6000, tax: 0, losses: 3000, result: 6000, carry: 2000 }
  ],
  ir: [
    { profit: -2000, result: -2000, carry: -2000 },
    { profit: 10000, result: 10000, dividends: 1500, reserves: 1000, carry: 5500 },
    { profit: -3000, result: -3000, carry: 2500 }
  ]
};

function ok({ status, data }) {
  expect(status, JSON.stringify(data)).to.equal(200);
  return data;
}

describe('SCI closing audit', () => {
  it('counts VAT only once and keeps other debts out of tax liabilities', async () => {
    const { getTaxForms } = await import('../../services/SCIReportService.js');
    const liabilities = Object.entries({ 44551: 125, 444: 300, 455: 800, 457: 90, 467: 10 })
      .map(([code, amount]) => ({ code, amount }));
    const { a } = getTaxForms({ liabilities, assets: [], expenses: [], income: [], result: 0 });
    expect(a).to.include({ 169: 125, 172: 425, 173: 800, 175: 100, 176: 1325 });
  });

  it('replays BOI-IS-DEF-10-30 on loss carryforwards, then checks the 2033 totals', async function () {
    this.timeout(60000);
    const { getCorporateTax } = await import('../../services/scirules.js');
    // BOFiP example: 2M of losses then 1.5M profit. Apply today's normal tax rate.
    expect(getCorporateTax({ previouslosses: 2000000, profit: 1500000 })).to.include({
      usedlosses: 1250000, base: 250000, losses: 750000, tax: 62500
    });
    const c = await createSCI({ regime: 'is', firstYear: YEAR - 1, company: { reducedrate: false } });
    const books = getBooks(c);
    for (const { _id } of ok(await c.f('GET', '/operations?state=draft'))) {
      ok(await c.f('PUT', '/operation/' + _id + '/confirm'));
    }
    const date = YEAR - 1 + '-06-01';
    ok(await c.operate('current_in', 2000000, { date, associate: c.associates[0]._id }));
    ok(await c.operate('other_expense', 2000000, { date }));
    const first = (await books.get('/accounting/exercises')).find(e => e.label === String(YEAR - 1));
    const path = '/statements/' + first._id;
    expect(ok(await c.f('PUT', path + '/close', {})).tax.losses).to.equal(2000000);
    const loss = ok(await c.f('GET', path + '/forms'));
    expect(loss.b).to.include({ 310: -2000000, 352: 0, 354: 2000000, 360: 0, 370: 0, 372: 2000000 });
    const second = (await books.get('/accounting/exercises')).find(e => e.label === String(YEAR));
    const opening = ok(await c.getStatements(second._id));
    expect(opening.totals.assets).to.equal(opening.totals.liabilities);
    const provisional = ok(await c.f('GET', '/statements/' + second._id + '/forms'));
    ok(await c.f('PUT', path + '/allocation', { date: YEAR + '-03-15' }));
    ok(await c.operate('other_income', 1500000));
    const before = ok(await c.getStatements(second._id));
    expect(before.tax).to.include({ usedlosses: 1250000, base: 250000, losses: 750000, tax: 62500 });
    const estimate = ok(await c.f('GET', '/statements/' + second._id + '/forms'));
    const closed = ok(await c.f('PUT', '/statements/' + second._id + '/close', {}));
    expect(closed.result).to.equal(1437500);
    const forms = ok(await c.f('GET', '/statements/' + second._id + '/forms'));
    expect(forms.tax).to.include({ tax: 62500, losses: 750000 });
    expect(forms.b).to.include({ 270: 1500000, 306: 62500, 310: 1437500 });
    expect(forms.b).to.include({ 352: 1500000, 354: 0, 360: 1250000, 370: 250000, 372: 0 });
    expect(forms.b).to.deep.equal(estimate.b);
    expect(forms.a).to.include({ 134: -2000000, 136: 1437500, 176: 2062500, 180: 1501000 });
    expect(forms.a[110] - forms.a[112]).to.equal(forms.a[180]);
    expect(provisional.pendingResult).to.equal(-2000000);
    expect(provisional.a[180]).to.equal(provisional.a[110] - provisional.a[112]);
    expect(forms.pendingResult).to.equal(0);
    expect(forms.a).to.include({ 169: 0, 172: 62500, 173: 2000000, 175: 0 });
    expect(forms.tax).to.include({ base: 250000, usedlosses: 1250000, reducedbase: 0 });
    // Simulate an existing closing recorded before the tax breakdown was stored.
    const updated = await context.db.collection('sciclosings').updateOne({ exercise: new ObjectId(second._id) }, { $unset: { corporate: '' } });
    expect(updated.modifiedCount).to.equal(1);
    const legacy = ok(await c.f('GET', '/statements/' + second._id + '/forms'));
    expect(legacy.tax).to.deep.equal(forms.tax);
    expect(legacy.b).to.deep.equal(forms.b);
    // Historical amounts that cannot be reconciled must not be overwritten by estimates.
    await context.db.collection('sciclosings').updateOne({ exercise: new ObjectId(second._id) }, { $set: { tax: 62000 } });
    const unknown = ok(await c.f('GET', '/statements/' + second._id + '/forms'));
    expect(unknown.tax).to.deep.equal({ taxable: 1500000, tax: 62000, losses: 750000 });
    expect(unknown.b).not.to.have.any.keys('360', '370', '372');
  });

  for (const [regime, years] of Object.entries(cases)) {
    it('reconciles inventory, statements, carry-forward and allocation for ' + regime, async function () {
      this.timeout(90000);
      const firstYear = YEAR - 2;
      const c = await createSCI({ regime, firstYear, company: { reducedrate: false } });
      const books = getBooks(c);
      const exercise = async year => (await books.get('/accounting/exercises')).find(e => e.label === String(year))._id;
      const fec = async id => ok(await books.call('GET', '/accounting/exercise/' + id + '/fec?validate=true'));
      for (const { _id } of ok(await c.f('GET', '/operations?state=draft'))) {
        ok(await c.f('PUT', '/operation/' + _id + '/confirm'));
      }
      const history = [];
      for (const [i, values] of years.entries()) {
        const { profit, result, tax = 0, dividends = 0, reserves = 0, carry } = values;
        const year = firstYear + i;
        const date = year + '-05-01';
        ok(await c.operate('other_income', 12000, { date }));
        ok(await c.operate('other_expense', 12000 - profit, { date }));
        const id = await exercise(year);
        const before = ok(await c.getStatements(id));
        const path = '/statements/' + id;
        const closed = ok(await c.f('PUT', path + '/close', {}));
        expect(closed.totals).to.deep.equal(before.totals);
        expect(closed.totals.assets).to.equal(closed.totals.liabilities);
        expect(closed.result).to.equal(result);
        expect(closed.tax.tax).to.equal(tax);
        if (regime === 'is') expect(closed.tax.losses).to.equal(values.losses);
        const balances = await books.getBalances(id);
        expect(balances).to.include({ '758': 12000, '658': profit - 12000 });
        expect(balances['695'] || 0).to.equal(-tax);
        const file = await fec(id);
        expect(file.validation, JSON.stringify(file.validation)).to.include({ valid: true, openingChecked: i > 0 });
        history.push({ id, content: file.content });
        const next = await exercise(year + 1);
        const opening = await books.getBalances(next);
        expect(opening[result > 0 ? '120' : '129']).to.equal(result);
        expect(Object.keys(opening).some(code => /^[67]/.test(code))).to.equal(false);
        const report = (await fec(next)).validation;
        expect(report, JSON.stringify(report)).to.include({ valid: true, openingChecked: true });
        const allocation = { dividends, reserves, date: year + 1 + '-03-15' };
        ok(await c.f('PUT', path + '/allocation', allocation));
        const after = await books.getBalances(next);
        expect(after).not.to.have.property('120');
        expect(after).not.to.have.property('129');
        expect(after['110'] || 0).to.equal(Math.max(0, carry));
        expect(after['119'] || 0).to.equal(Math.min(0, carry));
        if (dividends) {
          expect(after['1068']).to.equal(1000);
          expect(Object.entries(after).filter(([code]) => code.startsWith('457-')).map(([, amount]) => amount).sort()).to.deep.equal([600, 900]);
          const pending = ok(await c.f('GET', '/operations?state=draft&year=' + (year + 1)));
          expect(pending.map(op => op.amount).sort()).to.deep.equal([600, 900]);
          for (const op of pending) {
            expect(op.category).to.equal('dividends');
            ok(await c.f('PUT', '/operation/' + op._id + '/confirm', { date: year + 1 + '-04-01' }));
          }
          const paid = await books.getBalances(next);
          expect(Object.keys(paid).some(code => code.startsWith('457-'))).to.equal(false);
          expect(paid['512-01']).to.equal(after['512-01'] + 1500);
        }
        expect((await c.f('PUT', path + '/allocation', allocation)).data.code).to.equal('allocation_done');
      }
      for (const { id, content } of history) expect((await fec(id)).content).to.equal(content);
    });
  }
});
