import { createInvoicePDF } from '../test/invoicefile.js';

const DAY = 86400000;
const PASSWORD = 'demo';
const address = { street: '12 rue des Lilas', city: 'Strasbourg', postalcode: '67000', country: 'FR' };
const once = { type: 'once', factor: 1 };
const fraction = { type: 'fraction' };
const iso = (offset = 0) => new Date(Date.now() + offset * DAY).toISOString();

/**
 * Example of a condominium, of an SCI and of furnished rentals, for the development. Everything goes through the API, as if somebody did it on the website: the
 * rules are checked, and the accounts are right.
 */
export async function createDemo({ container, db, config, large = false }) {
  const existing = await db.get('condominiums').count({}) > 0;
  const admin = await db.get('users').findOne({ roles: 'ROLE_ADMIN' });
  if (existing && !(large && admin && await db.get('hoas').count({ name: 'Syndic de démonstration', owner: admin._id }) &&
    !await db.get('hoas').count({ name: 'Cabinet du Parc' }))) {
    console.log('There is already a condominium or an SCI: the example is not added.');
    return;
  }
  const { default: app } = await import('../app.js');
  const server = await new Promise((resolve) => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  const root = 'http://127.0.0.1:' + server.address().port;
  try {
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
    if (!existing) {
      const hoa = await call('POST', '/hoa', { name: 'Syndic de démonstration', address, language: 'fr', processing: config.legal.processing });
      await createCondominium({ call, invoice, people, hoa });
      await createCompany({ call, invoice, people, hoa });
      await createOwner({ call, people, hoa });
    }
    if (large) await createLargeResidence(call, config, people);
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

async function createLargeResidence(call, config, people) {
  const hoa = await call('POST', '/hoa', { name: 'Cabinet du Parc', address, language: 'fr', processing: config.legal.processing,
    profile: 'professional', siren: '732829320', activities: ['syndic'] });
  // 50 groups of 200 shares, distributed over three buildings.
  const estates = Array.from({ length: 300 }, (_, i) => ({
    type: ['appartment', 'appartment', 'appartment', 'appartment', 'parking_space', 'cellar'][i % 6],
    fraction: [40, 50, 60, 30, 15, 5][i % 6], area: [57, 72, 85, 43, 13, 6][i % 6], resident: [2, 3, 4, 1, 0, 0][i % 6]
  }));
  const condo = await call('POST', '/hoa/' + hoa._id + '/condominium', {
    condo: { name: 'Grand Parc', region: 'fr', unit_surface: 'meter', unit_money: 'euro' },
    estatesets: [2, 4, 6].map(n => ({ type: 'building', address: { ...address, street: n + ' avenue du Parc' } })),
    nbestates: estates.length, estates, exercise: { fromdate: new Date().getUTCFullYear() + '-01-01' }
  });
  const base = '/condominium/' + condo._id;
  const lots = (await call('GET', base + '/estates')).sort((a, b) => a.num - b.num);
  const firstnames = ['Emma', 'Nicolas', 'Léa', 'Mehdi', 'Louise', 'Hugo', 'Sofia', 'Lucas', 'Jade', 'Paul'];
  const lastnames = ['Durand', 'Moreau', 'Meyer', 'Klein', 'Schmitt', 'Roux', 'Petitjean', 'Lopez', 'Blanc', 'Laurent',
    'Dubois', 'Leroy', 'Garcia', 'Robert', 'Richard', 'Simon', 'Thomas', 'Michel', 'Weber', 'Nguyen'];
  for (let i = 0; i < 200; i++) {
    const index = Math.floor(i / 4) * 6 + i % 4;
    const estateids = [lots[index]._id];
    if (i % 4 < 2) estateids.push(lots[index + 4]._id);
    const owner = i < people.length ? { type: 'user', user: { email: people[i].email } } :
      { type: 'guest', guest: { contact: { firstname: firstnames[i % 10], lastname: lastnames[Math.floor(i / 10)] } } };
    await call('POST', base + '/estate/' + estateids[0] + '/owner', { ...owner, estateids });
  }
  const record = '/hoa/' + hoa._id + '/office/record';
  const year = new Date().getUTCFullYear();
  await call('POST', record, { kind: 'mandate', condo: condo._id, title: 'Grand Parc – Mandat de syndic', date: year + '-01-01',
    end: year + '-12-31', annual: 24000, rate: 20, visits: 4, interval: 3 });
  await call('POST', record, { kind: 'visit', condo: condo._id, title: 'Contrôle des accès aux trois bâtiments', date: iso(7).slice(0, 10), done: false });
  console.log('Cabinet du Parc / Grand Parc: 300 lots');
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

/** Rentals of an owner in their own name: a furnished flat, a studio rented to tourists, and an unfurnished house. */
async function createOwner({ call, people, hoa }) {
  const year = new Date().getUTCFullYear();
  const last = year - 1;
  const { _id } = await call('POST', '/hoa/' + hoa._id + '/sci', {
    name: 'Locations de Chloé', company: { regime: 'bic', micro: false, vat: 'quarter', vatscope: 'commissions', manager: 'Chloé Bernard', address }, exercise: { fromdate: last + '-01-01' }, associates: [{ email: people[2].email, shares: 100 }]
  });
  const base = '/condominium/' + _id + '/sci';
  const flat = await call('POST', base + '/property', { label: 'Deux-pièces meublé', type: 'dwelling', address, purchasedate: last + '-01-01' });
  const studio = await call('POST', base + '/property', { label: 'Studio de vacances', type: 'dwelling', address, purchasedate: last + '-01-01', tourism: { number: '67482A1B2C3D4', mainhome: false, classifieduntil: (year + 3) + '-12-31' } });
  const lease = await call('POST', base + '/lease', {
    property: flat._id, kind: 'furnished', tenants: [{ firstname: 'Farid', lastname: 'Locataire', email: 'farid.locataire@example.com' }], startdate: last + '-01-01', rent: 750, charges: 50, flatcharges: true, deposit: 1500
  });
  const house = await call('POST', base + '/property', { label: 'Maison de ville', type: 'dwelling', address, purchasedate: (last - 11) + '-05-01' });
  const empty = await call('POST', base + '/lease', { property: house._id, kind: 'empty', tenants: [{ firstname: 'Gina', lastname: 'Locataire', email: 'gina.locataire@example.com' }], startdate: last + '-01-01', rent: 900, charges: 60, deposit: 900 });
  const operate = (category, label, amount, date, values = {}) => call('POST', base + '/operation', { category, label, amount, date, ...values });
  // The deposits were paid
  for (const { _id: operation } of await call('GET', base + '/operations?state=draft')) {
    await call('PUT', base + '/operation/' + operation + '/confirm', {});
  }
  await operate('owner_in', 'Apport', 430000, last + '-01-01');
  await operate('purchase', 'Achat du deux-pièces', 140000, last + '-01-02', { property: flat._id, land: 20000 });
  await operate('purchase', 'Achat du studio', 90000, last + '-01-02', { property: studio._id, land: 15000 });
  await operate('purchase', 'Achat de la maison', 160000, last + '-01-02', { property: house._id, land: 40000 });
  await operate('furniture', 'Mobilier', 7000, last + '-01-05', { property: flat._id });
  for (const [property, component, value, years] of [[flat, 'land', 20000, 0], [flat, 'structure', 120000, 40], [flat, 'furniture', 7000, 7], [studio, 'land', 15000, 0], [studio, 'structure', 75000, 40]]) {
    await call('POST', base + '/asset', { label: component === 'furniture' ? 'Mobilier' : (component === 'land' ? 'Terrain' : 'Construction'), component, property: property._id, value, years, startdate: last + '-01-02' });
  }
  // The rents are paid until the previous month
  for (let index = 0; index < 12 + new Date().getUTCMonth(); index++) {
    const date = new Date(Date.UTC(last, index, 5)).toISOString().slice(0, 10);
    await operate('rent', 'Loyer', 800, date, { lease: lease._id });
    await operate('rent', 'Loyer', 960, date, { lease: empty._id });
  }
  await operate('property_tax', 'Taxe foncière', 1100, last + '-10-12', { property: flat._id });
  await operate('property_tax', 'Taxe foncière', 1300, last + '-10-12', { property: house._id });
  await operate('repairs', 'Réfection de la salle de bains', 6200, last + '-05-18', { property: house._id });
  await call('PUT', base + '/gain/' + house._id, { price: 240000, saledate: year + '-12-31', salecosts: 1200 });
  await operate('fees', 'Expert-comptable', 420, last + '-04-20');
  const stays = [last, year].flatMap((current) => [['06', 14, 980, 'Airbnb'], ['07', 25, 2125, 'Airbnb'], ['08', 27, 2430, 'Booking']].map(([month, ...values]) => [current + '-' + month, ...values]));
  for (const [month, nights, gross, source] of stays.filter(([month]) => month < new Date().toISOString().slice(0, 7))) {
    const season = await call('POST', base + '/season', {
      property: studio._id, source, fromdate: month + '-01', todate: month + '-28', nights, gross, cleaning: 120, commission: Math.round(gross * 0.15), foreign: true, touristtax: 0, paydate: month + '-28'
    });
    const [payout] = (await call('GET', base + '/operations?state=draft')).filter((operation) => operation.source === 'season:' + season._id);
    await call('PUT', base + '/operation/' + payout._id + '/confirm', {});
  }
}
