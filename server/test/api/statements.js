import { expect } from 'chai';
import { getBooks } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

const pick = (list, code) => list.find((line) => line.code === code)?.amount;
const round = (value) => Math.round(value * 100) / 100;

describe('Balance sheet and result', () => {
  describe('Of an SCI', () => {
    let c;
    let rules;
    const getYear = async (year) => (await api('GET', c.base + '/accounting/exercises', { token: c.admin.token })).data.find(({ label }) => label === String(year));
    const read = async (year) => (await c.getStatements((await getYear(year))._id)).data;

    before(async () => {
      rules = await import('../../services/scirules.js');
      c = await createSCI({ regime: 'is' });
      const lease = await c.f('POST', '/lease', { property: c.property._id, type: 'empty', tenants: [{ firstname: 'T', lastname: 'T' }], startdate: NEXT + '-01-01', rent: 1000, charges: 100 });
      expect(lease.status, JSON.stringify(lease.data)).to.equal(200);
      await c.operate('property_tax', 900, { date: YEAR + '-12-31' });
      await c.operate('utilities', 70, { date: YEAR + '-01-01' });
      await c.operate('insurance', 500, { date: YEAR + '-12-31' });
      await c.operate('other_expense', 333, { date: YEAR + '-12-31' });
      expect((await c.operate('insurance', 480, { date: NEXT + '-01-01' })).status).to.equal(200);
    });

    it('Should expect the rents, the interest and the usual expenses until the end of the year', async () => {
      const loan = { amount: 60000, rate: 3, months: 120, firstdate: NEXT + '-01-01', insurance: 10 };
      expect((await c.f('POST', '/loan', { label: 'Bank', ...loan })).status).to.equal(200);
      const { forecast, closed } = await read(NEXT);
      expect(closed).to.equal(false);
      // Whatever the day: what is already recorded, and the rest of the year
      expect(pick(forecast.income, '706')).to.equal(12000);
      expect(pick(forecast.income, '708')).to.equal(1200);
      const interests = rules.getLoanSchedule(loan).slice(0, 12).reduce((sum, { interest }) => sum + interest, 0);
      expect(pick(forecast.expenses, '661')).to.equal(round(interests));
      const isOver = rules.getToday() >= new Date(NEXT + '-12-31');
      expect(pick(forecast.expenses, '635')).to.equal(isOver ? undefined : 900);
      // The insurance only misses the difference with the previous year, and the exceptional expenses are not expected again
      expect(pick(forecast.expenses, '616')).to.equal(480 + 120 + (isOver ? 0 : 20));
      expect(pick(forecast.expenses, '606')).to.equal(undefined);
      expect(pick(forecast.expenses, '658')).to.equal(undefined);
      expect(forecast.result).to.equal(round(forecast.totals.income - forecast.totals.expenses));
      expect(forecast.tax.tax).to.equal(rules.getCorporateTax({ profit: forecast.tax.taxable }).tax);
      expect(pick(forecast.expenses, '695')).to.equal(forecast.tax.tax);
    });

    it('Should only expect something for the current year', async () => {
      expect((await read(YEAR)).forecast).to.equal(undefined);
    });

    it('Should not change the accounts themselves', async () => {
      const { income, totals } = await read(NEXT);
      const calls = (await api('GET', c.base + '/accounting/exercise/' + (await getYear(NEXT))._id + '/entries', { token: c.admin.token })).data.filter(({ label }) => label.startsWith('Loyer'));
      expect(pick(income, '706')).to.equal(calls.length * 1000);
      expect(totals.assets).to.equal(totals.liabilities);
    });

    it('Should only be read by the members, and shared by the managers', async () => {
      const path = c.base + '/accounting/exercise/' + (await getYear(NEXT))._id + '/statements';
      const stranger = await createUser();
      expect((await api('GET', path, { token: c.associate.token })).status).to.equal(200);
      for (const [method, target, token] of [['GET', path, stranger.token], ['GET', path + '/file', stranger.token], ['POST', path, c.associate.token]]) {
        expect((await api(method, target, { token })).status, method + ' ' + target).to.equal(401);
      }
      for (const method of ['GET', 'POST']) {
        const unknown = c.base + '/accounting/exercise/' + c.property._id + '/statements' + (method === 'GET' ? '/file' : '');
        expect((await api(method, unknown, { token: c.admin.token })).status).to.equal(404);
      }
    });
  });

  it('Should expect the rest of the voted budget of a condominium, and the drafts', async () => {
    const books = getBooks(await createCondominium());
    const exercise = await books.getExercise();
    const { data: numbers } = await books.call('GET', '/accounting/numbers');
    const find = (code) => numbers.find((number) => number.code === code)._id;
    const lines = [{ number: find('601'), amount: 1000 }, { number: find('602'), amount: 100 }];
    expect((await books.call('PUT', '/accounting/voted/' + new Date(exercise.todate).getUTCFullYear(), { lines })).status).to.equal(200);
    await books.write('601', '401', 300);
    await books.write('602', '401', 80);
    for (const code of ['602', '604']) {
      expect((await books.write(code, '401', 50, { exercise: exercise._id, body: { state: 'draft', date: exercise.todate } })).status).to.equal(200);
    }
    const { management: { current } } = await books.get('/accounting/exercise/' + exercise._id + '/statements');
    expect(current.expenses.lines.map(({ code, actual, forecast }) => [code, actual, forecast])).to.deep.equal([['601', 300, 1000], ['602', 80, 130], ['604', 0, 50]]);
    expect(current.balance).to.include({ actual: -380, forecast: -80 });
  });
});
