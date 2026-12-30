import Joi from 'joi';
import { fileURLToPath } from 'node:url';
import pug from 'pug';
import { PDFDocument } from '@cantoo/pdf-lib';
import db from '../db/connection.js';
import { letters } from '../db/management.js';
import { leases, properties } from '../db/sci.js';
import config from '../config.js';
import { currentOwner, getPeople } from './owners.js';
import { getLeaseTerms, getToday } from './scirules.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { buildingReport } from './buildingReport.js';

const render = pug.compileFile(fileURLToPath(new URL('../emails/booklet.pug', import.meta.url)));
const same = (a, b) => String(a) === String(b);
const schema = Joi.object({
  kind: Joi.string().valid('welcome', 'internal', 'public').required(),
  person: Joi.string().max(200).when('kind', { is: 'welcome', then: Joi.required(), otherwise: Joi.forbidden() }),
  message: Joi.string().trim().allow('').max(1400),
  contact: Joi.string().trim().allow('').max(300),
  attachments: Joi.array().items(Joi.string().hex().length(24)).unique().max(8)
}).required();

async function recipients(container, condo) {
  const labels = new Map();
  if (condo.type === 'sci') {
    const places = new Map((await properties.getAll(condo._id)).map(p => [String(p._id), p.label]));
    for (const lease of await leases.getAll(condo._id)) labels.set(String(lease._id), places.get(String(lease.property)));
  }
  return (await container.get('mail').getPeople(condo))
    .filter(p => !p.ended && !(condo.company?.regime === 'bic' && p.group === 'associate'))
    .map(({ key, name, group, owner, lease }) => ({ key, name, group, owner, lease, property: labels.get(String(lease)) }));
}

// Only previously shared uploads, never individual correspondence or management files.
function available(condo) {
  return db.get('documents').find({ condo: condo._id, filetype: 'pdf', uploaded: true, forusers: { $exists: false } },
    { projection: { name: 1 }, sort: { name: 1 } });
}

export async function bookletOptions(container, condo) {
  const [people, documents, sender, defaults] = await Promise.all([
    recipients(container, condo), available(condo), container.get('mail').getSender(condo),
    db.get('postersettings').findOne({ condo: condo._id })
  ]);
  return { people, documents, contact: defaults?.hall?.contact || [sender.name, sender.email].filter(Boolean).join('\n'),
    message: defaults?.hall?.message || '' };
}

async function welcome(container, condo, person, values, tools, files) {
  const { t, date, money } = tools;
  const tenant = person.group === 'tenant';
  const associate = person.group === 'associate';
  const rows = [];
  if (tenant) {
    const lease = await leases.getById(condo._id, person.lease);
    if (!lease) throw new InvalidRequestError('Unknown lease.');
    const property = await properties.getById(condo._id, lease.property);
    const terms = getLeaseTerms(lease, getToday());
    const yearly = lease.kind === 'rural';
    rows.push([t('Logement ou local', 'Rented property'), property?.label], [t('Début du bail', 'Lease start'), date(lease.startdate)],
      [yearly ? t('Fermage annuel', 'Annual rent') : t('Loyer mensuel', 'Monthly rent'), money(terms.rent)],
      [yearly ? t('Charges annuelles', 'Annual charges') : t('Charges mensuelles', 'Monthly charges'), money(terms.charges)]);
    if (property?.address) {
      const { street, postalcode, city } = property.address;
      rows.splice(1, 0, [t('Adresse', 'Address'), [street, postalcode, city].filter(Boolean).join(' ')]);
    }
    if (lease.vat) rows.push([t('TVA en sus', 'Additional VAT'), lease.vat + ' %']);
    rows.push([t('Jour de paiement', 'Payment day'), [lease.paymentday, lease.paymentmonths?.join(', ')].filter(Boolean).join(t(' · mois ', ' · months '))]);
  } else if (associate) {
    const holder = (await container.get('sci').getAssociates(condo._id)).find(a => same(a.user || a.guest, person.owner));
    if (!holder) throw new InvalidRequestError('Unknown associate.');
    rows.push([t('Parts de la société', 'Total shares'), holder.total], [t('Droits en nue-propriété', 'Bare ownership rights'), holder.bare],
      [t('Droits en usufruit', 'Usufruct rights'), holder.usufruct]);
  } else {
    const lots = (await container.get('condominium').getAllEstates(condo._id))
      .filter(e => getPeople(currentOwner(e)).some(o => same(o.user || o.guest, person.owner)));
    if (lots.length) rows.push([t('Vos lots', 'Your lots'), lots.map(e => e.num).join(', ')]);
  }
  const sections = [{ title: person.name, rows }];
  if (!tenant) {
    sections.push({ title: t('Votre espace personnel', 'Your personal space'),
      text: t('Connectez-vous avec votre compte pour consulter les documents partagés, les convocations et les votes.', 'Sign in to see shared documents, meeting notices and ballots.') + '\n' + config.websiteRoot + '/condominium/' + condo._id + '/dashboard' });
    sections.push({ title: t('Assemblées et comptes', 'Meetings and accounts'), text: associate
      ? t('Retrouvez les comptes de la société et les résolutions soumises aux associés. Avant chaque assemblée, vérifiez votre participation ou donnez procuration.', 'Review company accounts and proposed resolutions. Confirm attendance or appoint a proxy before each meeting.')
      : t('Consultez vos appels de fonds pour connaître les montants, les échéances et les références de paiement. Avant chaque assemblée, consultez les pièces jointes à l’ordre du jour.', 'Check your calls for funds for amounts, due dates and payment references. Review agenda attachments before each meeting.') });
  }
  const hall = await db.get('postersettings').findOne({ condo: condo._id });
  const days = t('Lun Mar Mer Jeu Ven Sam Dim', 'Mon Tue Wed Thu Fri Sat Sun').split(' ');
  const schedule = hall?.hall?.schedule?.map(line => [line.label, [...line.days].sort().map(i => days[i]).join(' · ')]);
  if (values.message || schedule?.length) sections.push({ title: t('Au quotidien', 'Practical information'), text: values.message, rows: schedule });
  sections.push({ title: t('Un incident à signaler ?', 'Need to report an issue?'), text: [
    tenant ? t('Contactez votre bailleur en précisant le lieu, la date et la nature du problème.', 'Contact your landlord with the location, date and details of the issue.')
      : t('Dans votre espace, ouvrez un dossier en précisant le lieu et la nature du problème.', 'Open a case in your account with the location and details of the issue.'),
    values.contact
  ].filter(Boolean).join('\n') });
  if (files.length) sections.push({ title: t('Documents joints', 'Enclosures'), lines: files.map(f => f.name) });
  return [{ title: t('Bienvenue', 'Welcome'), subtitle: tenant ? t('Locataire', 'Tenant') : associate ? t('Associé', 'Associate') : t('Copropriétaire', 'Co-owner'), sections }];
}

