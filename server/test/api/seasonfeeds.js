import { expect } from 'chai';
import { api } from '../helpers.js';
import { expectCode } from '../books.js';
import { YEAR, createSCI } from '../sci.js';
import { pendingStays, readCalendar, readStatement } from '../../services/seasonfeeds.js';

const calendar = event => ['BEGIN:VCALENDAR', 'VERSION:2.0', event, 'END:VCALENDAR'].join('\r\n');
const event = ['BEGIN:VEVENT', 'UID:test', 'SUMMARY:Reserved', 'DTSTART;VALUE=DATE:20260601', 'DTEND;VALUE=DATE:20260603', 'END:VEVENT'].join('\r\n');
const header = 'id;arrivee;depart;brut;menage;commission;taxe\n';

describe('Tourist rental imports', () => {
  it('Uses exclusive departures, stable IDs and full snapshots', () => {
    const feed = { source: 'Test', property: '1', events: readCalendar(calendar(event + '\r\n' + event)) };
    const [stay] = pendingStays([feed], []);
    expect(feed.events).to.have.length(1);
    expect(stay.nights).to.equal(2);
    expect(stay.todate.toISOString()).to.equal('2026-06-02T00:00:00.000Z');
    expect(stay.reserved).to.equal(true);
    const changed = readCalendar(calendar(event.replace('0603', '0604').replace('Reserved', 'Not available')));
    expect(changed[0].reserved).to.equal(false);
    expect(pendingStays([{ ...feed, events: changed }], [stay])).to.be.empty;
    expect(readCalendar(calendar(event.replace('SUMMARY:Reserved', 'STATUS:CANCELLED')))).to.be.empty;
    expect(() => readCalendar(calendar(event).slice(0, -5))).to.throw();
    expect(readCalendar(calendar(event.replace('UID:test', 'UID:test@syncoop')))).to.be.empty;
    const statement = readStatement(header + 'ref;2026-06-01;2026-06-03;80,50;0;2;0');
    expect(pendingStays([{ ...feed, statement }], [])).to.have.length(1);
    expect(pendingStays([feed, { ...feed, source: 'Other' }], []).every(s => s.conflict)).to.equal(true);
    const adjacent = readCalendar(calendar(event.replace('0603', '0605').replace('0601', '0603')));
    expect(pendingStays([feed, { ...feed, source: 'Other', events: adjacent }], []).some(s => s.conflict)).to.equal(false);
  });

  it('Imports a statement twice and records only one income after validation', async () => {
    const s = await createSCI({ regime: 'bic' });
    const data = { source: 'Platform', property: s.property._id, csv: header + 'ref;' + YEAR + '-04-01;' + YEAR + '-04-03;120;0;12;0' };
    const list = async () => (await s.f('GET', '/seasonfeeds')).data;
    for (let i = 0; i < 2; i++) {
      const result = await s.f('POST', '/seasonfeeds', data);
      expect(result.status, JSON.stringify(result.data)).to.equal(200);
    }
    const { feeds, pending } = await list();
    expect(feeds).to.have.length(1);
    expect(pending).to.have.length(1);
    const calendarItems = async () => (await api('GET', s.base + '/calendar', { token: s.admin.token })).data.filter(item => item.type === 'stay');
    const before = await calendarItems();
    expect(before).to.have.length(1);
    expect(before[0].status).to.equal('reserved');
    expect((await s.f('GET', '/seasons/' + YEAR)).data.seasons).to.be.empty;
    const saved = await s.f('POST', '/season', pending[0]);
    expect(saved.status, JSON.stringify(saved.data)).to.equal(200);
    expectCode(await s.f('POST', '/season', pending[0]), 'season_changed');
    expect((await list()).pending).to.be.empty;
    const after = await calendarItems();
    expect(after).to.have.length(1);
    expect(after[0].amount).to.equal(108);
    const { identify } = await import('../../services/calendarfile.js');
    expect(identify({}, after)[0].key).to.equal(identify({}, before)[0].key);
    await s.f('DELETE', '/seasonfeeds/' + feeds[0]._id);
    expect((await list()).feeds).to.be.empty;
    expect((await s.f('GET', '/seasons/' + YEAR)).data.seasons).to.have.length(1);
  });
});
