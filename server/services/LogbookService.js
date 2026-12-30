import { fileURLToPath } from 'node:url';
import pug from 'pug';
import { LOG_TYPES, contracts, logentries, matters, suppliers } from '../db/management.js';
import * as sci from '../db/sci.js';
import { checkReferences, getPlaces } from './places.js';
import { addDays, formatDay, getToday } from './scirules.js';
import { getContractDates } from './SupplierService.js';
import { getTexts } from './texts.js';

const render = pug.compileFile(fileURLToPath(new URL('../emails/logbook.pug', import.meta.url)));
const ALERT_DAYS = 60;
const isSame = (a, b) => String(a) === String(b);

/**
 * Maintenance log. For a French condominium its content is the one of the decree of May 30th, 2001: syndic, insurances, works, maintenance
 * contracts and multi-year plan. An SCI uses it for its properties, with their diagnostics.
 */
export default class LogbookService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async getAll(condo) {
    const list = await suppliers.getAll(condo._id);
    const find = (supplier) => list.find(({ _id }) => isSame(_id, supplier))?.name;
    const running = (await contracts.getAll(condo._id, {}, { label: 1 })).map((contract) => ({ ...contract, ...getContractDates(contract) })).filter(({ over }) => !over);
    return {
      entries: (await logentries.getAll(condo._id, {}, { date: -1, _id: -1 })).map((entry) => ({ ...entry, company: find(entry.supplier) || entry.company })),
      contracts: running.map(({ _id, type, label, reference, supplier, startdate, end, cancelbefore }) => ({ _id, type, label, reference, startdate, end, cancelbefore, company: find(supplier) })),
      matters: (await matters.getAll(condo._id, { type: { $in: ['works', 'claim'] }, state: { $nin: ['done', 'refused'] } }, { num: -1 })).map(({ _id, num, title, state, type }) => ({ _id, num, title, state, type }))
    };
  }

  async save(condo, values, entryid = undefined) {
    await checkReferences(this.container, condo, values, { supplier: suppliers });
    const previous = entryid && await logentries.getById(condo._id, sci.toId(entryid));
    if (entryid && !previous) {
      return null;
    }
    const { matter, planned, assembly, agendaitem, budget } = previous || {};
    const entry = { ...values, matter, planned, assembly, agendaitem, budget, condo: condo._id };
    return previous ? logentries.update(condo._id, previous._id, entry) : logentries.create(entry);
  }

  remove(condo, entryid) {
    return logentries.remove(condo._id, { _id: sci.toId(entryid) });
  }

  /** The planned works are done: they become a line of the past ones. */
  async complete(condo, entryid, { date, cost }) {
    const entry = await logentries.getById(condo._id, sci.toId(entryid));
    return entry?.type === 'planned' ? logentries.update(condo._id, entry._id, { ...entry, type: 'works', planned: entry.date, date: date || getToday(), cost: cost ?? entry.cost }) : null;
  }

  async getPlaceNames(condo, texts) {
    return new Map((await getPlaces(this.container, condo)).map(({ _id, num, label }) => [String(_id), label || texts.estate + ' ' + num]));
  }

  async writeDocument(condo, html, name) {
    const documents = this.container.get('document');
    const file = await documents.writeFile(condo._id, await documents.renderPDF(html));
    try {
      return { document: (await documents.create(condo._id, file, { name, filetype: 'pdf', category: 'maintenance' }))._id };
    } catch (error) {
      await documents.removeFile(condo._id, file);
      throw error;
    }
  }

  /** The book as a document, seen by everybody: each co-owner can read it. */
  async createDocument(condo) {
    const { html, name } = await this.getDocument(condo);
    return this.writeDocument(condo, html, name);
  }

  async getDocument(condo) {
    const language = await this.container.get('hoa').getLanguage(condo);
    const texts = getTexts({ language });
    const { entries, contracts: running } = await this.getAll(condo);
    const places = await this.getPlaceNames(condo, texts);
    const buildings = condo.type === 'sci' ? [] : await this.container.get('condominium').getAllEstatesets(condo._id);
    const today = getToday();
    const html = render({
      language, condo, buildings, sender: await this.container.get('mail').getSender(condo), contracts: running, sections: LOG_TYPES.map((type) => ({ type, entries: entries.filter((entry) => entry.type === type) })), places,
      t: (key) => texts[key], date: formatDay(today, language), day: (date) => (date ? formatDay(date, language) : ''),
      money: (amount) => (amount === undefined ? '' : amount.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { style: 'currency', currency: 'EUR' }))
    });
    return { html, name: texts.logbook + ' ' + today.toISOString().slice(0, 10) };
  }

  /** What is not valid anymore, unless there is a newer one with the same name, and the works planned for now. */
  async getDates(condo) {
    const entries = await logentries.getAll(condo._id, {}, { date: 1 });
    const isReplaced = ({ type, title, date, target }) => entries.some((other) => other.type === type && other.title.toLowerCase() === title.toLowerCase() && isSame(other.target, target) && other.date > date);
    return [
      ...entries.filter(({ until, type }) => until && type !== 'planned').filter((entry) => !isReplaced(entry)).map(({ _id, title, until }) => ({ type: 'log_expired', target: _id, label: title, date: until })),
      ...entries.filter(({ type }) => type === 'planned').map(({ _id, title, date }) => ({ type: 'log_planned', target: _id, label: title, date }))
    ];
  }

  async getSuggestions(condo) {
    return (await this.getDates(condo)).filter(({ date }) => date <= addDays(getToday(), ALERT_DAYS));
  }

  forgetDocument(condoid, docid) {
    return logentries.collection.updateAll({ condo: sci.toId(condoid), document: sci.toId(docid) }, { $unset: { document: '' } });
  }
}
