import { fileURLToPath } from 'node:url';
import pug from 'pug';
import { letters, templates } from '../db/management.js';
import * as sci from '../db/sci.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { models } from './letter/models.js';
import { getPlaces } from './places.js';
import { formatDay, getToday } from './scirules.js';
import { getTexts } from './texts.js';

const render = pug.compileFile(fileURLToPath(new URL('../emails/letter.pug', import.meta.url)));
const MAX_PEOPLE = 200;
const isSame = (a, b) => String(a) === String(b);

/** Letters to the co-owners, associates or tenants, written from a template. Each one is a document, then sent like the other ones. */
export default class LetterService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getLanguage(condo) {
    return this.container.get('hoa').getLanguage(condo);
  }

  async getOptions(condo) {
    const people = (await this.container.get('mail').getPeople(condo)).filter(({ ended }) => !ended).map(({ key, name, group, address }) => ({ key, name, group, address: !!address }));
    return { people, models: models[await this.getLanguage(condo)], templates: await templates.getAll(condo._id, {}, { name: 1 }) };
  }

  /** The words between braces, in both languages. */
  async getValues(condo, person) {
    const places = await getPlaces(this.container, condo);
    const language = await this.getLanguage(condo);
    const texts = getTexts({ language });
    let own = [];
    if (person.lease) {
      const lease = await sci.leases.getById(condo._id, person.lease);
      own = places.filter(({ _id }) => isSame(_id, lease?.property)).map(({ label }) => '« ' + label + ' »');
    } else if (condo.type !== 'sci') {
      const { participants } = await this.container.get('assembly').buildParticipants(condo._id, condo.region);
      const estates = participants.find(({ owner }) => isSame(owner, person.owner))?.estates || [];
      own = places.filter(({ _id }) => estates.some((estate) => isSame(estate, _id))).map(({ num }) => num);
      own = own.length > 0 ? [texts[own.length > 1 ? 'letter_estates' : 'letter_estate'] + ' ' + own.join(', ')] : [];
    }
    const place = own.join(', ') || condo.name;
    const date = formatDay(getToday(), language);
    return { nom: person.name, name: person.name, entite: condo.name, entity: condo.name, lieu: place, place, date };
  }

  fill(text, values) {
    return String(text).replace(/\{(\w+)\}/g, (found, key) => values[key.toLowerCase()] ?? found);
  }

  /** One document for each person. */
  async create(condo, { subject, text, people: keys }, preview = false) {
    if (!String(subject ?? '').trim() || !String(text ?? '').trim() || String(subject).length > 200 || String(text).length > 10000) {
      throw new InvalidRequestError('The subject and the text are required.');
    }
    const chosen = (await this.container.get('mail').getPeople(condo)).filter(({ key }) => Array.isArray(keys) && keys.includes(key));
    if (chosen.length === 0 || chosen.length > MAX_PEOPLE) {
      throw new RuleError('mail_recipients', 'Choose the recipients.');
    }
    const documents = [];
    for (const person of chosen) {
      const values = await this.getValues(condo, person);
      const result = await this.write(condo, person, { subject: this.fill(subject, values), paragraphs: [this.fill(text, values)] }, preview);
      if (preview) return result;
      documents.push(result.document);
    }
    return { documents };
  }

  /** The amounts are given one by one: the notice of a co-owner must say precisely what is claimed. */
  async createNotice(condo, person, { num, lines, total }) {
    const texts = getTexts({ language: await this.getLanguage(condo) });
    const french = condo.region === 'fr';
    return this.write(condo, person, {
      kind: 'formalnotice', subject: texts.formalnotice, mention: texts.formalnotice_registered, lines, total,
      paragraphs: [texts.formalnotice_intro + ' ' + num + ' :'],
      ending: [texts[french ? 'formalnotice_claim_fr' : 'formalnotice_claim'], ...(french ? [texts.formalnotice_law_fr] : []), texts.formalnotice_help]
    });
  }

  async write(condo, person, { kind = 'other', subject, ...values }, preview = false) {
    const language = await this.getLanguage(condo);
    const texts = getTexts({ language });
    const sender = await this.container.get('mail').getSender(condo);
    const documents = this.container.get('document');
    const content = await documents.renderPDF(render({
      ...values, subject, language, sender, person, entity: condo.name, t: (key) => texts[key], date: formatDay(getToday(), language), day: (date) => formatDay(date, language),
      money: (amount) => amount.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { style: 'currency', currency: 'EUR' })
    }));
    if (preview) return { filetype: 'pdf', volatile: true, content };
    const file = await documents.writeFile(condo._id, content);
    try {
      const document = await documents.create(condo._id, file, { name: subject + ' - ' + person.name, filetype: 'pdf', category: 'letters', forusers: [] });
      await letters.create({ condo: condo._id, key: person.key, kind, document: document._id });
      return { document: document._id };
    } catch (error) {
      await documents.removeFile(condo._id, file);
      throw error;
    }
  }

  async getByDocument(condoid, document) {
    return (await letters.getAll(condoid, { document }))[0];
  }

  forgetDocument(condoid, docid) {
    return letters.collection.remove({ condo: sci.toId(condoid), document: sci.toId(docid) });
  }
}
