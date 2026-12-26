import { expect } from 'chai';

describe('Rules of the furnished rentals', () => {
  let getCommercialShare;
  let getFurnishedResult;
  let getMicroResult;
  let getYearNights;
  before(async () => {
    ({ getCommercialShare, getFurnishedResult, getMicroResult, getYearNights } = await import('../../services/furnishedrules.js'));
  });

  it('Should use the depreciation kept from the previous years', () => {
    const result = getFurnishedResult({ rents: 20000, charges: 4000, depreciation: 5000, deferred: 8000, year: 2026 });
    expect(result).to.include({ limit: 16000, deducted: 13000, deferred: 0, taxable: 3000 });
    expect(getFurnishedResult({ rents: 5000, charges: 6000, depreciation: 3000, year: 2026 })).to.include({ limit: 0, deducted: 0, deferred: 3000, profit: -1000, losses: 1000 });
  });

  it('Should use the oldest deficits first, during ten years', () => {
    const deficits = [{ year: 2020, amount: 1000 }, { year: 2015, amount: 9000 }, { year: 2016, amount: 500 }];
    const values = { rents: 2000, charges: 800, depreciation: 0, deficits, year: 2026 };
    expect(getFurnishedResult(values)).to.deep.include({ usedlosses: 1200, taxable: 0, deficits: [{ year: 2020, amount: 300 }] });
    // The deficit of a professional is for their whole income
    expect(getFurnishedResult({ ...values, charges: 3000, professional: true })).to.include({ taxable: -1000, losses: 1500, usedlosses: 0 });
  });

  it('Should apply the limits and the allowances of the flat rate', () => {
    expect(getMicroResult({ receipts: { long: 10000, classified: 4000, tourism: 1000 }, year: 2026 })).to.include({ allowance: 7300, taxable: 7700, allowed: true, over: false });
    expect(getMicroResult({ receipts: { long: 400 }, year: 2026 })).to.include({ allowance: 305, taxable: 95 });
    expect(getMicroResult({ receipts: { long: 200 }, year: 2026 }).taxable).to.equal(0);
    const [high, low] = [{ long: 80000 }, { long: 70000 }];
    const allowed = (year, ...previous) => getMicroResult({ receipts: high, previous, year }).allowed;
    expect([allowed(2025, high, high), allowed(2025, high, low), allowed(2026, high, high), allowed(2025, high)]).to.deep.equal([false, true, true, true]);
    expect(getMicroResult({ receipts: { tourism: 15001 }, previous: [{ tourism: 16000 }, { tourism: 16000 }], year: 2026 })).to.include({ over: true, allowed: false });
  });

  it('Should compare the furnished receipts with the limit of a company', () => {
    const receipts = [{ year: 2023, total: 10000, furnished: 0 }, { year: 2024, total: 10000, furnished: 500 }, { year: 2025, total: 10000, furnished: 1000 }, { year: 2026, total: 10000, furnished: 1500 }];
    expect([2023, 2024, 2025, 2026].map((year) => getCommercialShare(receipts, year).state)).to.deep.equal(['none', 'ok', 'close', 'average']);
    expect(getCommercialShare(receipts.map((item) => ({ ...item, furnished: 1500 })), 2026).state).to.equal('exceeded');
  });

  it('Should divide the nights between the years', () => {
    const season = { fromdate: '2025-12-30', todate: '2026-01-02', nights: 4 };
    expect([2024, 2025, 2026, 2027].map((year) => getYearNights(season, year))).to.deep.equal([0, 2, 2, 0]);
    expect(getYearNights({ fromdate: '2025-03-01', todate: '2025-03-31', nights: 12 }, 2025)).to.equal(12);
  });
});
