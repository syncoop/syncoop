import { expect } from 'chai';

describe('SCI rules', () => {
  let rules;
  before(async () => {
    rules = await import('../../services/scirules.js');
  });

  const day = (value) => new Date(value + 'T00:00:00.000Z');
  let count = 0;
  const move = (date, from, to, shares, right = 'full') => ({ _id: String(++count).padStart(6, '0'), date: day(date), from, to, count: shares, right });

  it('Should take the current day of the users, not the one of UTC', () => {
    expect(rules.getToday('2026-12-24T23:30:00Z').toISOString()).to.equal('2026-12-25T00:00:00.000Z');
    expect(rules.getToday('2026-07-01T21:59:00Z').toISOString()).to.equal('2026-07-01T00:00:00.000Z');
  });

  it('Should follow the shares, with a split ownership', () => {
    const moves = [move('2024-01-01', undefined, 'A', 100), move('2024-03-01', 'A', 'B', 40), move('2024-06-01', 'A', 'C', 60, 'bare')];
    expect(Object.fromEntries(rules.getHoldings(moves, day('2024-05-31')))).to.deep.equal({ A: { usufruct: 60, bare: 60 }, B: { usufruct: 40, bare: 40 } });
    expect(Object.fromEntries(rules.getHoldings(moves))).to.deep.equal({ A: { usufruct: 60, bare: 0 }, B: { usufruct: 40, bare: 40 }, C: { usufruct: 0, bare: 60 } });
    expect(rules.getShareTotal(rules.getHoldings(moves))).to.equal(100);
    expect(() => rules.getHoldings([...moves, move('2024-07-01', 'A', 'B', 1)])).to.throw(RangeError);
    expect(() => rules.getHoldings([...moves, move('2024-02-01', 'B', 'A', 1)])).to.throw(RangeError);
  });

  it('Should give the income to the associates of the end of the year, or according to the time', () => {
    const moves = [move('2024-01-01', undefined, 'A', 100), move('2025-07-02', 'A', 'B', 50)];
    const income = { gross: 10000, expenses: 2000, interests: 1000 };
    const get = (prorata) => rules.shareIncome(income, moves, day('2025-01-01'), day('2025-12-31'), prorata).map(({ associate, result }) => [associate, result]);
    expect(get(false)).to.deep.equal([['A', 3500], ['B', 3500]]);
    // 183 days out of 365 for half of the shares, each amount being rounded
    expect(get(true)).to.deep.equal([['A', 5245.2], ['B', 1754.8]]);
  });

  it('Should give the profit to the usufructuary and the deficit to the bare owner', () => {
    const moves = [move('2024-01-01', undefined, 'A', 10), move('2024-01-01', 'A', 'B', 10, 'bare')];
    const get = (expenses) => rules.shareIncome({ gross: 1000, expenses, interests: 0 }, moves, day('2025-01-01'), day('2025-12-31')).map(({ result }) => result + 0);
    expect(get(400)).to.deep.equal([600, 0]);
    expect(get(1400)).to.deep.equal([0, -400]);
  });

  it('Should calculate a loan until its last cent', () => {
    const schedule = rules.getLoanSchedule({ amount: 100000, rate: 3, months: 120, firstdate: day('2026-01-31'), insurance: 10 });
    expect(schedule).to.have.length(120);
    expect(schedule[0]).to.include({ interest: 250, capital: 715.61, insurance: 10, total: 975.61 });
    expect(schedule[1].date).to.deep.equal(day('2026-02-28'));
    expect(schedule.at(-1).remaining).to.equal(0);
    expect(Math.round(schedule.reduce((sum, { capital }) => sum + capital * 100, 0))).to.equal(10000000);
    expect(rules.getLoanSchedule({ amount: 100, rate: 0, months: 3, firstdate: day('2026-01-01') }).map(({ capital }) => capital)).to.deep.equal([33.33, 33.33, 33.34]);
  });

  it('Should call for the days of the lease', () => {
    const lease = { startdate: day('2026-01-16'), enddate: day('2026-03-10'), terms: [{ date: day('2026-01-16'), rent: 310, charges: 31 }, { date: day('2026-02-10'), rent: 620, charges: 31 }] };
    expect(rules.getMonthlyCall(lease, '2025-12')).to.equal(undefined);
    expect(rules.getMonthlyCall(lease, '2026-01')).to.include({ rent: 160, charges: 16 });
    expect(rules.getMonthlyCall(lease, '2026-02')).to.include({ rent: 310, charges: 31 }); // The new rent starts with the next month
    expect(rules.getMonthlyCall(lease, '2026-03')).to.include({ rent: 200, charges: 10 });
    expect(rules.getMonthlyCall(lease, '2026-04')).to.equal(undefined);
  });

  it('Should never lose a cent, whatever is paid and given back', () => {
    let seed = 7;
    const random = (max) => {
      seed = (seed * 16807) % 2147483647;
      return seed % max;
    };
    const cents = (value) => Math.round(value * 100);
    const date = () => new Date(Date.UTC(2026, random(12), 1 + random(28)));
    for (let round = 0; round < 500; ++round) {
      const calls = Array.from({ length: 1 + random(6) }, (_, index) => ({ _id: 'c' + index, duedate: date(), rent: random(100000) / 100, charges: random(20000) / 100, vat: round % 2 ? random(20000) / 100 : 0 }));
      const payments = Array.from({ length: random(8) }, (_, index) => ({ _id: 'p' + index, date: date(), amount: (random(120000) - 40000) / 100 }));
      const result = rules.allocatePayments(calls, payments);
      const sum = (list) => list.reduce((total, value) => total + cents(value), 0);
      const due = sum(calls.flatMap(({ rent, charges, vat }) => [rent, charges, vat]));
      const received = sum(payments.map(({ amount }) => amount));
      const states = [...result.calls.values()];
      const remaining = sum(states.map((state) => state.remaining));
      expect(due - remaining + cents(result.advance), 'round ' + round).to.equal(received);
      states.forEach((state) => expect(Math.min(state.remaining, state.paid)).to.be.at.least(0));
      for (const { amount, rent, charges, vat, advance, refunds, returned } of result.payments) {
        expect(sum([rent, charges, vat, advance, ...refunds.map((item) => item.amount)])).to.equal(cents(amount));
        returned.forEach((item) => expect(sum([item.rent, item.charges, item.vat])).to.equal(cents(item.amount)));
        ['rent', 'charges', 'vat'].forEach((part) => expect(sum(returned.map((item) => item[part]))).to.be.at.most(cents({ rent, charges, vat }[part])));
      }
      // Something is due and paid in advance at the same time only by mistake
      expect(remaining > 0 && result.advance > 0).to.equal(false);
    }
  });

  it('Should give the payments to the oldest calls, and use the credits', () => {
    const call = (id, date, rent, charges) => ({ _id: id, duedate: day(date), rent, charges });
    const calls = [call('1', '2026-01-01', 500, 50), call('2', '2026-02-01', 500, 50), call('3', '2026-02-15', 0, -30), call('4', '2026-03-01', 500, 50)];
    const { calls: states, payments, advance } = rules.allocatePayments(calls, [{ _id: 'a', date: day('2026-01-05'), amount: 550 }, { _id: 'b', date: day('2026-02-05'), amount: 520 }]);
    expect(states.get('1').remaining).to.equal(0);
    // 520 €, then the credit of 30 € for the end of February
    expect(states.get('2')).to.include({ remaining: 0, paid: 550 });
    expect(states.get('4').remaining).to.equal(550);
    expect(payments.map(({ rent, charges }) => [rent, charges])).to.deep.equal([[500, 50], [500, 20], [0, 30]]);
    expect(advance).to.equal(0);
    expect(rules.allocatePayments([], [{ _id: 'a', date: day('2026-01-05'), amount: 100 }, { _id: 'b', date: day('2026-01-06'), amount: -40 }]).advance).to.equal(60);
  });

  it('Should use a credit note for its own invoice first, then for the others', () => {
    const call = (id, date, rent, charges, vat, corrects) => ({ _id: id, duedate: day(date), rent, charges, vat, ...(corrects && { corrects }) });
    const invoices = [call('1', '2026-01-01', 1000, 100, 220), call('2', '2026-02-01', 1000, 100, 220)];
    const allocate = (credit, payments) => rules.allocatePayments([...invoices, credit], payments);
    // Nothing paid: the second one is reduced although the first one is older
    let result = allocate(call('c', '2026-02-10', -500, -50, -110, '2'), []);
    expect(result.calls.get('1')).to.include({ remaining: 1320, paid: 0 });
    expect(result.calls.get('2')).to.deep.include({ remaining: 660, paid: 0, credited: { rent: 500, charges: 50, vat: 110 } });
    expect(result.payments).to.deep.equal([]);
    // Already paid: it pays the next one, then the rest is given back
    result = allocate(call('c', '2026-01-10', -1000, -100, -220, '1'), [{ _id: 'a', date: day('2026-01-05'), amount: 1320 }, { _id: 'b', date: day('2026-02-05'), amount: 800 }, { _id: 'r', date: day('2026-03-05'), amount: -800 }]);
    expect(result.calls.get('1')).to.include({ remaining: 0, paid: 1320 });
    expect(result.calls.get('2')).to.include({ remaining: 0, paid: 1320 });
    expect(result.payments.map(({ credit }) => !!credit)).to.deep.equal([false, true, false]);
    expect(result.payments[2].refunds).to.deep.equal([{ date: day('2026-03-05'), amount: 800 }]);
    expect(result.advance).to.equal(0);
  });

  it('Should depreciate by day, and never the land', () => {
    const asset = { value: 80000, years: 50, startdate: day('2026-07-01') };
    expect(rules.getDepreciation(asset, day('2026-12-31'))).to.equal(800);
    expect(rules.getDepreciation(asset, day('2027-12-31'))).to.equal(2400);
    expect(rules.getDepreciation(asset, day('2100-12-31'))).to.equal(80000);
    expect(rules.getDepreciation({ ...asset, disposaldate: day('2026-12-31') }, day('2027-12-31'))).to.equal(800);
    expect(rules.getDepreciation({ ...asset, years: 0 }, day('2027-12-31'))).to.equal(0);
    expect(rules.getDepreciation(asset, day('2026-06-30'))).to.equal(0);
  });

  it('Should estimate the corporate tax', () => {
    expect(rules.getCorporateTax({ profit: 60000, reduced: true }).tax).to.equal(10750);
    expect(rules.getCorporateTax({ profit: 60000 }).tax).to.equal(15000);
    expect(rules.getCorporateTax({ profit: 60000, reduced: true, months: 6 }).tax).to.equal(12875);
    expect(rules.getCorporateTax({ profit: 10000, previouslosses: 4000, reduced: true })).to.include({ tax: 900, usedlosses: 4000, losses: 0 });
    expect(rules.getCorporateTax({ profit: -500, previouslosses: 100 })).to.include({ tax: 0, losses: 600 });
  });

  it('Should revise a rent with the index', () => {
    expect(rules.reviseRent(800, 143.46, 145.47)).to.equal(811.21);
  });
});
