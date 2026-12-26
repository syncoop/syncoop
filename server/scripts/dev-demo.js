import { createInvoicePDF } from '../test/invoicefile.js';

const DAY = 86400000;
const PASSWORD = 'demo';
const address = { street: '12 rue des Lilas', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
const once = { type: 'once', factor: 1 };
const fraction = { type: 'fraction' };
const iso = (offset = 0) => new Date(Date.now() + offset * DAY).toISOString();

/**
 * Example of a condominium and of an SCI, for the development. Everything goes through the API, as if somebody did it on the website: the
 * rules are checked, and the accounts are right.
 */
export async function createDemo({ container, db, config }) {
  if (await db.get('condominiums').count({}) > 0) {
    console.log('There is already a condominium or an SCI: the example is not added.');
    return;
  }
  const { default: app } = await import('../app.js');
  const server = await new Promise((resolve) => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  const root = 'http://127.0.0.1:' + server.address().port;
  try {
    const admin = await db.get('users').findOne({ roles: 'ROLE_ADMIN' });
    if (!admin) {
      throw new Error('An administrator is required.');
    }
    const { accessToken } = container.get('authentication').createSession(admin);
    const call = async (method, path, body) => {
      const response = await fetch(root + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken }, body: body && JSON.stringify(body) });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(method + ' ' + path + ' ' + response.status + ' ' + text.slice(0, 300));
      }
      return JSON.parse(text);
    };
    const invoice = async (condoid, supplier, amount) => {
      const condo = await container.get('condominium').getById(condoid);
      const content = createInvoicePDF({ lines: [supplier, 'Exemple de facture', 'Total TTC : ' + amount.toFixed(2) + ' EUR'] });
      return (await container.get('invoice').save(condo, content, 'Facture ' + supplier))._id;
    };
    const people = [];
    for (const [username, firstname, lastname] of [['alice', 'Alice', 'Martin'], ['bruno', 'Bruno', 'Petit'], ['chloe', 'Chloé', 'Bernard']]) {
      const email = username + '@example.com';
      if (await db.get('users').count({ username }) === 0) {
        await container.get('user').create({ username, password: PASSWORD, contact: { firstname, lastname, email, address }, language: 'fr' });
        await db.get('users').update({ username }, { $set: { state: 'active', terms: { version: config.legal.terms, date: new Date() } } });
      }
      people.push({ email, firstname, lastname });
    }
    const hoa = await call('POST', '/hoa', { name: 'Syndic de démonstration', address, processing: config.legal.processing });
    await createCondominium({ call, invoice, people, hoa });
    await createCompany({ call, invoice, people, hoa });
    // The history is written in the background
    await new Promise((resolve) => setTimeout(resolve, 1000));
    console.log('Example created. Co-owners and associates: alice, bruno, chloe / ' + PASSWORD);
  } finally {
    await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
  }
}

