import { expect } from 'chai';

describe('Next date of the expenses', () => {
  let next;
  before(async () => {
    const { getNextDate } = await import('../../services/ExpenseService.js');
    next = (type, factor, fromdate, from, todate) => getNextDate({ frequency: { type, factor }, fromdate: new Date(fromdate), todate: todate && new Date(todate) }, new Date(from))?.toISOString().slice(0, 10);
  });

  it('Should be the first date from today', () => {
    expect(next('monthly', 1, '2026-01-31', '2026-02-10')).to.equal('2026-02-28');
    expect(next('monthly', 3, '2026-01-15', '2026-04-16')).to.equal('2026-07-15');
    expect(next('weekly', 2, '2026-01-01', '2026-01-02')).to.equal('2026-01-15');
    expect(next('yearly', 1, '2020-05-01', '2026-06-01')).to.equal('2027-05-01');
    expect(next('monthly', 1, '2026-05-01', '2026-01-01')).to.equal('2026-05-01');
  });

  it('Should include today', () => {
    expect(next('monthly', 1, '2026-01-15', '2026-03-15T18:00:00Z')).to.equal('2026-03-15');
    expect(next('monthly', 1, '2026-01-31T20:00:00Z', '2026-12-31', '2026-12-31')).to.equal('2026-12-31');
    expect(next('once', 1, '2026-03-15', '2026-03-15T18:00:00Z')).to.equal('2026-03-15');
  });

  it('Should be empty once the expense is over', () => {
    expect(next('once', 1, '2026-01-15', '2026-01-16')).to.equal(undefined);
    expect(next('monthly', 1, '2026-01-15', '2026-03-16', '2026-04-01')).to.equal(undefined);
    expect(next('monthly', 1, '2026-01-15', '2026-03-01', '2026-03-15')).to.equal('2026-03-15');
  });
});
