import { expect } from 'chai';

describe('Division of the amounts', () => {
  let divide;
  let accounting;
  const sum = (parts) => Math.round(parts.reduce((a, b) => a + b, 0) * 100) / 100;
  before(async () => {
    ({ divideAmount: divide } = await import('../../services/AccountingService.js'));
    accounting = (await import('../../container.js')).default.get('accounting');
  });

  it('Should give the missing cents to the largest rounding losses', () => {
    expect(divide(100, [1, 1, 1])).to.deep.equal([33.34, 33.33, 33.33]);
    expect(divide(100, [600, 400])).to.deep.equal([60, 40]);
    expect(divide(10, [1, 2, 3])).to.deep.equal([1.67, 3.33, 5]);
    expect(divide(0.01, [1, 2])).to.deep.equal([0, 0.01]);
    expect(divide(0.3, [1, 1, 1])).to.deep.equal([0.1, 0.1, 0.1]);
  });

  it('Should accept texts, negative amounts and empty weights', () => {
    expect(divide('100.00', ['1', '1', '1'])).to.deep.equal([33.34, 33.33, 33.33]);
    expect(divide(-100, [1, 1, 1])).to.deep.equal([-33.34, -33.33, -33.33]);
    expect(divide(100, [1, 0, 2, undefined])).to.deep.equal([33.33, 0, 66.67, 0]);
    expect(divide(0, [1, 1])).to.deep.equal([0, 0]);
    expect(divide(100, [])).to.deep.equal([]);
  });

  it('Should always add up to the exact amount', () => {
    for (let i = 1; i <= 3000; ++i) {
      const amount = Math.round(((i * 7919) % 1000003)) / 100;
      const weights = Array.from({ length: 1 + (i % 45) }, (_, n) => ((i * 31 + n * 17) % 97) + 0.5);
      const total = weights.reduce((a, b) => a + b, 0);
      const parts = divide(amount, weights);
      expect(sum(parts)).to.equal(amount);
      parts.forEach((part, n) => expect(Math.abs(part - amount * weights[n] / total)).to.be.below(0.01001));
    }
  });

  it('Should use the division of the expense', () => {
    const estates = [{ num: 1, fraction: 1, resident: 0 }, { num: 2, fraction: 3, resident: 2 }];
    const parts = (type) => accounting.divideBetweenEstates(100, type && { type }, estates);
    expect(parts('fraction')).to.deep.equal([25, 75]);
    expect(parts(undefined)).to.deep.equal([25, 75]);
    expect(parts('equal')).to.deep.equal([50, 50]);
    expect(parts('resident')).to.deep.equal([0, 100]);
    expect(() => accounting.divideBetweenEstates(100, { type: 'equal' }, [])).to.throw('no estate');
  });
});
