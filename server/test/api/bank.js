import { expect } from 'chai';
import { createStatement } from '../services/bankpdf.js';
import { expectCode, getBooks } from '../books.js';
import { api, createCondominium, createUser, localDay } from '../helpers.js';
import { YEAR, createSCI } from '../sci.js';

const IBAN = 'FR7630006000011234567890189';
const ICS = 'FR72ZZZ123456';
const today = () => localDay();
const csv = (...rows) => 'Date;Libellé;Montant\n' + rows.map((row) => row.join(';')).join('\n');

function getBank(base, token) {
  const call = (method, path, body) => api(method, base + path, { token, body });
  const ok = async (method, path, body) => {
    const { status, data } = await call(method, path, body);
    expect(status, method + ' ' + path + ' ' + JSON.stringify(data)).to.equal(200);
    return data;
  };
  let account;
  const getAccount = async () => (account ??= (await ok('GET', '/bank'))[0]._id);
  return {
    call, ok, getAccount,
    async load(content, name = 'file.csv') {
      const body = new FormData();
      body.append('file', new Blob([content]), name);
      return call('POST', '/bank/account/' + await getAccount() + '/import', body);
    },
    list: async (state = '') => ok('GET', '/bank/account/' + await getAccount() + '/transactions?state=' + state),
    find: async (label) => (await ok('GET', '/bank/account/' + await getAccount() + '/transactions')).find((item) => item.label === label),
    match: (item, choice) => call('PUT', '/bank/transaction/' + item._id + '/match', { choice }),
    undo: (item) => call('PUT', '/bank/transaction/' + item._id + '/undo')
  };
}

