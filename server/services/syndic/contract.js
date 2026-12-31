import { readTemplate, render as interpolate } from '../templates.js';
import Joi from 'joi';
import { PDFDocument } from '@cantoo/pdf-lib';
import db, { id } from '../../db/connection.js';
import { officePdf } from '../officeReport.js';
import { hash } from '../signature/page.js';
import { InvalidRequestError } from '../errors.js';
import { configuration } from '../agency.js';
import { prepareFile } from '../files.js';
import { runAlone } from '../lock.js';

// DILA, LEGIARTI000053191406, Licence ouverte 2.0. Professional legal entities only.
const { version: model, content: template } = readTemplate('syndic/fr/contrat');
if (!model) throw new Error('Missing syndic contract version.');
const versions = db.get('syndiccontracts');
versions.createIndex({ condo: 1, mandate: 1, at: -1 });
const records = db.get('officerecords');
export function terms(m) {
  return [m.date, m.end, m.annual, m.rate, m.interval, m.visits, m.revision, m.revised].join('|');
}

const fields = {
  'Syndicat des copropriétaires': {
    address: 'Adresse de la copropriété', registration: 'Immatriculation nationale',
    representative: 'Représentant du syndicat (ou à désigner en AG)', meeting: 'Date de l’AG de désignation',
    insurance: 'Responsabilité civile du syndicat · date et assureur'
  },
  'Syndic professionnel · personne morale': {
    form: 'Forme juridique', seat: 'Siège social', agent: 'Représentant et qualité', rcs: 'Ville et numéro RCS',
    card: 'Carte professionnelle · mention, numéro, date et autorité',
    liability: 'RC professionnelle · date et assureur', guarantee: 'Garantie financière · date, garant et adresse',
    other: 'Autres mentions obligatoires, le cas échéant'
  },
  'Disponibilité et forfait': {
    work: 'Jours et heures ouvrables', desk: 'Accueil physique · jours et horaires', phone: 'Accueil téléphonique · jours et horaires',
    inspection: 'Visites · durée minimale, rapport, présence du président du conseil syndical',
    annualMeeting: 'AG annuelle · durée, plage horaire et intervenant', extraMeetings: 'Autres AG incluses · nombre, durée et horaires',
    council: 'Réunions du conseil syndical · nombre, durée et horaires', exclusions: 'Exclusions décidées en AG',
    archives: 'Déduction si archives externalisées · montant HT ou coût réel TTC',
    online: 'Déduction si dispense d’extranet · montant ou coût réel TTC', accounts: 'Reddition des comptes · date ou périodicité'
  },
  'Prestations particulières': {
    hourly: 'Tarif horaire HT (€)', extraHours: 'AG supplémentaire · durée et plage horaire',
    overtime: 'Majoration de dépassement AG (%)', councilHours: 'Réunion supplémentaire du conseil (h)',
    extraVisit: 'Visite supplémentaire · rapport et présence du président', emergency: 'Majoration d’urgence hors horaires (%)'
  }
};
const extraFees = {
  fee_assembly: 'AG supplémentaire',
  fee_councilMeeting: 'Conseil supplémentaire',
  fee_visit: 'Visite supplémentaire',
  fee_rules: 'Règlement de copropriété',
  fee_publication: 'Publication du règlement ou de l’état descriptif',
  fee_travel: 'Sinistre · déplacement',
  fee_safeguards: 'Mesures conservatoires',
  fee_expertise: 'Assistance à expertise',
  fee_claim: 'Suivi assurance',
  fee_notice: 'Mise en demeure de tiers',
  fee_file: 'Dossier contentieux',
  fee_monitoring: 'Suivi du contentieux',
  fee_sale: 'Acquisition ou cession',
  fee_takeover: 'Reprise comptable',
  fee_representation: 'Représentation extérieure',
  fee_loan: 'Emprunt (I et II)',
  fee_collectiveLoan: 'Dossier emprunt (III)',
  fee_servicing: 'Gestion emprunt (III)',
  fee_grant: 'Subvention',
  fee_register: 'Immatriculation'
};
const individualFees = {
  fee_reminder: 'Mise en demeure',
  fee_followup: 'Relance',
  fee_agreement: 'Protocole',
  fee_mortgage: 'Hypothèque',
  fee_release: 'Mainlevée',
  fee_injunction: 'Injonction',
  fee_recovery: 'Dossier de recouvrement',
  fee_lawyer: 'Suivi avocat',
  fee_statement: 'État daté',
  fee_opposition: 'Opposition sur mutation',
  fee_booklet: 'Carnet d’entretien',
  fee_diagnostics: 'Diagnostics',
  fee_energy: 'Informations DPE',
  fee_minutes: 'Copie du PV',
  fee_requestedMeeting: 'AG à la demande'
};
fields['Prestations complémentaires · € HT'] = extraFees;
fields['Frais individuels · € HT'] = individualFees;
const tariffs = [...Object.keys(extraFees), ...Object.keys(individualFees)];
const numeric = ['hourly', 'overtime', 'councilHours', 'emergency', ...tariffs];
const schema = Joi.object(Object.fromEntries(Object.keys(Object.assign({}, ...Object.values(fields))).map(key => [key,
  numeric.includes(key) ? Joi.number().min(key === 'councilHours' ? 0.01 : 0).max(1000000).precision(2).required() :
    key === 'meeting' ? Joi.string().isoDate().length(10).required() : Joi.string().trim().max(500).required()
]))).required();
const check = (ok, message = 'Invalid mandate, contract version or terms.') => { if (!ok) throw new InvalidRequestError(message); };
const address = a => [a?.street, a?.postalcode, a?.city].filter(Boolean).join(' ');
const fr = date => date.split('-').reverse().join('/');
const day = 86400000;

