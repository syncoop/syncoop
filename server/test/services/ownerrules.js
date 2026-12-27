import { expect } from 'chai';

describe('Rules of the owners in their own name', () => {
  let rules;
  before(async () => {
    rules = await import('../../services/ownerrules.js');
  });

  it('Should divide a deficit between the whole income and the next property incomes', () => {
    const get = (values) => rules.getPropertyResult({ year: 2026, ...values });
    expect(get({ gross: 10000, expenses: 4000, interests: 1000 })).to.include({ profit: 5000, taxable: 5000, global: 0 });
    // The receipts first cover the interests
    expect(get({ gross: 5000, expenses: 20000, interests: 2000 })).to.deep.include({ profit: -17000, taxable: 0, global: 10700, deficits: [{ year: 2026, amount: 6300 }] });
    expect(get({ gross: 1000, expenses: 3000, interests: 4000 })).to.deep.include({ profit: -6000, global: 3000, deficits: [{ year: 2026, amount: 3000 }] });
    expect(get({ gross: 5000, expenses: 30000, interests: 0, energyworks: 8000 })).to.deep.include({ global: 18700, deficits: [{ year: 2026, amount: 6300 }] });
    expect(get({ gross: 0, expenses: 30000, interests: 0, energyworks: 30000 }).global).to.equal(21400);
    expect(get({ gross: 0, expenses: 30000, interests: 0, energyworks: 30000, year: 2028 }).global).to.equal(10700);
    expect(get({ gross: 10000, expenses: 9000, interests: 0, micro: true, deficits: [{ year: 2015, amount: 5000 }, { year: 2020, amount: 2000 }] })).to.deep.include({ allowance: 3000, profit: 7000, useddeficits: 2000, taxable: 5000, deficits: [] });
  });

  it('Should reduce a gain with the years of ownership', () => {
    const { getGainAllowances, getOwnedYears } = rules;
    expect([5, 6, 21, 22, 23, 29, 30].map(getGainAllowances)).to.deep.equal([
      { income: 0, social: 0 }, { income: 6, social: 1.65 }, { income: 96, social: 26.4 }, { income: 100, social: 28 }, { income: 100, social: 37 }, { income: 100, social: 91 }, { income: 100, social: 100 }
    ]);
    expect(getOwnedYears('2016-03-10', '2026-03-09')).to.equal(9);
    expect(getOwnedYears('2016-03-10', '2026-03-10')).to.equal(10);
  });

  it('Should calculate the taxes on a gain, and the one on the high gains', () => {
    // First example of BOI-RFPI-TPVIE-20: 2,442 euros
    expect(rules.getSurtax(103400)).to.equal(2442);
    expect([50000, 50001, 60000, 100000, 260000, 300000].map(rules.getSurtax)).to.deep.equal([0, 500.07, 1200, 2000, 15600, 18000]);
    const gain = rules.getCapitalGain({ price: 200000, purchase: 100000, years: 10 });
    // 100,000 + 7.5% + 15%, then 30% and 8.25% of allowance
    expect(gain).to.include({ costs: 7500, works: 15000, gain: 77500, taxable: 54250, socialbase: 71106.25 });
    expect(gain.taxes).to.deep.equal({ income: 10307.5, social: 12230.28, surtax: 797.5 });
    expect(rules.getCapitalGain({ price: 200000, purchase: 100000, years: 3, depreciation: 10000, purchasecosts: 9000, salecosts: 1000 })).to.include({ costs: 9000, works: 0, gain: 100000 });
    expect(rules.getCapitalGain({ price: 90000, purchase: 100000, years: 3 })).to.include({ gain: -17500, total: 0 });
    expect(rules.getCapitalGain({ price: 200000, purchase: 100000, years: 10, exempted: 100 })).to.include({ gain: gain.gain, exempted: gain.gain, taxable: 0, total: 0 });
    expect(rules.getCapitalGain({ price: 15000, purchase: 1000, years: 3 })).to.include({ exempt: true, total: 0 });
  });
});
