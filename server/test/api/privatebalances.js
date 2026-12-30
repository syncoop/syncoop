import { expect } from 'chai';
import { api, createCondominium, createUser } from '../helpers.js';
import { getBooks } from '../books.js';

describe('Private balances', () => {
  let c, books, token, first, second, exercise;
  const read = async (user, path) => {
    const { status, data } = await api('GET', c.base + path, { token: user.token });
    expect(status, path).to.equal(200);
    return data;
  };
  const setOwner = (index, user, values = {}) => api('POST', c.base + '/estate/' + c.estates[index]._id + '/owner', { token, body: { type: 'user', user: { email: user.email }, ...values } });
  const setPrivate = (enabled, user = c.admin) => api('PUT', c.base + '/privatebalances', { token: user.token, body: { enabled } });
  const getAccountOf = async (user, code) => {
    const number = (await read(user, '/accounting/numbers')).find((item) => item.code === code)._id;
    return read(user, '/accounting/exercise/' + exercise + '/number/' + number + '/account?withEntries=' + encodeURIComponent('{}'));
  };
  /** Everything about the accounts that a co-owner can read. */
  const readAll = async (user) => {
    const base = '/accounting/exercise/' + exercise;
    const { numbers, ...statements } = await read(user, base + '/statements');
    const pages = await Promise.all(['/estates', '/estateset/' + c.estateset._id + '/estates', '/accounting/numbers', base + '/entries', base + '/accounts?withRefs=true', base + '/cashbook'].map((path) => read(user, path)));
    return [...pages, statements];
  };

  beforeEach(async () => {
    c = await createCondominium();
    token = c.admin.token;
    books = getBooks(c);
    [first, second] = [await createUser(), await createUser()];
    await setOwner(0, first);
    await setOwner(1, second);
    exercise = (await books.getExercise())._id;
    for (const [code, amount, label] of [['450-1', 111.11, 'Transfer One'], ['450-2', 222.22, 'Transfer Two']]) {
      expect((await books.write('512', code, amount, { body: { label, note: 'Note of ' + label } })).status).to.equal(200);
    }
  });

  it('shares only financial indicators while balances are public to co-owners', async () => {
    const path = '/indicators/financial';
    const figures = await read(first, path);
    expect(figures).to.have.keys('id', 'currency', 'exercise', 'lots', 'lateLots', 'due', 'arrears');
    await setPrivate(true);
    expect((await api('GET', c.base + path, { token: first.token })).status).to.equal(404);
    expect(await read(c.admin, '/indicators')).to.have.property('meetings');
    await setPrivate(false);
    expect(await read(first, path)).to.deep.equal(figures);
  });

  it('Should only be changed by the managers, and with its own action', async () => {
    expect((await setPrivate(true, first)).status).to.equal(401);
    expect((await setPrivate(true)).data).to.deep.equal({ privatebalances: true });
    const fec = c.base + '/accounting/exercise/' + exercise + '/fec';
    expect((await api('GET', fec, { token: first.token })).status).to.equal(403);
    expect((await api('GET', fec, { token })).status).to.equal(200);
    await api('POST', c.base + '/properties', { token, body: { name: 'Renamed', region: 'fr', privatebalances: false } });
    expect(await read(first, '/properties')).to.include({ name: 'Renamed', privatebalances: true });
  });

  it('Should show every balance without the option, and to the managers', async () => {
    const check = async (user) => expect((await read(user, '/estates')).map(({ refs }) => refs.account.balance.current).sort()).to.deep.equal([111.11, 222.22]);
    await check(first);
    await setPrivate(true);
    await check(c.admin);
    await setPrivate(false);
    await check(first);
  });

  it('Should hide the accounts of the others everywhere', async () => {
    const before = await Promise.all((await read(first, '/accounting/numbers')).filter(({ code }) => code === '450-2').map(({ _id }) => read(first, '/accounting/exercise/' + exercise + '/number/' + _id + '/account')));
    const account = (await read(first, '/accounting/exercise/' + exercise + '/accounts')).find(({ number }) => number === before[0].number);
    await setPrivate(true);

    const text = JSON.stringify(await readAll(first));
    expect(text).to.contain('Transfer One').and.not.contain('Transfer Two').and.not.contain('450-2').and.not.contain(account.number).and.not.contain(account._id);
    const estates = await read(first, '/estates');
    expect(estates.map(({ num, refs }) => [num, refs.account?.balance.current]).sort()).to.deep.equal([[1, 111.11], [2, undefined]]);
    for (const path of ['/accounting/account/' + account._id, '/accounting/number/' + account.number, '/accounting/exercise/' + exercise + '/number/' + account.number + '/account']) {
      expect((await api('GET', c.base + path, { token: first.token })).status, path).to.equal(404);
    }
    expect(await read(first, '/accounting/exercise/' + exercise + '/number/' + account.number + '/entries')).to.deep.equal([]);
    const entry = (await books.getEntries()).find(({ label }) => label === 'Transfer Two');
    expect(JSON.stringify(await read(first, '/accounting/entry/' + entry._id))).not.to.contain('Two').and.not.to.contain(account.number);
  });

  it('Should keep books which are balanced', async () => {
    await setPrivate(true);
    const others = await getAccountOf(first, '450');
    expect(others.balance).to.include({ current: 222.22, forecast: 222.22, sumcredit: 222.22, sumdebit: 0 });
    expect(others.refs.history).to.have.length(1);
    const total = (accounts) => Math.round(accounts.reduce((sum, { balance }) => sum + balance.current, 0) * 100);
    expect(total(await read(first, '/accounting/exercise/' + exercise + '/accounts'))).to.equal(0);
    for (const { splits } of await read(first, '/accounting/exercise/' + exercise + '/entries')) {
      expect(Math.round(splits.reduce((sum, { debit = 0, credit = 0 }) => sum + debit - credit, 0) * 100)).to.equal(0);
    }
    const { situation } = await read(first, '/accounting/exercise/' + exercise + '/statements');
    expect(situation.debts.map(({ code, amount }) => [code, amount])).to.deep.equal([['450', 222.22], ['450-1', 111.11]]);
    expect(situation.totals.debts.amount).to.equal(333.33);
  });

  it('Should show their own account to a seller, not to the buyer', async () => {
    const buyer = await createUser();
    // The seller still has the other estate
    await setOwner(1, first);
    const { data } = await setOwner(0, buyer, { settle: true });
    expect(data.settled.amount, JSON.stringify(data)).to.equal(-111.11);
    await setPrivate(true);
    const getCodes = async (user) => (await read(user, '/accounting/numbers')).map(({ code }) => code).filter((code) => code?.startsWith('450-')).sort();
    expect(await getCodes(buyer)).to.deep.equal(['450-1']);
    expect(await getCodes(first)).to.deep.equal(['450-1-A1', '450-2']);
    expect(JSON.stringify(await read(buyer, '/accounting/exercise/' + exercise + '/statements').then(({ situation }) => situation))).not.to.contain('Ancien');
  });
});