describe('Bank of a condominium', () => {
  let c;
  let books;
  let bank;
  const mandate = { name: 'Élodie Martin', iban: IBAN, city: 'Strasbourg', postalcode: '67000', country: 'FR', signed: today() };

  before(async () => {
    c = await createCondominium(new Date(Date.now() - 30 * 86400000));
    books = getBooks(c);
    bank = getBank(c.base, c.admin.token);
    for (const [index, lastname] of ['Martin', 'Durand'].entries()) {
      await bank.ok('POST', '/estate/' + c.estates[index]._id + '/owner', { type: 'guest', guest: { contact: { firstname: 'Lea', lastname } } });
    }
    await books.write('450-1', '701', 300);
    await books.write('450-2', '701', 200);
  });

  it('Should import a file, without repeating what is known', async () => {
    const rows = [[today(), 'VIR LEA MARTIN', '300,00'], [today(), 'PRLV EDF 1234', '-45,20'], [today(), 'FRAIS', '-2,00'], [today(), 'FRAIS', '-2,00'], ['2001-01-01', 'OLD', '1,00']];
    expect((await bank.load(csv(...rows))).data).to.deep.equal({ created: 4, known: 0, old: 1 });
    expect((await bank.load(csv(...rows, [today(), 'NEW', '7,00']))).data).to.deep.equal({ created: 1, known: 4, old: 1 });
    const ofx = '<OFX><STMTRS><BANKTRANLIST><STMTTRN><DTPOSTED>' + today().replaceAll('-', '') + '<TRNAMT>300.00<NAME>M</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>257.80<DTASOF>' + today().replaceAll('-', '') + '</LEDGERBAL></STMTRS></OFX>';
    expect((await bank.load(ofx)).data).to.deep.equal({ created: 0, known: 1, old: 0 });
    expectCode(await bank.load('%PDF-'), 'invoice_pdf');
    const french = today().split('-').reverse().join('/');
    const page = (closing) => [[[[40, 'Date'], [130, 'Libellé'], [440, 'Débit'], [530, 'Crédit']], [[130, 'Ancien solde'], [560, '250,80', true]], [[40, french], [130, 'NEW'], [560, '7,00', true]], [[130, 'Nouveau solde au ' + french], [560, closing, true]]]];
    expectCode(await bank.load(await createStatement(page('258,80'))), 'bank_pdf_check');
    expect((await bank.load(await createStatement(page('257,80')))).data).to.deep.equal({ created: 0, known: 1, old: 0 });
    expect((await bank.ok('GET', '/tasks')).suggestions.map(({ type }) => type)).to.include('bank_transactions');
  });

  it('Should suggest the owner, and record the payment', async () => {
    const item = await bank.find('VIR LEA MARTIN');
    expect(item.suggestion).to.deep.equal({ choice: { type: 'owner', parts: [{ target: c.estates[0]._id, amount: 300 }] }, sure: true });
    expectCode(await bank.match(item, { type: 'owner', parts: [{ target: c.estates[0]._id, amount: 299 }] }), 'bank_amount');
    expect((await bank.match(item, { type: 'owner', parts: [{ target: c.condo._id }] })).status).to.equal(400);
    expect(await bank.ok('POST', '/bank/account/' + await bank.getAccount() + '/confirm', { transactions: [item._id] })).to.deep.equal({ matched: 1, refused: 0 });
    expect(await books.getBalances()).to.include({ '512-01': -300 }).and.not.have.property('450-1');
    expectCode(await bank.match(item, item.suggestion.choice), 'bank_matched');
    expect((await bank.undo(item)).status).to.equal(200);
    expect(await books.getBalances()).to.include({ '450-1': -300 }).and.not.have.property('512-01');
    expect((await bank.match(item, item.suggestion.choice)).status).to.equal(200);
    // Canceled in the books: to do again
    const { links: [entry] } = await bank.find('VIR LEA MARTIN');
    await bank.ok('DELETE', '/accounting/entry/' + entry);
    expect((await bank.find('VIR LEA MARTIN')).state).to.equal('new');
    expect((await bank.match(item, item.suggestion.choice)).status).to.equal(200);
  });

  it('Should confirm an expected payment, or create the expense, then remember the choice', async () => {
    const category = await books.getCategory();
    await bank.ok('POST', '/expense', { category, label: 'Electricity', fromdate: today(), amount: 45.2, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' } });
    const item = await bank.find('PRLV EDF 1234');
    expect(item.suggestion).to.include({ label: 'Electricity', sure: true });
    expect((await bank.match(item, item.suggestion.choice)).status).to.equal(200);
    expect((await books.getEntries()).filter(({ state }) => state === 'draft')).to.deep.equal([]);
    await bank.undo(item);
    expect((await books.getEntries()).filter(({ state, type }) => state === 'draft' && type === 'payment').length).to.equal(1);
    expect((await bank.match(item, (await bank.find('PRLV EDF 1234')).suggestion.choice)).status).to.equal(200);

    const [first, second] = (await bank.list('new')).filter(({ label }) => label === 'FRAIS');
    expect(first.suggestion).to.equal(undefined);
    const before = await books.getBalances();
    expect((await bank.match(first, { type: 'expense', category, label: 'Fees' })).status).to.equal(200);
    expect((await books.getBalances())['512-01']).to.equal(before['512-01'] + 2);
    expect((await bank.find('FRAIS')) && (await bank.list('new')).find(({ _id }) => _id === second._id).suggestion).to.deep.include({ sure: true });
    await bank.undo(first);
    expect(await books.getBalances()).to.deep.equal(before);
  });

  it('Should explain the difference with the bank', async () => {
    const result = await bank.ok('GET', '/bank/account/' + await bank.getAccount() + '/reconciliation');
    expect(result).to.include({ bank: 257.8, books: 254.8, difference: 3, unexplained: 0, ignored: 0 });
    expect(result.transactions.map(({ amount }) => amount).sort()).to.deep.equal([-2, -2, 7]);
    await books.write('512-01', '714', 10, { body: { date: today() } });
    const entries = (await bank.ok('GET', '/bank/account/' + await bank.getAccount() + '/reconciliation'));
    expect(entries).to.include({ books: 264.8, unexplained: 0 });
    expect(entries.entries.length).to.equal(1);
  });

  it('Should have another account for the works fund', async () => {
    const saving = await bank.ok('POST', '/bank/account', { label: 'Works fund', iban: '' });
    const number = (await books.get('/accounting/numbers')).find(({ _id }) => _id === saving.number);
    expect(number.code).to.equal('512-02');
    const item = await bank.find('NEW');
    expect((await bank.match(item, { type: 'account', number: number._id })).status).to.equal(200);
    expect(await books.getBalances()).to.include({ '512-02': 7 });
    await bank.undo(item);
    expectCode(await bank.call('POST', '/bank/account', { label: 'X', iban: 'FR76' }), 'iban');
    const update = bic => bank.call('PUT', '/bank/account/' + saving._id, { label: saving.label, iban: IBAN, bic });
    const read = async () => (await bank.ok('GET', '/bank')).find(item => item._id === saving._id);
    expectCode(await update('INVALID'), 'bic');
    expect((await update(' agrifr pp ')).status).to.equal(200);
    expect(await read()).to.include({ iban: IBAN, bic: 'AGRIFRPP' });
    await update('');
    expect(await read()).not.to.have.property('bic');
    expectCode(await bank.call('DELETE', '/bank/account/' + await bank.getAccount()), 'bank_used');
    expect((await bank.call('DELETE', '/bank/account/' + saving._id)).status).to.equal(200);
    // The payments still use the current account
    expect((await bank.ok('GET', '/bank'))[0].books).to.equal(264.8);
  });

  it('Should prepare the direct debits, and record them with the bank', async () => {
    expectCode(await bank.call('PUT', '/debits/creditor', { ...mandate, ics: 'FR00ZZZ1' }), 'ics');
    expectCode(await bank.call('POST', '/debits/mandate', { ...mandate, target: c.estates[1]._id, iban: 'FR00' }), 'iban');
    const created = await bank.ok('POST', '/debits/mandate', { ...mandate, target: c.estates[1]._id });
    expectCode(await bank.call('POST', '/debits/mandate', { ...mandate, target: c.estates[1]._id }), 'mandate_exists');
    expect((await bank.ok('GET', '/debits/targets')).map(({ _id }) => _id)).to.include(c.estates[1]._id);
    const [proposal] = await bank.ok('GET', '/debits/proposal');
    expect(proposal).to.include({ mandate: created._id, amount: 218.08 });
    const date = new Date(Date.now() + 5 * 86400000).toISOString();
    const lines = [{ mandate: created._id, amount: 200 }];
    expectCode(await bank.call('POST', '/debits', { date, label: 'Call', lines }), 'sepa_creditor');
    await bank.ok('PUT', '/debits/creditor', { ...mandate, name: 'Résidence', ics: ICS });
    expectCode(await bank.call('POST', '/debits', { date: today(), label: 'Call', lines }), 'sepa_date');
    const batch = await bank.ok('POST', '/debits', { date, label: 'Call', lines });
    expect((await bank.ok('GET', '/debits/proposal'))[0].amount).to.equal(18.08);
    expect((await bank.ok('GET', '/debits/' + batch._id + '/file')).content).to.include('<CtrlSum>200.00</CtrlSum>').and.include(ICS);

    const before = await books.getBalances();
    await bank.ok('PUT', '/debits/' + batch._id + '/collect', { date: today() });
    expect((await books.getBalances())['450-2']).to.equal(-18.08);
    expectCode(await bank.call('DELETE', '/debits/' + batch._id), 'sepa_collected');
    await bank.ok('PUT', '/debits/' + batch._id + '/cancel');
    expect(await books.getBalances()).to.deep.equal(before);
    await bank.ok('DELETE', '/debits/' + batch._id);
    // The next owner has no mandate
    await bank.ok('POST', '/estate/' + c.estates[1]._id + '/owner', { type: 'guest', guest: { contact: { firstname: 'New', lastname: 'Owner' } } });
    expect((await bank.ok('GET', '/debits/mandates'))[0].usable).to.equal(false);
  });

  it('Should hide the bank from the owners', async () => {
    const owner = await createUser();
    await bank.ok('POST', '/estate/' + c.estates[1]._id + '/owner', { type: 'user', user: { email: owner.email } });
    for (const path of ['/bank', '/debits/mandates', '/debits/creditor']) {
      expect((await api('GET', c.base + path, { token: owner.token })).status, path).to.equal(401);
    }
    expect(await bank.ok('GET', '/bank/sync')).to.deep.equal({ enabled: false, allowed: true, keys: [{ provider: 'qontobank', name: 'Qonto', usable: false }] });
    expectCode(await bank.call('GET', '/bank/sync/banks'), 'bank_sync_off');
  });
});

describe('Bank of an SCI', () => {
  let s;
  let bank;
  let lease;
  const row = (day, label, amount) => [YEAR + '-02-' + day, label, amount];

  before(async () => {
    s = await createSCI();
    bank = getBank(s.base, s.admin.token);
    lease = (await s.f('POST', '/lease', { property: s.property._id, tenants: [{ firstname: 'Tom', lastname: 'Tenant' }], startdate: YEAR + '-02-01', rent: 500, charges: 50, deposit: 0, paymentday: 1 })).data;
  });

  it('Should recognize the rent and learn the expenses', async () => {
    expect((await bank.load(csv(row('03', 'VIR TENANT LOYER FEVRIER', '550,00'), row('04', 'PRLV MAAF 01', '-30,00'), row('05', 'PRLV MAAF 02', '-31,00')))).data.created).to.equal(3);
    const rent = await bank.find('VIR TENANT LOYER FEVRIER');
    expect(rent.suggestion).to.deep.equal({ choice: { type: 'lease', parts: [{ target: lease._id, amount: 550 }] }, sure: true });
    expect((await bank.match(rent, rent.suggestion.choice)).status).to.equal(200);
    expect((await s.f('GET', '/lease/' + lease._id)).data.calls[0].remaining).to.equal(0);
    expectCode(await bank.match(await bank.find('PRLV MAAF 01'), { type: 'operation', values: { category: 'rent' } }), 'bank_sign');
    expect((await bank.match(await bank.find('PRLV MAAF 01'), { type: 'operation', values: { category: 'insurance', property: s.property._id } })).status).to.equal(200);
    const { suggestion } = await bank.find('PRLV MAAF 02');
    expect(suggestion).to.deep.equal({ choice: { type: 'operation', values: { category: 'insurance', property: s.property._id } }, sure: true });
    await bank.undo(rent);
    expect((await s.f('GET', '/lease/' + lease._id)).data.calls[0].remaining).to.equal(550);
  });

  it('Should link what is already recorded, and debit the tenants', async () => {
    await s.operate('insurance', 31, { date: YEAR + '-02-05' });
    const item = await bank.find('PRLV MAAF 02');
    expect(item.suggestion.choice.type).to.equal('link');
    const { length } = (await s.f('GET', '/operations')).data;
    expect((await bank.match(item, item.suggestion.choice)).status).to.equal(200);
    await bank.undo(item);
    expect((await s.f('GET', '/operations')).data.length).to.equal(length);

    const person = { name: 'Tom', iban: IBAN, city: 'Lyon', country: 'FR', signed: today() };
    await bank.ok('PUT', '/debits/creditor', { ...person, ics: ICS });
    const mandate = await bank.ok('POST', '/debits/mandate', { ...person, target: lease._id });
    const batch = await bank.ok('POST', '/debits', { date: new Date(Date.now() + 86400000 * 3).toISOString(), label: 'Rents', lines: [{ mandate: mandate._id, amount: 550 }] });
    await bank.load(csv([today(), 'PRLV RECUS', '550,00']));
    const paid = await bank.find('PRLV RECUS');
    expect(paid.suggestion).to.deep.equal({ choice: { type: 'batch', batch: batch._id }, label: 'Rents', sure: true });
    expect((await bank.match(paid, paid.suggestion.choice)).status).to.equal(200);
    expect((await s.f('GET', '/lease/' + lease._id)).data.calls[0].remaining).to.equal(0);
    await bank.undo(paid);
    expect((await bank.ok('GET', '/debits'))[0].state).to.equal('created');
  });
});
