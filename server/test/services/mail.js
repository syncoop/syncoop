import { expect } from 'chai';
import { createPDF } from '../pdf.js';

const day = (value) => new Date(value);
const find = ({ events }) => Object.fromEntries(events.map(({ state, date }) => [state, date.toISOString()]));

describe('Letter providers', () => {
  let ar24, mysendingbox, maileva, address, secrets, seal;
  const realfetch = globalThis.fetch;
  let calls;
  before(async () => {
    [ar24, mysendingbox, maileva, address, secrets, seal] = await Promise.all(['modules/ar24/index', 'modules/mysendingbox/index', 'modules/maileva/index', 'services/mail/address', 'services/mail/secrets', 'services/mail/seal'].map((name) => import('../../' + name + '.js')));
  });
  afterEach(() => {
    globalThis.fetch = realfetch;
  });
  const answer = (handler) => {
    calls = [];
    globalThis.fetch = async (url, options = {}) => {
      calls.push({ url: String(url), ...options });
      const { status = 200, body } = await handler(String(url), options);
      return new Response(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body), { status });
    };
  };
  const person = { firstname: 'Ada', lastname: 'Doe', email: 'ada@test.com', address: { street: '1 rue du Test', postalcode: '67000', city: 'Strasbourg', country: 'FR' } };
  const letter = { id: 'abc', method: 'registered', sender: { name: 'Syndic', email: 's@test.com', address: person.address }, recipient: person, subject: 'Letter', file: createPDF(), filename: 'letter.pdf', auth: 'hash' };

  it('Should sign and decrypt as in the documentation of AR24', () => {
    const [key, date] = ['7X9gx9E3Qx4EiUdB63nc', '2021-05-26 14:00:00'];
    expect(ar24.getSignature(key, date)).to.equal('bDop0cbjKpkySlpvnNGvBMg7PuYFFgPPqTTS2RAHoY0=');
    expect(() => ar24.readAnswer('other', date, 'WwBOU6s8DaMWmYdctBJwfuoujFgVygBUjhsbdf8eWqQ=')).to.throw();
    expect(ar24.readAnswer(key, date, '{"status":"token_invalid"}')).to.eql({ status: 'token_invalid' });
  });

  it('Should read the dates of AR24 in the time of France', () => {
    expect(ar24.toDate('2026-07-01 12:00:00').toISOString()).to.equal('2026-07-01T10:00:00.000Z');
    expect(ar24.toDate('2026-12-01 12:00:00').toISOString()).to.equal('2026-12-01T11:00:00.000Z');
    expect(ar24.toDate('')).to.equal(undefined);
    const { events, proofs, price } = ar24.readMail({ ts_ev_date: '2026-12-01 12:00:00', refused_date: '2026-12-02 12:00:00', proof_ev_url: 'a', proof_rf_url: 'b', proof_ar_url: 'c', price_ht: '3.99' });
    expect(events.map(({ state }) => state)).to.eql(['presented', 'refused']);
    expect(proofs.map(({ type }) => type)).to.eql(['deposit', 'refusal']);
    expect(price).to.equal(3.99);
  });

  it('Should send with AR24, and give its refusal', async () => {
    const credentials = { test: true, token: 'T', key: 'K', user: '12' };
    const { createCipheriv, createHash } = await import('node:crypto');
    const hex = (text) => createHash('sha256').update(text).digest('hex');
    const encrypt = (date, value) => {
      const cipher = createCipheriv('aes-256-cbc', hex(date + 'K').slice(0, 32), hex(hex('K')).slice(0, 16));
      return cipher.update(JSON.stringify(value), 'utf8', 'base64') + cipher.final('base64');
    };
    answer((url, { body }) => ({ body: encrypt(body.get('date'), { status: 'SUCCESS', result: url.endsWith('/attachment') ? { file_id: '5' } : { id: 77, status: 'waiting' } }) }));
    const sent = await ar24.default.send(credentials, letter);
    expect(sent).to.include({ reference: '77' });
    expect(calls.map(({ url }) => url)).to.eql(['https://sandbox.ar24.fr/api/attachment', 'https://sandbox.ar24.fr/api/mail']);
    expect(Object.fromEntries(calls[1].body)).to.include({ eidas: '1', 'attachment[0]': '5', dest_statut: 'particulier', to_email: 'ada@test.com', auth_otp_hash: 'hash', id_user: '12' });
    answer(() => ({ body: { status: 'user_no_payment' } }));
    const refused = await ar24.default.check(credentials).catch((error) => error);
    expect(refused).to.include({ code: 'mail_provider' });
    expect(refused.details.reason).to.equal('user_no_payment');
    expect(() => ar24.default.checkFields({ test: false, address: 'https://ar24.fr.evil.com/api' })).to.throw();
    expect(() => ar24.default.checkFields({ test: false, address: 'http://app.ar24.fr/api' })).to.throw();
    ar24.default.checkFields({ test: false, address: 'https://app.ar24.fr/api' });
  });

  it('Should send with MySendingBox, and read what happened', async () => {
    answer(() => ({ body: { _id: 'L1', price: { total: 7.2 }, events: [] } }));
    const sent = await mysendingbox.default.send({ key: 'test_1' }, letter);
    expect(sent).to.include({ reference: 'L1', price: 7.2 });
    expect(calls[0].headers).to.include({ 'Idempotency-Key': 'abc', Authorization: 'Basic ' + Buffer.from('test_1:').toString('base64') });
    expect(Object.fromEntries(calls[0].body)).to.include({ postage_type: 'lrar', 'to.name': 'Ada Doe', 'to.address_country': 'France', 'from.company': 'Syndic', 'to.address_line1': '1 rue du Test' });
    await mysendingbox.default.send({ key: 'test_1' }, { ...letter, method: 'electronic' });
    expect(Object.fromEntries(calls[1].body)).to.include({ postage_type: 'lre', 'to.email': 'ada@test.com', 'to.status': 'individual' });
    const events = [['letter.created', '2026-01-01'], ['letter.filing_proof', '2026-01-02'], ['letter.sent', '2026-01-03'], ['letter.returned_to_sender', '2026-01-20']].map(([name, date]) => ({ name, created_at: date }));
    const read = mysendingbox.readLetter({ events, returnToSenderReason: 'notClaimedAfterNotice', tracking_number: '1A', filing_proof: { url: 'https://x.amazonaws.com/a' } });
    expect(find(read)).to.eql({ deposited: '2026-01-02T00:00:00.000Z', unclaimed: '2026-01-20T00:00:00.000Z' });
    expect(read).to.include({ number: '1A' });
    expect(read.proofs).to.eql([{ type: 'deposit', url: 'https://x.amazonaws.com/a' }]);
  });

  it('Should send with Maileva, and only submit at the end', async () => {
    answer((url) => ({ body: url.includes('oauth2') ? { access_token: 'A' } : { id: url.endsWith('/sendings') ? 'S' : 'R' } }));
    const sent = await maileva.default.send({ test: true, username: 'u', password: 'p', client: 'c', secret: 's' }, letter);
    expect(sent.reference).to.equal('S/R');
    expect(calls.map(({ url }) => url.replace('https://api.sandbox.maileva.net', ''))).to.eql(['/authentication/oauth2/token', ...['', '/S/documents', '/S/recipients', '/S/submit'].map((path) => '/registered_mail/v4/sendings' + path)]);
    expect(JSON.parse(calls[3].body)).to.eql({ address_line_2: 'Ada Doe', address_line_4: '1 rue du Test', address_line_6: '67000 Strasbourg', custom_id: 'abc', country_code: 'FR' });
    const read = maileva.readRecipient({ status: 'PROCESSED', deposit_proof_date: '2026-01-02', undelivered_mail_reason: 'N05', main_delivery_statuses: [{ category: 'FIRST_PRESENTATION', date: '2026-01-03' }, { category: 'UNDELIVERED', date: '2026-01-04' }] });
    expect(Object.keys(find(read))).to.eql(['deposited', 'presented', 'refused']);
    const abroad = await maileva.default.send({ test: true }, { ...letter, recipient: { ...person, address: { ...person.address, country: 'BE' } } }).catch((error) => error);
    expect(abroad.code).to.equal('mail_country');
  });

  it('Should cut the long addresses, and only read the files of the provider', async () => {
    expect(address.toLines('12 avenue du Général de Gaulle bâtiment B', 20, 3)).to.eql(['12 avenue du Général', 'de Gaulle bâtiment B']);
    expect(() => address.toLines('x'.repeat(50), 38, 2)).to.throw();
    const { createHttp } = await import('../../modules/http.js');
    const http = createHttp({ id: 'testmodule', domains: ['amazonaws.com'] });
    const refused = await http.download('https://amazonaws.com.evil.com/a.pdf').catch((error) => error);
    expect(refused.code).to.equal('mail_provider');
    answer(() => ({ body: '<html>' }));
    expect((await http.download('https://a.amazonaws.com/a.pdf').catch((error) => error)).code).to.equal('mail_provider');
    globalThis.fetch = async () => {
      throw new Error('timeout');
    };
    expect(await http.request('https://amazonaws.com').catch((error) => error)).to.include({ uncertain: true, code: 'mail_unreachable' });
  });

  it('Should encrypt the secrets', () => {
    const text = secrets.encrypt({ key: 'secret' });
    expect(text).not.to.contain('secret');
    expect(secrets.decrypt(text)).to.eql({ key: 'secret' });
    expect(secrets.decrypt(text.slice(0, -4) + 'AAAA')).to.equal(undefined);
  });

  it('Should seal the proofs, and notice any change', async () => {
    const { content, date } = await seal.sealPDF(createPDF('Proof'), 'Preuve de dépôt');
    expect(date).to.equal(undefined); // No time stamping authority
    expect(await seal.checkSeal(content)).to.equal(true);
    const changed = Buffer.from(content);
    changed[content.indexOf('Proof')] ^= 1;
    expect(await seal.checkSeal(changed)).to.equal(false);
    expect(await seal.checkSeal(Buffer.concat([content, Buffer.from(' ')]))).to.equal(false);
    const { own, certificates } = await seal.getCertificates();
    expect(own).to.equal(true);
    expect(certificates).to.have.length(1);
    expect(JSON.stringify(certificates)).not.to.contain('PRIVATE');
    expect(day('2036-01-01') < certificates[0].validto).to.equal(true);
  });
});