async function appendFiles(documents, condo, content, files) {
  if (!files.length) return content;
  const result = await PDFDocument.load(content);
  let size = 0;
  try {
    for (const file of files) {
      const bytes = await documents.readFile(condo._id, file._id);
      size += bytes.length;
      if (size > 25 * 1024 * 1024) throw new Error();
      const pdf = await PDFDocument.load(bytes);
      if (pdf.isEncrypted || result.getPageCount() + pdf.getPageCount() > 200) throw new Error();
      for (const page of await result.copyPages(pdf, pdf.getPageIndices())) result.addPage(page);
    }
    return Buffer.from(await result.save());
  } catch {
    throw new RuleError('booklet_files', 'Unable to append the selected PDFs.');
  }
}

export async function booklet(container, condo, body, archive = false) {
  const { error, value } = schema.validate(body);
  if (error || (value.kind !== 'welcome' && (condo.type === 'sci' || value.attachments || value.contact || value.message))) {
    throw new InvalidRequestError('Invalid booklet.');
  }
  const language = await container.get('hoa').getLanguage(condo);
  const t = (fr, en) => language === 'fr' ? fr : en;
  const locale = t('fr-FR', 'en-GB');
  const date = d => d && new Date(d).toLocaleDateString(locale, { timeZone: 'UTC' });
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: condo.unit_money === 'dollar' ? 'USD' : 'EUR' });
  const money = n => Number.isFinite(n) ? currency.format(n) : undefined;
  const tools = { t, date, money };
  let person, pages, title;
  const files = [];
  if (value.kind === 'welcome') {
    person = (await recipients(container, condo)).find(p => p.key === value.person);
    if (!person) throw new InvalidRequestError('Unknown recipient.');
    if (value.attachments?.length) {
      const eligible = await available(condo);
      for (const key of value.attachments) {
        const file = eligible.find(f => same(f._id, key));
        if (!file) throw new InvalidRequestError('Invalid enclosure.');
        files.push(file);
      }
    }
    pages = await welcome(container, condo, person, value, tools, files);
    title = t('Livret de bienvenue', 'Welcome booklet');
  } else {
    pages = await buildingReport(container, condo, value.kind === 'internal', tools);
    title = t('Bilan de copropriété', 'Condominium report');
  }
  const mode = person ? person.name : value.kind === 'internal' ? t('Interne', 'Internal') : t('Diffusable', 'For distribution');
  const today = getToday();
  const documents = container.get('document');
  const html = render({ pages, title, mode, language, name: condo.name, today: date(today),
    footer: person ? t('Document personnel', 'Personal copy') : t('Synthèse indicative · Ne remplace pas la fiche synthétique', 'For information only · Not the official summary') });
  const content = await appendFiles(documents, condo, await documents.renderPDF(html), files);
  if (!archive) return { filetype: 'pdf', volatile: true, content };
  const file = await documents.writeFile(condo._id, content);
  try {
    const link = person && (() => letters.create({ condo: condo._id, document: file, key: person.key, kind: 'other' }));
    const doc = await documents.create(condo._id, file, {
      filetype: 'pdf', name: [title, mode, today.toISOString().slice(0, 10)].join(' · '), category: person ? 'letters' : 'misc', forusers: []
    }, link);
    return { document: doc._id };
  } catch (error) {
    await documents.removeFile(condo._id, file);
    throw error;
  }
}
