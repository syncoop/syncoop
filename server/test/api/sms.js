import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { expectCode, getBooks } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { YEAR, createSCI } from '../sci.js';
import { context } from '../setup.js';

const DAY = 86400000;

describe('Text messages', () => {
  let c, owner, token, providers;
  let sent = [];
  let refused = false;
  const ovh = { application: 'AK', secret: 'AS', consumer: 'CK', account: 'sms-ab1-1' };
  before(async () => {
    providers = useProviders((url, { method, body, headers }) => {
      if (url.startsWith('https://api.brevo.com/v3')) {
        if (headers['api-key'] !== 'good') {
          return { status: 401, body: { code: 'unauthorized', message: 'Key not found' } };
        }
        if (method === 'POST' && refused) {
          return { status: 400, body: { code: 'not_enough_credits', message: 'No credit' } };
        }
        if (method === 'POST') {
          sent.push(JSON.parse(body));
        }
        return { body: { messageId: 1 } };
      }
      const path = url.replace('https://eu.api.ovh.com/1.0', '');
      if (path === '/auth/time') {
        return { body: 1700000000 };
      }
      expect(headers).to.include({ 'X-Ovh-Application': 'AK', 'X-Ovh-Consumer': 'CK', 'X-Ovh-Timestamp': '1700000000' });
      expect(headers['X-Ovh-Signature']).to.match(/^\$1\$[0-9a-f]{40}$/);
      if (path.includes('/senders/')) {
        return { body: { status: 'waitingValidation' } };
      }
      if (method === 'POST') {
        sent.push(JSON.parse(body));
        return { body: { ids: [5], validReceivers: JSON.parse(body).receivers, invalidReceivers: [] } };
      }
      return { body: { creditsLeft: 10 } };
    });
    c = await createCondominium(new Date(Date.now() - 60 * DAY), 'fr');
    token = c.admin.token;
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: owner.email } } });
    await context.db.collection('users').updateOne({ username: owner.username }, { $set: { 'contact.mobile': '06 12 34 56 78' } });
    await getBooks(c).write('450-1', '701', 300, { body: { date: new Date(Date.now() - 55 * DAY).toISOString() } });
  });
  after(() => providers.stop());

  const connect = (provider, body) => api('PUT', '/hoa/' + c.hoa._id + '/sms/' + provider, { token, body });
  const remind = (channels) => api('POST', c.base + '/late', { token, body: { kind: 'friendly', targets: [c.estates[0]._id], channels } });
  const getMobiles = async () => (await api('GET', c.base + '/late/mobiles', { token })).data;

  it('Should only keep the mobile phones, with the country of the address', async () => {
    const { getMobile } = await import('../../services/phones.js');
    expect(getMobile('06 12 34 56 78')).to.equal('+33612345678');
    expect(getMobile('+33 7 56 78 90 12')).to.equal('+33756789012');
    expect(getMobile('0692 12 34 56', { country: 'FR', postalcode: '97400' })).to.equal('+262692123456');
    expect(getMobile('0471 12 34 56', { country: 'BE', postalcode: '1000' })).to.equal('+32471123456');
    ['01 23 45 67 89', '', undefined, 'abc', '0612'].forEach((value) => expect(getMobile(value), String(value)).to.equal(undefined));
  });

  it('Should write with the letters of the basic alphabet', async () => {
    const { toBasic } = await import('../../services/SmsService.js');
    expect(toBasic('Copropriété « Les Hêtres » : 1\u202f234,50 € dus à ce jour, çà et là 🙂')).to.equal('Copropriété " Les Hetres " : 1 234,50 EUR dus à ce jour, çà et là '.replaceAll('ç', 'c'));
  });

  it('Should connect an account after checking it', async () => {
    expect((await getMobiles()).provider).to.equal(undefined);
    expectCode(await connect('brevo', { key: 'wrong', sender: 'Syndic' }), 'mail_provider');
    expectCode(await connect('brevo', { key: 'good', sender: 'Too long a name' }), 'mail_provider');
    expect((await connect('brevo', { key: 'good', sender: 'Syndic' })).data).to.include({ saved: true, test: false });
    const { data } = await api('GET', '/hoa/' + c.hoa._id + '/sms', { token });
    expect(data.map(({ provider }) => provider)).to.eql(['brevo', 'ovhsms']);
    expect(JSON.stringify(data)).to.not.contain('good');
    expect((await api('GET', '/hoa/' + c.hoa._id + '/sms', { token: owner.token })).status).to.equal(401);
  });

  it('Should only use the number of a co-owner who shares it', async () => {
    expect(await getMobiles()).to.eql({ provider: 'Brevo', targets: {} });
    expectCode(await remind(['sms']), 'sms_mobile');
    await api('PUT', c.base + '/sharing', { token: owner.token, body: { shared: true } });
    expect(await getMobiles()).to.eql({ provider: 'Brevo', targets: { [c.estates[0]._id]: ['+33 ••• 78'] } });
  });

  it('Should remind by text message, only when a manager asks', async () => {
    expect(sent).to.eql([]);
    refused = true;
    expectCode(await remind(['sms']), 'mail_provider');
    refused = false;
    expect((await remind(['fax'])).status).to.equal(400);
    const { data } = await remind(['sms']);
    expect(data.done[0].channels).to.eql(['sms']);
    expect(sent).to.have.length(1);
    expect(sent[0]).to.include({ sender: 'Syndic', recipient: '33612345678', type: 'transactional' });
    expect(sent[0].content).to.contain('300,00 EUR').and.to.contain('lot 1').and.not.match(/[{}]|undefined/);
    expectCode(await remind(['sms']), 'reminder_recent');
    expect((await api('GET', c.base + '/late/' + c.estates[0]._id, { token })).data.history[0].channels).to.eql(['sms']);
  });

  it('Should remind an assembly once a day to those who did not answer', async () => {
    const { data } = await api('POST', c.base + '/meeting/assembly', { token, body: { label: 'AG', type: 'ordinary', date: new Date(Date.now() + 40 * DAY).toISOString() } });
    const path = c.base + '/meeting/assembly/' + data._id;
    expectCode(await api('POST', path + '/sms', { token }), 'sms_mobile'); // Still a draft
    await context.db.collection('assemblies').updateOne({ _id: new ObjectId(data._id) }, { $set: { state: 'published' } });
    expect((await api('GET', path + '/sms', { token })).data).to.deep.include({ provider: 'Brevo' }).and.to.have.property('people').with.length(1);
    expect((await api('POST', path + '/sms', { token: owner.token })).status).to.equal(401);
    refused = true;
    expectCode(await api('POST', path + '/sms', { token }), 'mail_provider');
    refused = false;
    sent = [];
    expect((await api('POST', path + '/sms', { token })).data.sent).to.equal(1);
    expect(sent[0].content).to.contain('assemblée générale').and.not.match(/[{}]|undefined/);
    expectCode(await api('POST', path + '/sms', { token }), 'reminder_recent');
    await context.db.collection('assemblies').updateOne({ _id: new ObjectId(data._id) }, { $set: { 'participants.0.attend': false } });
    expect((await api('GET', path + '/sms', { token })).data.people).to.eql([]);
  });

  it('Should use OVHcloud for the tenants, whose names of sender are approved first', async () => {
    const s = await createSCI({ admin: c.admin, hoa: c.hoa });
    await api('DELETE', '/hoa/' + c.hoa._id + '/sms/brevo', { token });
    expectCode(await connect('ovhsms', { ...ovh, sender: 'Syndic' }), 'mail_provider');
    expect((await connect('ovhsms', ovh)).status).to.equal(200);
    const tenants = [{ firstname: 'Tina', lastname: 'Tenant', phone: '07 56 78 90 12' }, { firstname: 'Tom', lastname: 'Tenant', phone: '01 23 45 67 89' }];
    const lease = await s.f('POST', '/lease', { property: s.property._id, tenants, startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 0, paymentday: 5 });
    sent = [];
    const { data } = await api('POST', s.base + '/late', { token, body: { kind: 'friendly', targets: [lease.data._id], channels: ['email', 'sms'] } });
    expect(data.done[0].channels).to.eql(['sms']); // No email address
    expect(sent).to.have.length(1);
    expect(sent[0]).to.deep.include({ receivers: ['+33756789012'], noStopClause: true, senderForResponse: true });
    expect(sent[0].message).to.contain('loyer');
  });
});