function render(hoa, condo, m, values) {
  const max = new Date(m.date);
  max.setUTCFullYear(max.getUTCFullYear() + 3);
  check(!m.termination && new Date(m.end) < max && hoa.siren, 'Check the mandate duration and SIREN.');
  const ttc = ht => Math.round(Math.round(ht * 100) * (100 + m.rate) / 100);
  check(ttc(values.fee_statement) <= 38000, 'Invalid statement fee.');
  const amount = n => n.toFixed(2).replace('.', ',') + ' €';
  const price = ht => amount(ht) + ' HT, soit ' + amount(ttc(ht) / 100) + ' TTC';
  const data = { ...values, condo: condo.name, company: hoa.name, siren: hoa.siren, start: fr(m.date), end: fr(m.end),
    meeting: fr(values.meeting), duration: 1 + (new Date(m.end) - new Date(m.date)) / day, visits: m.visits,
    annual: price(m.annual), rate: m.rate, interval: m.interval === 1 ? 'mensuel d’avance' : 'trimestriel d’avance',
    revision: m.revision ? fr(m.revision) + ' · nouveau forfait annuel ' + price(m.revised) : 'aucune',
    hourly: price(values.hourly) };
  for (const key of tariffs) data[key] = price(values[key]);
  return interpolate(template, Object.fromEntries(Object.entries(data).map(([key, value]) =>
    [key, typeof value === 'string' ? value.replace(/\s+/g, ' ') : value])));
}

async function archive(ctx, row, snapshot, content) {
  const service = ctx.container.get('document');
  const _id = await service.writeFile(row.condo, content, 'pdf');
  const name = (snapshot.signed ? 'Exemplaire signé' : 'Projet') + ' · ' + row.title + ' · v' + snapshot.number;
  try {
    await service.create(row.condo, _id, { name, category: 'contracts', filetype: 'pdf', forusers: [], tags: [snapshot.signed ? 'syndic_signed' : 'syndic_project'] }, async () => {
      check(await records.count({ _id: row._id, condo: row.condo, version: row.version }));
      await versions.insert({ _id, ...snapshot, mandate: row._id, condo: row.condo, name, actor: ctx.actor, at: new Date(), digest: hash(content) });
    });
    return { _id, name };
  } catch (error) {
    await service.removeFile(row.condo, _id, 'pdf');
    throw error;
  }
}

