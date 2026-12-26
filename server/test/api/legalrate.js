import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);
const day = (text) => new Date(text + 'T00:00:00.000Z');

/** Like the page of service-public.fr. */
const getPage = (rates, title = 'simple') => '<table class="a"><caption><span> Tableau - Taux d\'intérêt légal ' + title + '</span></caption><thead><tr><th colspan="2"></th><th>Le créancier est un particulier</th>'
  + '<th><strong>Autres cas (notamment le <span>créancier</span>)</strong></th></tr></thead><tbody>'
  + rates.map(([year, half, rate]) => '<tr><td><p>' + year + '</p></td><td><p>' + half + '<sup>' + (half === 1 ? 'er' : 'e') + '</sup> semestre</p></td><td><p><span>9,99 %</span></p></td><td><p><span>' + rate + '\u00a0%</span></p></td></tr>').join('')
  + '</tbody></table>';
const KNOWN = [[2026, 2, '2,75'], [2026, 1, '2,62'], [2025, 2, '2,76']];

describe('Legal interest rates', () => {
  let admin, user, service, pages, reads;
  const call = (method, path = '', body = undefined, token = admin.token) => api(method, '/legalrates' + path, { token, body });
  const getNotifications = (title) => context.db.collection('notifications').find({ user: new ObjectId(admin._id), title }).toArray();
  const getState = async (period) => (await call('GET')).data.rates.find((item) => item.period === period);

  before(async () => {
    admin = await createUser();
    user = await createUser();
    await context.db.collection('users').updateOne({ _id: new ObjectId(admin._id) }, { $set: { roles: ['ROLE_USER', 'ROLE_ADMIN'] } });
    const { default: Container } = await import('../../container.js');
    service = Container.get('legalrate');
    // Never the real page
    service.fetchPage = async () => {
      reads++;
      return pages;
    };
  });
  beforeEach(async () => {
    reads = 0;
    await context.db.collection('legalrates').deleteMany({});
  });
  after(async () => {
    delete service.fetchPage;
    await context.db.collection('legalrates').deleteMany({});
  });

  it('Should read the table of the simple rate only', async () => {
    const { readRates } = await import('../../services/legalrates.js');
    expect(readRates(getPage(KNOWN) + getPage([[2026, 1, '7,62']], 'majoré'))).to.eql({ '2026-2': 2.75, '2026-1': 2.62, '2025-2': 2.76 });
    expect(readRates(getPage(KNOWN) + getPage([[2026, 1, '7,62']]))).to.eql({});
    expect(readRates('<table><tr><td>2026</td></tr></table>')).to.eql({});
  });

  it('Should propose the next rate once, before its half-year', async () => {
    pages = getPage([[2027, 1, '2,60'], ...KNOWN]);
    await service.runDaily(day('2026-12-01'));
    expect(reads).to.equal(0);
    await service.runDaily(day('2026-12-20'));
    await service.runDaily(day('2026-12-21'));
    expect(reads).to.equal(1);
    expect(await getState('2027-1')).to.include({ state: 'proposed', rate: 2.6 });
    expect(await getNotifications('notif.legalrate')).to.have.length(1);
    expect(await service.getRates()).to.not.have.property('2027-1');
    expect(await service.getProposed()).to.eql({ '2027-1': 2.6 });
  });

  it('Should not trust a page whose known rates are different', async () => {
    pages = getPage([[2027, 1, '2,60'], [2026, 2, '6,84'], ...KNOWN.slice(1), [2025, 1, '3,71']]);
    expect(await service.search(day('2026-12-20')).catch(({ code }) => code)).to.equal('rate_page');
    pages = 'Nothing';
    expect(await service.search(day('2026-12-20')).catch(({ code }) => code)).to.equal('rate_page');
    await service.runDaily(day('2026-12-20'));
    expect(await service.getProposed()).to.eql({});
  });

  it('Should tell the administrators once when nothing is found in time', async () => {
    pages = getPage(KNOWN);
    await service.runDaily(day('2027-01-10'));
    expect(await getNotifications('notif.legalrate_missing')).to.have.length(0);
    await service.runDaily(day('2027-01-23'));
    await service.runDaily(day('2027-01-24'));
    expect(await getNotifications('notif.legalrate_missing')).to.have.length(1);
    pages = getPage([[2027, 1, '2,60'], ...KNOWN]);
    await service.runDaily(day('2027-01-25'));
    expect(await getState('2027-1')).to.include({ state: 'proposed', rate: 2.6 });
  });

  it('Should still ask for the rates which were missed', async () => {
    expect(service.getExpected(day('2028-01-10'))).to.eql(['2027-1', '2027-2', '2028-1']);
    pages = getPage([[2028, 1, '2,40'], [2027, 2, '2,50'], [2027, 1, '2,60'], ...KNOWN]);
    await service.runDaily(day('2028-01-10'));
    expect(await service.getProposed()).to.eql({ '2027-1': 2.6, '2027-2': 2.5, '2028-1': 2.4 });
  });

  it('Should let only an administrator confirm a valid rate', async () => {
    expect((await call('GET', '', undefined, user.token)).status).to.equal(401);
    expect((await call('PUT', '/2026-2', { rate: 3 }, user.token)).status).to.equal(401);
    expect((await call('POST', '/search', {}, user.token)).status).to.equal(401);
    for (const [period, rate] of [['2026-3', 3], ['2026-2', 31], ['2026-2', ''], ['2026-2', 'x'], ['2099-1', 3]]) {
      expect((await call('PUT', '/' + period, { rate })).status, period + ' ' + rate).to.equal(400);
    }
    expect((await call('PUT', '/2026-2', { rate: 2.8 })).status).to.equal(200);
    expect(await getState('2026-2')).to.include({ state: 'confirmed', rate: 2.8 });
    expect((await service.getRates())['2026-2']).to.equal(2.8);
  });

  it('Should respect the setting which turns the search off', async () => {
    const { default: config } = await import('../../config.js');
    config.legalRatesSearch = false;
    try {
      expectCode(await call('POST', '/search', {}), 'rate_search');
      await service.runDaily(day('2027-01-23'));
      expect(reads).to.equal(0);
      expect(await getState('2027-1')).to.include({ state: 'missing' });
    } finally {
      config.legalRatesSearch = true;
    }
  });

  it('Should already use a rate which is not confirmed, and mark it', async () => {
    const c = await createCondominium(ago(20));
    const owner = await createUser();
    const target = c.estates[0]._id;
    const late = (method, path, body) => api(method, c.base + '/late/' + path, { token: c.admin.token, body });
    await api('POST', c.base + '/estate/' + target + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    await getBooks(c).write('450-1', '701', 10000, { body: { date: ago(15).toISOString() } });
    await context.db.collection('reminders').insertOne({ condo: new ObjectId(c.condo._id), target: new ObjectId(target), payer: 'user:' + owner._id, kind: 'formal', date: ago(10), amount: 1, created: new Date() });

    // Whatever the day of the test: no rate is confirmed, and these ones were found
    const { getHalfYear } = await import('../../services/legalrates.js');
    const periods = [...new Set([getHalfYear(ago(11)), getHalfYear(new Date())])];
    const getRates = service.getRates;
    service.getRates = async () => {
      const stored = await context.db.collection('legalrates').find({ state: 'confirmed' }).toArray();
      return Object.fromEntries(stored.map(({ period, rate }) => [period, rate]));
    };
    const getFee = async () => (await late('GET', target)).data.fees[0];
    try {
      await context.db.collection('legalrates').insertMany(periods.map((period) => ({ period, state: 'proposed', rate: 5 })));
      const { data: proposal } = await late('POST', target + '/interest', {});
      expect(proposal.proposed).to.eql(Object.fromEntries(periods.map((period) => [period, 5])));
      expect(proposal.missing).to.eql([]);
      expect(proposal.segments.every(({ rate, unconfirmed }) => rate === 5 && unconfirmed)).to.equal(true);
      const { status, data } = await late('POST', target + '/fee', { kind: 'interest' });
      expect(status, JSON.stringify(data)).to.equal(200);
      expect((await getFee()).rate).to.equal('unconfirmed');
      const confirm = (rate) => Promise.all(periods.map((period) => context.db.collection('legalrates').updateOne({ period }, { $set: { state: 'confirmed', rate } })));
      await confirm(5);
      expect((await getFee()).rate).to.equal(undefined);
      await confirm(6);
      expect((await getFee()).rate).to.equal('changed');
    } finally {
      service.getRates = getRates;
    }
  });
});
