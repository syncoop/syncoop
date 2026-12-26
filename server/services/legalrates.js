/**
 * Legal interest rate of each half-year, in percents by year. This is the one of the creditors which are not private people: a condominium
 * or an SCI. An order gives it every half-year. The next ones are in the database: see LegalRateService.
 */
export const KNOWN_RATES = { '2023-1': 2.06, '2023-2': 4.22, '2024-1': 5.07, '2024-2': 4.92, '2025-1': 3.71, '2025-2': 2.76, '2026-1': 2.62, '2026-2': 2.75 };

export const isRate = (value) => typeof value === 'number' && value >= 0 && value <= 30;

export const isPeriod = (value) => /^20\d{2}-[12]$/.test(value);

export const getHalfYear = (date) => date.getUTCFullYear() + (date.getUTCMonth() < 6 ? '-1' : '-2');

/** First day of a half-year, and of the next one. */
export const getHalfYearStart = (period) => new Date(Date.UTC(Number(period.slice(0, 4)), period.endsWith('1') ? 0 : 6, 1));
export const getNextHalfYear = (date) => new Date(date.getUTCMonth() < 6 ? Date.UTC(date.getUTCFullYear(), 6, 1) : Date.UTC(date.getUTCFullYear() + 1, 0, 1));

const getText = (html) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|\u00a0|\u202f/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Rates of the page of service-public.fr, by half-year: a table with the year, the half-year, the rate of the private people, then the one of
 * the other cases. Anything else is ignored, such as the table of the higher rate which follows a judgment.
 */
export function readRates(html) {
  const rates = {};
  for (const [table] of String(html).matchAll(/<table[\s\S]*?<\/table>/gi)) {
    const text = getText(table);
    if (!/légal simple/i.test(text) || !/autres cas/i.test(text)) {
      continue;
    }
    for (const [, row] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => getText(cell));
      const half = /^([12]) ?(?:er|e|nd|d) semestre$/i.exec(cells[1] || '')?.[1];
      const [people, others] = cells.slice(2).map((cell) => /^(\d{1,2}(?:[,.]\d{1,2})?) ?%$/.exec(cell)?.[1]);
      if (cells.length !== 4 || !/^20\d{2}$/.test(cells[0]) || !half || !people || !others) {
        continue;
      }
      const period = cells[0] + '-' + half;
      const rate = Number(others.replace(',', '.'));
      // Another table with other values: nobody knows which one is right
      if (rates[period] !== undefined && rates[period] !== rate) {
        return {};
      }
      rates[period] = rate;
    }
  }
  return rates;
}
