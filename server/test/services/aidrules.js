import { expect } from 'chai';

const day = (value) => new Date(value + 'T00:00:00.000Z');
const iso = (date) => date.toISOString().slice(0, 10);

describe('Rules of the housing benefits', () => {
  let rules;
  before(async () => {
    rules = await import('../../services/aidrules.js');
  });
  const lease = (values) => ({ startdate: day('2026-01-01'), terms: [{ date: day('2026-01-01'), rent: 500, charges: 50 }, { date: day('2027-08-01'), rent: 600, charges: 60 }], aid: { office: 'caf', direct: true, amount: 200 }, ...values });

  it('Should declare the rent of July, without the charges, from July until March', () => {
    const get = (today, values) => rules.getDeclaration(lease(values), day(today));
    expect(get('2027-07-01')).to.include({ year: 2027, rent: 500, charges: 50, done: false });
    expect(get('2028-03-31')).to.include({ year: 2027, rent: 500 });
    expect(get('2028-04-01')).to.equal(undefined);
    expect(rules.getDeclaration(lease(), day('2028-04-01'), true)).to.include({ year: 2028, rent: 600 });
    expect(get('2027-09-01', { aidsteps: { rent: 2027 } }).done).to.equal(true);
    expect(get('2027-09-01', { startdate: day('2027-08-01') })).to.equal(undefined);
    expect(get('2027-12-01', { enddate: day('2027-10-31') })).to.equal(undefined);
    expect(get('2027-09-01', { aid: undefined })).to.equal(undefined);
  });

  it('Should find since when a debt has to be reported', () => {
    const get = (debts, today) => {
      const days = Object.keys(debts);
      const found = rules.getArrears((date) => debts[days.findLast((item) => day(item) <= date)] || 0, days.map(day), day(today));
      return found && [iso(found.since), iso(found.limit)];
    };
    expect(get({ '2027-01-02': 450 }, '2027-04-01')).to.equal(undefined);
    expect(get({ '2027-01-02': 451 }, '2027-01-02')).to.deep.equal(['2027-01-02', '2027-03-02']);
    // A small debt, after three months
    expect(get({ '2027-01-02': 100, '2027-03-02': 120 }, '2027-04-02')).to.deep.equal(['2027-04-02', '2027-06-02']);
    expect(get({ '2027-01-02': 100, '2027-03-02': 0, '2027-03-10': 100 }, '2027-05-02')).to.equal(undefined);
    // It is only over once everything is paid
    expect(get({ '2027-01-02': 500, '2027-02-02': 100 }, '2027-02-10')).to.deep.equal(['2027-01-02', '2027-03-02']);
  });

  it('Should not claim to the tenant what the office pays later', () => {
    const calls = ['2027-01', '2027-02', '2027-03'].map((month) => ({ type: 'rent', fromdate: day(month + '-01'), todate: day(month + '-28'), duedate: day(month + '-01'), total: 550, remaining: 0 }));
    const get = (remaining, payments, today, values) => rules.addAid(lease(values), calls.map((call, index) => ({ ...call, remaining: remaining[index] })), payments, day(today)).map(({ pending = 0 }) => pending);
    // January is complete with the money of February: the parts of both months are missing in February
    expect(get([0, 400, 550], [], '2027-02-10')).to.deep.equal([0, 400, 200]);
    expect(get([0, 200, 550], [{ payer: 'aid', date: day('2027-02-05'), amount: 200 }], '2027-02-10')).to.deep.equal([0, 200, 200]);
    expect(get([0, 400, 550], [], '2027-02-16')).to.deep.equal([0, 200, 200]);
    expect(get([0, 400, 550], [], '2027-02-10', { aid: { office: 'caf', amount: 200 } })).to.deep.equal([0, 0, 0]);
    expect(get([0, 550, 550], [], '2027-02-10', { aid: { office: 'caf', direct: true, amount: 200, fromdate: day('2027-02-01') } })).to.deep.equal([0, 200, 200]);
  });
});