export function contract(ctx, key, body, file) {
  return runAlone('office:' + ctx.hoa._id, async () => {
    check(ctx.types.includes('mandate') && (await configuration(ctx)).activities.includes('syndic') && /^[a-f0-9]{24}$/.test(key));
    const m = await records.findOne({ ...ctx.scope, kind: 'mandate', _id: id(key) });
    const condo = ctx.condos.find(c => String(c._id) === String(m?.condo));
    check(condo?.region === 'fr');
    const query = { mandate: m._id, condo: m.condo };
    if (!body) {
      const history = await versions.find(query, { sort: { at: -1 }, projection: { name: 1, at: 1, signed: 1, number: 1, model: 1, version: 1 } });
      const previous = await versions.findOne({ ...query, signed: false }, { sort: { number: -1 }, projection: { values: 1 } });
      const buildings = await db.get('estatesets').find({ condo: m.condo });
      const initial = { address: buildings.map(b => address(b.address)).filter(Boolean).join(' / '), registration: condo.registration,
        seat: address(ctx.hoa.address), other: 'Néant', ...previous?.values };
      return { model, fields, numeric, initial, history, company: ctx.hoa.name, siren: ctx.hoa.siren };
    }
    check(ctx.write && String(body.version) === String(m.version));
    if (file) {
      check(typeof body.source === 'string' && /^[a-f0-9]{24}$/.test(body.source));
      const draft = await versions.findOne({ ...query, _id: id(body.source), signed: false });
      check(draft && !await versions.count({ ...query, source: draft._id }));
      const { content } = await prepareFile(file.buffer, ['pdf']);
      const signed = await PDFDocument.load(content).catch(() => null);
      check(signed && signed.getPageCount() > 0);
      check(draft.digest !== hash(content));
      return archive(ctx, m, { signed: true, model: draft.model, number: draft.number, version: draft.version, source: draft._id }, content);
    }
    const { error, value } = schema.validate(body.values, { convert: false });
    check(!error, 'Check field ' + error?.details[0].path[0]);
    const number = 1 + await versions.count({ ...query, signed: false });
    const text = '# Projet de contrat · ' + model + ' · v' + number + '\n' + render(ctx.hoa, condo, m, value);
    const token = hash(text);
    const content = await officePdf(write => {
      for (const line of text.split('\n')) {
        const heading = line.startsWith('# ');
        write(heading ? line.slice(2) : line, heading ? 12 : 10, heading);
      }
    });
    if (body.preview) {
      check(body.preview === token);
      return archive(ctx, m, { model, number, version: m.version, text, values: value, signed: false }, content);
    }
    return { preview: token, pdf: content.toString('base64') };
  });
}

// Only the exact proposal on this agenda can be enclosed. Keep the chosen text for subsequent individual letters.
export async function candidates(assembly) {
  if (!assembly || assembly.region !== 'fr') return [];
  const mandates = await records.find({ condo: assembly.condo, kind: 'mandate', 'proposal.meeting': assembly._id });
  const result = [];
  for (const m of mandates) {
    if (m.termination || m.proposal.terms !== terms(m)) continue;
    if (!assembly.agenda.some(a => String(a._id) === String(m.proposal.item) && a.description === m.proposal.description && a.state === 'opened')) continue;
    const project = await versions.findOne({ condo: assembly.condo, mandate: m._id, signed: false, model,
      version: { $in: [m.version, ...(m.proposal.previousVersion === m.version - 1 ? [m.version - 1] : [])] } }, { sort: { number: -1 } });
    if (project && await db.get('documents').count({ _id: project._id, condo: assembly.condo })) result.push(project);
  }
  return result;
}

export async function enclosure(assembly, key) {
  const match = (await candidates(assembly)).find(doc => String(doc._id) === key);
  check(match);
  return match._id;
}

export async function printedContract(assembly) {
  if (!assembly?.syndicContract) return null;
  const snapshot = await versions.findOne({ _id: assembly.syndicContract, condo: assembly.condo, signed: false });
  check(snapshot);
  return { text: snapshot.text };
}