/** Last year is closed, with its accounts to approve. This year has a budget, calls for funds, and a co-owner who is late. */
async function createCondominium({ call, invoice, people, hoa }) {
  const year = new Date().getUTCFullYear();
  const { _id } = await call('POST', '/hoa/' + hoa._id + '/condominium', {
    condo: { name: 'Résidence des Lilas', region: 'fr', unit_surface: 'meter', unit_money: 'euro' }, estatesets: [{ type: 'building', address }], nbestates: 0, exercise: { fromdate: (year - 1) + '-01-01' }
  });
  const base = '/condominium/' + _id;
  const [{ _id: estateset }] = await call('GET', base + '/estatesets');
  const estates = [];
  for (const [index, [type, area, value]] of [['appartment', 72, 450], ['appartment', 55, 350], ['appartment', 31, 200]].entries()) {
    const estate = await call('POST', base + '/estate', { type, num: index + 1, area, fraction: value, resident: 1, owners: [], estateset });
    await call('POST', base + '/estate/' + estate._id + '/owner', { type: 'user', user: { email: people[index].email } });
    estates.push(estate._id);
  }
  const categories = await call('GET', '/expense/categories?region=fr');
  const spend = async (code, supplier, amount, fromdate, values = {}) => call('POST', base + '/expense', {
    category: categories.find((category) => category.code === code)._id, label: supplier, fromdate, amount, frequency: once, division: fraction, document: await invoice(_id, supplier, amount), ...values
  });
  const receive = (index, amount, date) => call('POST', base + '/accounting/receipt', { from: 'owner', estate: estates[index], amount, date, label: 'Virement ' + people[index].firstname });

  await spend('water', 'Compagnie des Eaux', 640, (year - 1) + '-04-12');
  await spend('electricity', 'Électricité du Rhin', 310, (year - 1) + '-06-20');
  await spend('heating', 'Énergies Kléber', 850, (year - 1) + '-09-05');
  for (const [index, amount] of [[0, 810], [1, 630], [2, 200]]) {
    await receive(index, amount, (year - 1) + '-10-15');
  }
  const exercise = (await call('GET', base + '/accounting/exercises')).find(({ state }) => state === 'opened');
  await call('PUT', base + '/accounting/exercise/' + exercise._id + '/state', { state: 'closed' });

  const budget = await call('POST', base + '/budget', { label: 'Budget ' + year, type: 'regular', amount: 2000, division: fraction });
  const fundraising = await call('POST', base + '/fundraising', { label: 'Provisions ' + year, budgets: [budget._id], splits: 1 });
  await call('PUT', base + '/fundraising/' + fundraising._id + '/state', { state: 'published' });
  const current = await call('GET', base + '/accounting/exercise/current');
  for (const entry of await call('GET', base + '/accounting/exercise/' + current._id + '/entries')) {
    if (entry.type === 'fundraising' && entry.state === 'draft') {
      await call('PUT', base + '/accounting/entry/' + entry._id + '/state', { state: 'confirmed' });
    }
  }
  await receive(0, 900, iso());
  await receive(1, 700, iso());
  await spend('water', 'Compagnie des Eaux', 180, iso(), { budget: budget._id });

  const assembly = await call('POST', base + '/meeting/assembly', { label: 'Assemblée générale ' + (year + 1), type: 'ordinary', date: iso(45).slice(0, 10) + 'T17:00:00Z', place: 'Salle des fêtes, Strasbourg', consultation: 'Sur rendez-vous, le lundi de 17 h à 19 h' });
  const items = [['Approbation des comptes ' + (year - 1), 'simple'], ['Budget prévisionnel ' + (year + 1), 'simple'], ['Désignation du syndic', 'absolute']];
  for (const [label, majority] of items) {
    await call('POST', base + '/meeting/assembly/' + assembly._id + '/agenda/create', { level: 0, label, description: label, majority, state: 'opened' });
  }
  await call('PUT', base + '/meeting/assembly/' + assembly._id + '/state', { state: 'published' });
  const { documents } = await call('GET', base + '/meeting/assembly/' + assembly._id + '/papers');
  await call('PUT', base + '/meeting/assembly/' + assembly._id + '/papers', { documents: documents.filter(({ exercises }) => exercises.includes(exercise._id)).map((file) => file._id) });
  for (const [title, years, cost] of [['Réfection de la toiture', 1, 18000], ['Isolation de la façade', 3, 42000], ['Remplacement de la chaudière', 6, 15000]]) {
    await call('POST', base + '/logbook', { type: 'planned', title, date: (year + years) + '-06-01', cost });
  }
  await call('POST', base + '/budget', { label: 'Fonds de travaux', type: 'worksfund', amount: 500, division: fraction });
  await call('POST', base + '/matters', { title: 'Ampoule grillée au deuxième étage', type: 'incident', description: 'À remplacer.' });
}

/** A company which pays the corporate tax and declares the VAT, with a shop and a flat. */
async function createCompany({ call, invoice, people, hoa }) {
  const year = new Date().getUTCFullYear();
  const [first, second] = people;
  const { _id } = await call('POST', '/hoa/' + hoa._id + '/sci', {
    name: 'SCI du Rhin', company: { regime: 'is', capital: 1000, siren: '732829320', manager: 'Alice Martin', address, vat: 'quarter' }, exercise: { fromdate: (year - 1) + '-01-01' },
    associates: [{ email: first.email, shares: 60 }, { email: second.email, shares: 40 }]
  });
  const base = '/condominium/' + _id + '/sci';
  const shop = await call('POST', base + '/property', { label: 'Boutique', type: 'commercial', address });
  const flat = await call('POST', base + '/property', { label: 'Appartement', type: 'dwelling', address });
  const lease = (property, firstname, values) => call('POST', base + '/lease', { property: property._id, tenants: [{ firstname, lastname: 'Locataire', email: firstname.toLowerCase() + '.locataire@example.com' }], startdate: (year - 1) + '-01-01', day: 1, ...values });
  const commercial = await lease(shop, 'Denis', { rent: 1000, charges: 100, deposit: 0, vat: 20 });
  const empty = await lease(flat, 'Emma', { type: 'empty', rent: 600, charges: 60, deposit: 0 });
  const operate = (category, label, amount, date, values = {}) => call('POST', base + '/operation', { category, label, amount, date, ...values });
  // The capital was paid
  for (const { _id: operation } of await call('GET', base + '/operations?state=draft')) {
    await call('PUT', base + '/operation/' + operation + '/confirm', {});
  }
  // The last month is late
  for (const month of Array.from({ length: 11 }, (_, index) => String(index + 1).padStart(2, '0'))) {
    await operate('rent', 'Loyer boutique', 1320, (year - 1) + '-' + month + '-05', { lease: commercial._id });
    await operate('rent', 'Loyer appartement', 660, (year - 1) + '-' + month + '-05', { lease: empty._id });
  }
  await operate('repairs', 'Plomberie', 240, (year - 1) + '-02-11', { property: shop._id, vat: 40, document: await invoice(_id, 'Plomberie Martin', 240) });
  await operate('insurance', 'Assurance', 300, (year - 1) + '-03-02', { property: flat._id });
}
