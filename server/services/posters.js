import Joi from 'joi';
import pug from 'pug';
import QRCode from 'qrcode-generator';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from '@cantoo/pdf-lib';
import config from '../config.js';
import db from '../db/connection.js';
import { contracts, suppliers } from '../db/management.js';
import { getContractDates } from './SupplierService.js';
import { getToday } from './scirules.js';
import { InvalidRequestError, RuleError } from './errors.js';

const settings = db.get('postersettings');
settings.createIndex({ condo: 1 }, { unique: true });
const render = pug.compileFile(fileURLToPath(new URL('../emails/poster.pug', import.meta.url)));
const text = max => Joi.string().trim().max(max).allow('').default('');
const schema = Joi.object({
  kind: Joi.string().valid('hall', 'works', 'water', 'visit', 'lift', 'cleaning', 'meeting', 'notice').required(),
  format: Joi.string().valid('A4', 'A3').required(),
  title: Joi.string().trim().max(100).required(),
  when: text(160), place: text(160), company: text(160), message: text(900),
  contact: text(180), qr: Joi.string().valid('none', 'portal', 'email').required(),
  email: text(180), schedule: Joi.array().items(Joi.object({
    label: Joi.string().trim().max(65).required(),
    days: Joi.array().items(Joi.number().integer().min(0).max(6)).unique().min(1).required()
  })).max(8).default([])
});
const labels = {
  fr: { info: 'Information aux résidents', schedule: 'Chaque semaine', contact: 'Votre contact', portal: 'Espace personnel', email: 'Écrire un e-mail', company: 'Intervention', meeting: 'Avis informatif · Ne tient pas lieu de convocation', days: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] },
  en: { info: 'Resident information', schedule: 'Weekly schedule', contact: 'Contact', portal: 'Resident portal', email: 'Send an email', company: 'Service provider', meeting: 'For information only · Not a formal meeting notice', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
};

function validate(body) {
  const { value, error } = schema.required().validate(body);
  if (error || (value.kind !== 'hall' && value.schedule.length) ||
      (value.kind !== 'hall' && !value.when && !value.message) ||
      (value.qr === 'email' && Joi.string().email({ tlds: { allow: false } }).validate(value.email).error)) {
    throw new InvalidRequestError('Invalid poster.');
  }
  if (value.qr !== 'email') value.email = '';
  return value;
}

export async function posterOptions(container, condo) {
  const [sender, saved, agreements, companies, language] = await Promise.all([
    container.get('mail').getSender(condo), settings.findOne({ condo: condo._id }),
    contracts.getAll(condo._id), suppliers.getAll(condo._id), container.get('hoa').getLanguage(condo)
  ]);
  const active = agreements.filter(a => a.startdate <= getToday() && !getContractDates(a).over);
  return {
    contact: sender.name, email: sender.email, hall: saved?.hall, language,
    companies: active.map(a => ({ label: a.label, name: companies.find(s => String(s._id) === String(a.supplier))?.name })).filter(a => a.name)
  };
}

export async function saveHall(condo, body) {
  const hall = validate(body);
  if (hall.kind !== 'hall') throw new InvalidRequestError('Only the hall poster can be saved as a default.');
  await settings.update({ condo: condo._id }, { $set: { hall } }, { upsert: true });
  return { saved: true };
}

export async function poster(container, condo, body, archive = false) {
  const data = validate(body.poster);
  const language = await container.get('hoa').getLanguage(condo);
  const texts = labels[language] || labels.en;
  let svg;
  if (data.qr !== 'none') {
    const qr = QRCode(0, 'M');
    // No access token or personal invitation in a publicly displayed QR code.
    qr.addData(data.qr === 'email' ? 'mailto:' + data.email : config.websiteRoot + '/condominium/' + condo._id + '/dashboard');
    qr.make();
    svg = qr.createSvgTag({ scalable: true });
  }
  const html = render({ data, name: condo.name, texts, language, svg });
  const documents = container.get('document');
  const content = await documents.renderPDF(html, { poster: data.format });
  if ((await PDFDocument.load(content)).getPageCount() !== 1) {
    throw new RuleError('poster_length', 'Shorten the poster to fit a single page.');
  }
  if (!archive) return { filetype: 'pdf', volatile: true, content };
  const file = await documents.writeFile(condo._id, content);
  try {
    const doc = await documents.create(condo._id, file, {
      name: data.title + ' · ' + getToday().toISOString().slice(0, 10), category: 'misc', filetype: 'pdf',
      ...(body.share === true ? {} : { forusers: [] })
    });
    return { document: doc._id };
  } catch (error) {
    await documents.removeFile(condo._id, file);
    throw error;
  }
}
