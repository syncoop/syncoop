import { posting, totals } from '../services/agencyRules.js';

export function agencyExample(condo, properties) {
  const office = {
    agency: { brand: 'Agence des Tilleuls', activities: ['management', 'letting', 'sales'] },
    members: [{ id: 'manager', name: 'Lou Martin' }],
    entities: [{ id: condo, type: 'sci', name: 'Locations de Chloé' }],
    owner: false, write: false, example: true
  };
  const mandate = { _id: 'mandate', kind: 'mandate', label: 'G-104', property: properties[0]._id, contact: 'owner',
    date: '2025-01-01', end: '2027-12-31', basisPoints: 700 };
  const movements = [];
  for (const [kind, line] of [
    ['receipt', { amount: 95000, charges: 10000, label: 'Loyer de juin', date: '2026-06-05' }],
    ['expense', { amount: 12000, label: 'Plomberie', date: '2026-06-08' }],
    ['reserve', { amount: 77050 }]
  ]) {
    const entry = posting(kind, { mandate: mandate._id, ...line }, mandate, movements, '2026-06-10');
    movements.push({ ...entry, _id: kind, sequence: movements.length + 1 });
  }
  mandate.balance = totals(movements);
  const rows = [
    mandate,
    { kind: 'contact', _id: 'buyer', label: 'Inès Moreau', email: 'ines@example.org' },
    { kind: 'prospect', _id: 'search', label: 'Achat à Strasbourg', person: 'manager', contact: 'buyer', origin: 'Vitrine',
      date: '2026-06-15', stage: 'contacted', criteria: { intent: 'buy', city: 'Strasbourg', rooms: 3, area: 60, amount: 28500000 },
      matches: ['sale'], events: [{ action: 'visit', date: '2026-06-11', target: 'sale', label: 'Trois pièces avec balcon',
        note: 'Inès apprécie le balcon et souhaite revoir le bien samedi.', at: '2026-06-11' }] },
    { kind: 'sale', _id: 'sale', label: 'Trois pièces avec balcon', contact: 'owner', person: 'manager',
      contract: { number: 'V-208', mandateType: 'exclusive', date: '2026-05-01', end: '2026-09-01' },
      amount: 27500000, commission: 1100000, date: '2026-06-15', stage: 'marketed', saleAvailable: true,
      home: { city: 'Strasbourg', area: 68, rooms: 3 }, offers: [{ contact: 'buyer', amount: 26800000,
        date: '2026-06-12', end: '2026-06-19', state: 'pending' }], events: [{ action: 'offer', amount: 26800000, date: '2026-06-12', at: '2026-06-12' }] },
    { kind: 'contact', _id: 'owner', label: 'Chloé Bernard', email: 'chloe@example.org' },
    { kind: 'contact', _id: 'applicant', label: 'Tom Petit', email: 'tom@example.org' },
    { kind: 'listing', _id: 'listing', stage: 'open', label: 'Maison avec jardin', rent: 110000, property: properties[1]._id },
    { kind: 'candidate', _id: 'application', stage: 'visit', contact: 'applicant', listing: 'listing', date: '2026-06-12' },
    { kind: 'task', _id: 'appointment', stage: 'open', label: 'Visite avec Tom Petit', person: 'manager', date: '2026-06-12', time: '14:30' },
    { kind: 'message', _id: 'message', label: 'Intervention terminée', contact: 'owner', note: 'Le plombier a réparé la fuite le 8 juin.' }
  ].map(row => ({ ...row, condo, at: '2026-06-10' }));
  office.enquiries = [{ _id: 'enquiry', name: 'Inès Moreau', email: 'ines@example.org',
    subject: 'Trois pièces avec balcon', text: 'Peut-on revoir le bien samedi avec mon conjoint ?',
    created: '2026-06-12T10:00:00Z', state: 'read', converted: condo,
    history: [{ text: 'Je vous propose samedi à 10 h. Le rendez-vous est devant l’immeuble.', at: '2026-06-12T11:00:00Z' }] }];
  office.keys = [{ tag: 'T-12', state: 'office', events: [{ action: 'receive', holder: 'Chloé Bernard', at: '2026-06-01T10:00:00Z' }] }];
  return { office, workspace: { rows, properties, movements } };
}

export function agentExample(condo, properties) {
  const { office, workspace } = agencyExample(condo, properties);
  office.agency = { brand: 'Lou Martin · Mandataire immobilier', activities: ['letting', 'sales'] };
  delete office.enquiries;
  delete office.keys;
  office.standalone = true;
  office.start = 'listing';
  workspace.rows = workspace.rows.filter(row => !['mandate', 'message'].includes(row.kind));
  workspace.movements = [];
  workspace.rows.push(
    { condo, kind: 'viewing', _id: 'tour', listing: 'listing', person: 'manager', contact: 'applicant',
      date: '2026-06-12', time: '14:30', label: 'Visite avec Tom Petit', stage: 'confirmed', at: '2026-06-10' },
    { condo, kind: 'message', _id: 'update', contact: 'owner', label: 'Visite confirmée',
      note: 'La visite de la maison est prévue le 12 juin à 14 h 30.', at: '2026-06-10' }
  );
  return { office, workspace };
}
