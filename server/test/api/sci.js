import { expect } from 'chai';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { NEXT, YEAR, createSCI } from '../sci.js';

describe('SCI', () => {
  let c;
  beforeEach(async () => {
    c = await createSCI();
  });

  const expectCode = ({ status, data }, code) => {
    expect(status, JSON.stringify(data)).to.equal(422);
    expect(data.code).to.equal(code);
  };
  const getEntries = async (year = YEAR) => {
    const { data: exercises } = await api('GET', c.base + '/accounting/exercises', { token: c.admin.token });
    const exercise = exercises.find(({ label }) => label === String(year));
    return (await api('GET', c.base + '/accounting/exercise/' + exercise._id + '/entries', { token: c.admin.token })).data;
  };

  it('Links the manager to a local associate, follows edits and allows a free name again', async () => {
    const get = async () => (await api('GET', c.base + '/properties', { token: c.admin.token })).data.company;
    const save = values => c.f('PUT', '/company', { name: c.condo.name, company: { ...c.condo.company, ...values } });
    const { data: person } = await c.f('POST', '/associate', { firstname: 'Lou', lastname: 'Test' });
    expect((await save({ managerAssociate: c.property._id })).status).to.equal(400);
    expect((await save({ managerAssociate: person._id, manager: 'Ignored' })).status).to.equal(200);
    expect(await get()).to.include({ manager: 'Lou Test', managerAssociate: person._id });
    await c.f('PUT', '/associate/' + person._id, { firstname: 'Lou', lastname: 'Martin' });
    expect((await get()).manager).to.equal('Lou Martin');
    expectCode(await c.f('DELETE', '/associate/' + person._id), 'associate_manager');
    await save({ manager: 'External manager' });
    expect(await get()).to.have.property('manager', 'External manager');
    expect(await get()).not.to.have.property('managerAssociate');
    expect((await c.f('DELETE', '/associate/' + person._id)).status).to.equal(200);
  });

  it('Resolves a manager chosen at creation to the new associate ID', async () => {
    const body = {
      name: 'Other', company: { regime: 'is' }, exercise: { fromdate: YEAR + '-01-01' },
      associates: [{ firstname: 'Lou', lastname: 'Test', shares: 100 }], managerIndex: 0
    };
    const create = body => api('POST', '/hoa/' + c.hoa._id + '/sci', { token: c.admin.token, body });
    expect((await create({ ...body, managerIndex: 1 })).status).to.equal(400);
    const { data, status } = await create(body);
    expect(status, JSON.stringify(data)).to.equal(200);
    const { data: [person] } = await api('GET', '/condominium/' + data._id + '/sci/associates', { token: c.admin.token });
    expect(data.company).to.include({ manager: person.name, managerAssociate: person._id });
  });

  it('Should be created with its associates, its accounts and a calendar year', async () => {
    expect(c.condo).to.include({ type: 'sci', region: 'fr-sci' });
    expect(c.associates.map(({ num, usufruct, bare, total }) => [num, usufruct, bare, total])).to.deep.equal([[1, 60, 60, 100], [2, 40, 40, 100]]);
    const { data: exercise } = await api('GET', c.base + '/accounting/exercise/current', { token: c.admin.token });
    expect([exercise.fromdate, exercise.todate].map((date) => date.slice(0, 10))).to.deep.equal([YEAR + '-01-01', YEAR + '-12-31']);
    const { data: operations } = await c.f('GET', '/operations');
    expect(operations.map(({ category, amount, state }) => [category, amount, state]).sort()).to.deep.equal([['capital', 400, 'draft'], ['capital', 600, 'draft']]);
    expect((await c.f('GET', '/overview')).data).to.include({ balance: 0, drafts: 2, properties: 1 });
  });

  it('Should refuse what is not valid, and create nothing', async () => {
    const before = await context.db.collection('condominiums').countDocuments();
    const create = (body) => api('POST', '/hoa/' + c.hoa._id + '/sci', { token: c.admin.token, body });
    const valid = { name: 'Other', company: { regime: 'ir' }, exercise: { fromdate: YEAR + '-01-01' } };
    for (const body of [{}, { ...valid, name: ' ' }, { ...valid, company: { regime: 'other' } }, { ...valid, company: { regime: 'ir', siren: '12' } }, { ...valid, exercise: {} }]) {
      expect((await create(body)).status).to.equal(400);
    }
    expectCode(await create({ ...valid, associates: [{ email: 'nobody@example.com', shares: 1 }] }), 'associate_unknown');
    expect((await api('POST', '/hoa/' + c.hoa._id + '/sci', { token: c.associate.token, body: valid })).status).to.equal(401);
    expect(await context.db.collection('condominiums').countDocuments()).to.equal(before);
  });

  it('Should let the associates read, and nobody else', async () => {
    const other = await createUser();
    expect((await c.call(c.associate.token)('GET', '/associates')).status).to.equal(200);
    expect((await c.call(c.associate.token)('POST', '/property', { label: 'X', type: 'other' })).status).to.equal(401);
    expect((await c.call(other.token)('GET', '/associates')).status).to.equal(401);
    expect((await api('GET', '/condominium/list', { token: c.associate.token })).data.map(({ _id }) => _id)).to.deep.equal([c.condo._id]);
    // Without any share, the access is over
    expect((await c.f('POST', '/move', { date: new Date().toISOString().slice(0, 10), from: c.associates[0]._id, to: c.associates[1]._id, count: 60 })).status).to.equal(200);
    expect((await c.call(c.associate.token)('GET', '/associates')).status).to.equal(401);
    expect((await api('GET', '/condominium/list', { token: c.associate.token })).data).to.deep.equal([]);
  });

  it('Should not answer for a condominium, nor give the data of another SCI', async () => {
    const condo = await createCondominium();
    expect((await api('GET', condo.base + '/sci/associates', { token: condo.admin.token })).status).to.equal(404);
    const other = await createSCI();
    expect((await c.f('PUT', '/property/' + other.property._id, { label: 'Mine', type: 'other' })).status).to.equal(404);
    expect((await c.f('DELETE', '/property/' + other.property._id)).status).to.equal(404);
    expect((await c.operate('repairs', 10, { property: other.property._id })).status).to.equal(400);
    expect((await c.operate('current_in', 10, { associate: other.associates[0]._id })).status).to.equal(400);
    expect((await other.f('GET', '/properties')).data[0].label).to.equal('Flat');
  });

  it('Should keep the history of the shares coherent', async () => {
    const [a, b] = c.associates.map(({ _id }) => _id);
    const move = (body) => c.f('POST', '/move', { date: YEAR + '-07-01', right: 'full', ...body });
    expectCode(await move({ from: a, to: b, count: 61 }), 'shares_missing');
    const { data: sold } = await move({ from: a, to: b, count: 60 });
    expectCode(await move({ from: a, to: b, count: 1, date: YEAR + '-02-01' }), 'shares_missing');
    expect((await move({ from: b, to: a, count: 10, right: 'usufruct' })).status).to.equal(200);
    expect((await c.f('GET', '/associates')).data.map(({ usufruct, bare }) => [usufruct, bare])).to.deep.equal([[10, 0], [90, 100]]);
    expect((await c.f('GET', '/associates?date=' + YEAR + '-06-30')).data.map(({ bare }) => bare)).to.deep.equal([60, 40]);
    expect((await c.f('DELETE', '/move/' + sold._id)).status).to.equal(200);
    for (const body of [{ count: 1 }, { from: a, to: a, count: 1 }, { from: a, to: b, count: 0 }, { from: a, to: b, count: 1.5 }, { to: a, count: 1, right: 'bare' }]) {
      expect((await move(body)).status, JSON.stringify(body)).to.equal(400);
    }
    expectCode(await c.f('DELETE', '/associate/' + a), 'associate_used');
  });

  it('Should write balanced entries for each operation, and follow its changes', async () => {
    const { data: created, status } = await c.operate('repairs', 120.5, { property: c.property._id });
    expect(status, JSON.stringify(created)).to.equal(200);
    let entries = await getEntries();
    expect(entries).to.have.length(1);
    expect(entries[0].splits.map(({ debit, credit }) => [debit, credit])).to.deep.equal([[120.5, undefined], [undefined, 120.5]]);
    expect((await c.f('GET', '/overview')).data.balance).to.equal(120.5); // A credit of the bank account
    expect((await c.f('PUT', '/operation/' + created._id, { amount: 100 })).status).to.equal(200);
    // The first entry is canceled by another one: nothing disappears
    expect((await getEntries()).map(({ num }) => num).sort()).to.deep.equal([1, 2, 3]);
    entries = (await getEntries()).filter(({ reversal, reversedby }) => !reversal && !reversedby);
    expect(entries.map(({ splits }) => splits[0].debit)).to.deep.equal([100]);
    // The entry only changes with its operation
    const removal = await api('DELETE', c.base + '/accounting/entry/' + entries[0]._id, { token: c.admin.token });
    expectCode(removal, 'entry_linked');
    const url = c.base + '/accounting/entry/' + entries[0]._id;
    expectCode(await api('PUT', url + '/state', { token: c.admin.token, body: { state: 'canceled' } }), 'entry_linked');
    expectCode(await api('PUT', url, { token: c.admin.token, body: entries[0] }), 'entry_linked');
    expectCode(await api('POST', c.base + '/accounting/exercise', { token: c.admin.token, body: { label: 'X', fromdate: YEAR + '-01-01', todate: YEAR + '-12-31' } }), 'sci_closing');
    expect(await getEntries()).to.have.length(3);
    expect((await c.f('DELETE', '/operation/' + created._id)).status).to.equal(200);
    expect((await getEntries()).filter(({ reversal, reversedby }) => !reversal && !reversedby)).to.have.length(0);
    expect((await c.f('GET', '/overview')).data.balance).to.equal(0);
  });

  it('Should put a property back when its sale is removed', async () => {
    const { data: sale } = await c.operate('sale', 1000, { property: c.property._id });
    expect((await c.f('GET', '/properties')).data[0].saledate).to.include(YEAR + '-06-15');
    expect((await c.f('DELETE', '/operation/' + sale._id)).status).to.equal(200);
    expect((await c.f('GET', '/properties')).data[0].saledate).to.equal(undefined);
  });

  it('Should use the account of each associate, and the next year when it is needed', async () => {
    await Promise.all([1, 2, 3].map(() => c.operate('current_in', 100, { associate: c.associates[1]._id, date: NEXT + '-01-01' })));
    const { data: exercises } = await api('GET', c.base + '/accounting/exercises', { token: c.admin.token });
    expect(exercises.map(({ label }) => label).sort()).to.deep.equal([String(YEAR), String(NEXT)]);
    expect(await getEntries(NEXT)).to.have.length(3);
    expect(await context.db.collection('accountingnumbers').countDocuments({ code: '455-2', label: 'Gus Guest', 'condo': (await context.db.collection('accountingnumbers').findOne({ code: '455-2' }, { sort: { _id: -1 } })).condo })).to.equal(1);
    expectCode(await c.operate('repairs', 1, { date: (YEAR - 1) + '-01-01' }), 'sci_noexercise');
    expectCode(await c.operate('repairs', 1, { date: (NEXT + 1) + '-06-01' }), 'operation_future');
    expectCode(await c.operate('current_in', 1), 'operation_associate');
    expectCode(await c.operate('repairs', 10, { recoverable: 11 }), 'operation_parts');
    expect((await c.operate('unknown', 1)).status).to.equal(400);
    expect((await c.operate('repairs', -1)).status).to.equal(400);
  });

  it('Should prepare the payments of a loan only once', async () => {
    const { data: loan } = await c.f('POST', '/loan', { label: 'Bank', amount: 12000, rate: 0, months: 12, firstdate: YEAR + '-01-10', insurance: 5, property: c.property._id });
    let operations = (await c.f('GET', '/operations')).data.filter(({ category }) => category === 'loan_payment');
    expect(operations).to.have.length(12);
    expect(operations[0]).to.include({ amount: 1005, interest: 0, insurance: 5, state: 'draft' });
    const { default: container } = await import('../../container.js');
    expect((await c.f('DELETE', '/operation/' + operations[0]._id)).status).to.equal(200);
    await container.get('sci').runDaily();
    operations = (await c.f('GET', '/operations')).data.filter(({ category }) => category === 'loan_payment');
    expect(operations).to.have.length(11);
    expect((await c.f('PUT', '/operation/' + operations[0]._id + '/confirm')).status).to.equal(200);
    const [entry] = await getEntries();
    expect(entry.splits.map(({ debit = 0, credit = 0 }) => debit - credit)).to.deep.equal([1000, 5, -1005]);
    expectCode(await c.f('DELETE', '/loan/' + loan._id), 'loan_used');
  });

  it('Should vote by shares, with the usufruct for the allocation of the result', async () => {
    const [a, b] = c.associates.map(({ _id }) => _id);
    await c.f('POST', '/move', { date: YEAR + '-07-01', from: a, to: b, count: 60, right: 'bare' });
    const token = c.admin.token;
    const { data: assembly, status } = await api('POST', c.base + '/meeting/assembly', { token, body: { label: 'AG', type: 'ordinary', date: new Date().toISOString() } });
    expect(status, JSON.stringify(assembly)).to.equal(200);
    const url = c.base + '/meeting/assembly/' + assembly._id;
    const items = [];
    for (const [label, majority, profits] of [['Works', 'unanimity', false], ['Result', 'absolute', true], ['Manager', 'double', false]]) {
      const res = await api('POST', url + '/agenda/create', { token, body: { level: 0, label, description: label, majority, profits, state: 'opened' } });
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
      items.push(res.data._id);
    }
    for (const state of ['published', 'opened']) {
      const res = await api('PUT', url + '/state', { token, body: { state } });
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
    }
    const { data } = await api('GET', url, { token });
    expect(data.participants.map(({ weight, profitweight }) => [weight, profitweight])).to.deep.equal([[0, 60], [100, 40]]);
    const [first, second] = data.participants.map(({ owner }) => owner);
    for (const item of items) {
      const res = await api('PUT', url + '/agenda/' + item + '/votes', { token, body: { votes: { [first]: 'refused', [second]: 'voted' } } });
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
    }
    const { data: { results } } = await api('GET', url, { token });
    expect(results.items.map(({ adopted }) => adopted)).to.deep.equal([true, false, true]);
    expect(results.items[1]).to.deep.include({ for: { weight: 40, count: 1 }, against: { weight: 60, count: 1 } });
    expect(results.items.some(({ secondvote }) => secondvote)).to.equal(false);
  });

  it('Should create one personal rental with its main lot and annexes', async () => {
    const source = await createCondominium();
    const ids = [source.estates[0]._id];
    for (const [num, type] of [[3, 'cellar'], [4, 'parking_space']]) {
      const { data } = await api('POST', source.base + '/estate', {
        token: source.admin.token, body: { type, num, area: 10, fraction: 20 }
      });
      ids.push(data._id);
    }
    const token = c.admin.token;
    const create = () => api('POST', '/hoa/' + c.hoa._id + '/sci', { token, body: {
      name: 'Rental', company: { regime: 'bic' }, exercise: { fromdate: '2025-01-01' },
      associates: [{ email: c.admin.email, shares: 100 }], rentalLots: { condo: source.condo._id, ids }
    } });
    for (const key of ids) {
      expectCode(await create(), 'link_refused');
      await api('POST', source.base + '/estate/' + key + '/owner', { token: source.admin.token, body: { type: 'user', user: { email: c.admin.email } } });
    }
    const result = await create();
    expect(result.status, JSON.stringify(result.data)).to.equal(200);
    const { data } = await api('GET', '/condominium/' + result.data._id + '/sci/properties', { token });
    expect(data).to.have.length(1);
    expect(data[0].link).to.deep.equal({ condo: source.condo._id, estate: ids[0], annexes: ids.slice(1) });
    expect(data[0].area).to.equal(50);
    const dashboard = async (session = token) => (await api('GET', source.base + '/estates?owner=' + c.admin._id + '&withRentals=true', { token: session })).data;
    const lots = await dashboard();
    expect(lots).to.have.length(3);
    for (const lot of lots) expect(lot.refs.rentals).to.deep.equal([{ _id: result.data._id, name: 'Rental' }]);
    for (const lot of await dashboard(source.admin.token)) expect(lot.refs).not.to.have.property('rentals');
    const update = annexes => api('PUT', '/condominium/' + result.data._id + '/sci/property/' + data[0]._id, {
      token, body: { label: 'Apartment', type: 'dwelling', link: { ...data[0].link, annexes } }
    });
    expectCode(await update([ids[0]]), 'link_duplicate');
    expectCode(await update([ids[1], ids[1]]), 'link_duplicate');
    expectCode(await update([source.estates[1]._id]), 'link_refused');
    expect((await update([ids[1]])).status).to.equal(200);
    expect((await dashboard()).find(lot => lot._id === ids[2]).refs).not.to.have.property('rentals');
    expect((await update(ids.slice(1))).status).to.equal(200);
    expect((await api('DELETE', '/condominium/' + result.data._id, { token })).status).to.equal(200);
    for (const lot of await dashboard()) expect(lot.refs).not.to.have.property('rentals');
  });

  it('Should prepare the expense of the SCI for the calls of its estate', async () => {
    const condo = await createCondominium();
    const estate = condo.estates[0];
    const link = { condo: condo.condo._id, estate: estate._id };
    expectCode(await c.f('POST', '/property', { label: 'Linked', type: 'dwelling', link }), 'link_refused');
    await api('POST', condo.base + '/estate/' + estate._id + '/owner', { token: condo.admin.token, body: { type: 'user', user: { email: c.admin.email } } });
    expect((await c.f('GET', '/linkable')).data.filter(item => item.condo === link.condo).map(item => item.estate)).to.deep.equal([estate._id]);
    const annex = condo.estates[1]._id;
    const values = { label: 'Linked', type: 'dwelling', link: { ...link, annexes: [annex] } };
    expectCode(await c.f('POST', '/property', values), 'link_refused');
    await api('POST', condo.base + '/estate/' + annex + '/owner', { token: condo.admin.token, body: { type: 'user', user: { email: c.admin.email } } });
    const linked = await c.f('POST', '/property', values);
    expect(linked.status).to.equal(200);
    expectCode(await c.f('POST', '/property', { ...values, link: { ...link, estate: annex } }), 'link_duplicate');

    const { default: container } = await import('../../container.js');
    const documents = container.get('document');
    const generate = documents.generatePDF;
    documents.generatePDF = async () => ({ _id: new (await import('mongodb')).ObjectId(), filetype: 'pdf' });
    try {
      const { data: budget } = await api('POST', condo.base + '/budget', { token: condo.admin.token, body: { label: 'B', type: 'regular', amount: 1000, division: { type: 'fraction' } } });
      const { data: call } = await api('POST', condo.base + '/fundraising', { token: condo.admin.token, body: { label: 'Q1', budgets: [budget._id], splits: 1 } });
      await api('PUT', condo.base + '/fundraising/' + call._id + '/state', { token: condo.admin.token, body: { state: 'published' } });
      await container.get('fundraising').confirmDueCalls();
      await container.get('fundraising').confirmDueCalls();
    } finally {
      documents.generatePDF = generate;
    }
    const found = (await c.f('GET', '/operations')).data.filter(({ category }) => category === 'condo_provisions');
    expect(found.map(({ amount, state }) => [amount, state])).to.have.deep.members([[600, 'draft'], [400, 'draft']]);
    expect(found.every(item => item.property === linked.data._id)).to.equal(true);
    expect(found.every(item => item.source.startsWith('call:'))).to.equal(true);
    expect(found[0].label).to.include('My condominium');
  });
});
