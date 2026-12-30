import db, { id } from '../db/connection.js';
import config from '../config.js';
import * as documents from '../db/documents.js';

import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import { InvalidRequestError } from './errors.js';
import { prepareFile } from './files.js';

function metadata(tags, effective) {
  const values = {};
  if (tags !== undefined) {
    if (typeof tags === 'string') {
      try { tags = JSON.parse(tags); } catch { throw new InvalidRequestError('Invalid tags.'); }
    }
    if (!Array.isArray(tags) || tags.length > 20 || tags.some(tag => typeof tag !== 'string' || !tag.trim() || tag.length > 60)) {
      throw new InvalidRequestError('Invalid tags.');
    }
    values.tags = [...new Map(tags.map(tag => [tag.trim().toLowerCase(), tag.trim()])).values()];
  }
  if (effective !== undefined) {
    if (effective !== null && (typeof effective !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(effective) ||
      !Number.isFinite(Date.parse(effective)) || new Date(effective).toISOString().slice(0, 10) !== effective)) {
      throw new InvalidRequestError('Invalid effective date.');
    }
    values.effective = effective;
  }
  return values;
}

function getUploadDirectory(condoid) {
  const dir = path.join(config.upload.directory, condoid.toString());
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function newDocument(filetype = 'pdf') {
  return { _id: id(), filetype };
}

const BROWSER_IDLE = 30000;
let browser;
let opened = 0;
let closing;

/** The browser is slow to start: the documents created one after the other share it, each one with its own session. */
async function openBrowser() {
  clearTimeout(closing);
  opened++;
  try {
    if (!browser) {
      const starting = puppeteer.launch({ headless: true, args: config.browserArguments, handleSIGTERM: false, handleSIGHUP: false });
      browser = starting;
      const forget = () => {
        if (browser === starting) {
          browser = undefined;
        }
      };
      starting.then((started) => started.on('disconnected', forget), forget);
    }
    return await (await browser).createBrowserContext();
  } catch (error) {
    opened--;
    throw error;
  }
}

/** Stop the shared browser. The jobs do it at their end, otherwise they would wait for it. */
export async function stopBrowser() {
  clearTimeout(closing);
  const last = browser;
  browser = undefined;
  await (await last)?.close();
}

async function closeBrowser(context) {
  await context.close().catch(() => {});
  if (--opened === 0) {
    closing = setTimeout(stopBrowser, BROWSER_IDLE);
  }
}

export default class DocumentService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** `readers` are the identifiers of the users who can open it with the managers, or everybody without it. */
  async getReaders(condo, readers) {
    if (readers === undefined || readers === null || readers === '') {
      return undefined;
    }
    const list = typeof readers === 'string' ? JSON.parse(readers) : readers;
    const known = (await this.container.get('condominium').getCurrentOwners(condo._id, true, false)).map(({ owner }) => owner);
    if (!Array.isArray(list) || list.some((user) => !known.includes(String(user)))) {
      throw new InvalidRequestError('Unknown reader.');
    }
    return [...new Set(list.map(String))].map((user) => id(user));
  }

  /** The people who can be chosen as readers. */
  async getMembers(condo) {
    const owners = new Set((await this.container.get('condominium').getCurrentOwners(condo._id, true, false)).map(({ owner }) => owner));
    const list = await Promise.all([...owners].map(async (user) => ({ _id: user, contact: (await this.container.get('user').getById(id(user)))?.contact })));
    return list.filter(({ contact }) => contact).map(({ _id, contact }) => ({ _id, name: contact.firstname + ' ' + contact.lastname })).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** A file chosen by a manager. */
  async upload(condo, content, { name, category, readers, tags, effective }) {
    const fields = metadata(tags, effective);
    if (!content) {
      throw new InvalidRequestError('A file is required.');
    }
    const forusers = await this.getReaders(condo, readers);
    const file = await prepareFile(content);
    const _id = await this.writeFile(condo._id, file.content, file.filetype);
    try {
      return await this.create(condo._id, _id, { name, category, ...fields, filetype: file.filetype, uploaded: true, ...(forusers && { forusers }) });
    } catch (error) {
      await this.removeFile(condo._id, _id, file.filetype);
      throw error;
    }
  }

  /** Only for the files that the managers added: the other ones can contain what is not for everybody. */
  async update(condo, docid, { name, category, readers, tags, effective }) {
    const forusers = await this.getReaders(condo, readers);
    return documents.update(condo._id, id(docid.toString()), { name, category, ...metadata(tags, effective) }, forusers);
  }

  getAll(condoid, reader) {
    return documents.getAll(id(condoid.toString()), reader);
  }

  getCategories(condoid) {
    return Promise.resolve(config.upload.categories);
  }

  create(condoid, docid, doc, link) {
    doc.condo = id(condoid.toString());
    this.logger.info('Creating new document for condominium #' + condoid);
    // Commit the document and its source reference together before notifying readers.
    const save = link ? db.transaction(async () => {
      await link();
      return documents.create(docid, { ...doc });
    }) : documents.create(docid, doc);
    return save.then(async (ndoc) => {
      const notif = {
        title: 'notif.newdoc',
        description: 'notif.newdoc_descr',
        condo: condoid,
        icon: 'file-document-multiple',
        category: 'document',
        label: doc.name,
        route: '/condominium/' + condoid + '/document/' + ndoc._id // TODO: change this to something more generic to work on all clients
      };
      const notifications = this.container.get('notification');
      try {
        if (doc.forusers) {
          await notifications.pushNotificationToUsers(doc.forusers, notif);
        } else {
          await notifications.pushNotificationToAllUsers(notif);
        }
      } catch (error) {
        this.logger.error(error);
      }
      return ndoc;
    });
  }

  getById(condoid, docid, reader) {
    return documents.getById(id(condoid.toString()), id(docid.toString()), reader);
  }

  getPath({ condo, _id, filetype }) {
    return path.join(config.upload.directory, condo.toString(), _id.toString() + '.' + filetype);
  }

  downloadById(condoid, docid, reader) {
    return documents.getById(id(condoid.toString()), id(docid.toString()), reader).then(async (doc) => {
      if (doc == null) return null;
      return { content: await fs.promises.readFile(this.getPath(doc)), filetype: doc.filetype };
    });
  }

  async remove(condoid, docid) {
    await this.container.get('mail').checkDocument(condoid, docid);
    await this.container.get('signature').checkDocument(condoid, docid);
    this.logger.info('Removing document #' + docid);
    const doc = await documents.getById(id(condoid.toString()), id(docid.toString()), { manager: true });
    const removal = await documents.removeById(id(condoid.toString()), id(docid.toString()));
    for (const name of ['fundraising', 'assembly', 'rental', 'leaseletter', 'einvoice', 'invoice', 'late', 'letter', 'supplier', 'logbook']) {
      await this.container.get(name).forgetDocument(condoid, docid);
    }
    if (doc) {
      await this.removeFile(condoid, docid, doc.filetype);
    }
    return removal;
  }

  getPDFUrl(urlkey, parameters) {
    if (!config.frontend.pdf[urlkey]) {
      throw new Error('Cannot found frendend url for PDF key `' + urlkey + '`.');
    }

    let url = config.pdfRoot + config.frontend.pdf[urlkey];
    Object.keys(parameters).forEach(key => {
      url = url.replace(':' + key, encodeURIComponent(parameters[key].toString()));
    });

    return url;
  }

  /** Create a PDF from a complete page, which neither runs nor loads anything. */
  async renderPDF(html, { poster } = {}) {
    const context = await openBrowser();
    try {
      const page = await context.newPage();
      await page.setJavaScriptEnabled(false);
      await page.setContent(html);
      if (poster) {
        const margin = poster === 'A3' ? '21mm' : '15mm';
        await page.evaluate(large => {
          const main = document.querySelector('main');
          if (main.getBoundingClientRect().height > 265 * 96 / 25.4) main.classList.add('compact');
          if (large) document.body.style.zoom = '1.41';
        }, poster === 'A3');
        return Buffer.from(await page.pdf({ format: poster, printBackground: true, margin: { top: margin, right: margin, bottom: margin, left: margin } }));
      }
      return Buffer.from(await page.pdf({ format: 'A4', margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' } }));
    } finally {
      await closeBrowser(context);
    }
  }

  /** Files of a condominium which are not in its documents. */
  async writeFile(condoid, content, filetype = 'pdf') {
    const file = newDocument(filetype);
    getUploadDirectory(condoid);
    await fs.promises.writeFile(this.getPath({ condo: condoid, ...file }), content);
    return file._id;
  }

  /** The signed version of a document takes its place, at once: it is never read half written. */
  async replaceFile(condoid, docid, content) {
    const file = this.getPath({ condo: condoid, _id: docid, filetype: 'pdf' });
    const temporary = file + '.' + randomUUID() + '.new';
    try {
      await fs.promises.writeFile(temporary, content);
      await fs.promises.rename(temporary, file);
    } finally {
      await fs.promises.rm(temporary, { force: true });
    }
    await documents.setSigned(condoid, docid);
  }

  readFile(condoid, fileid, filetype = 'pdf') {
    return fs.promises.readFile(this.getPath({ condo: condoid, _id: fileid, filetype }));
  }

  removeFile(condoid, fileid, filetype = 'pdf') {
    return fs.promises.rm(this.getPath({ condo: condoid, _id: fileid, filetype }), { force: true });
  }

  removeAllFiles(condoid) {
    return fs.promises.rm(path.join(config.upload.directory, id(condoid.toString()).toString()), { recursive: true, force: true });
  }

  /** The selector is the one of an element which only exists once the page is complete. */
  async printPage(urlkey, parameters, user, selector = undefined) {
    const url = this.getPDFUrl(urlkey, parameters);
    this.logger.info('Generating PDF from url `' + url + '`');
    const context = await openBrowser();
    try {
      const page = await context.newPage();
      // The page loads its data from the API, on behalf of the given user
      const session = this.container.get('authentication').createInternalSession(user);
      await page.evaluateOnNewDocument((origin, value, language) => {
        if (window.location.origin === origin) {
          window.localStorage.setItem('user', value);
          if (language) {
            window.localStorage.setItem('lang', language);
          }
        }
      }, new URL(url).origin, JSON.stringify(session), user.language);
      await page.goto(url, { waitUntil: 'networkidle0' });
      if (selector) {
        await page.waitForSelector(selector);
      }
      return Buffer.from(await page.pdf({
        format: 'A4', margin: { top: '10mm', bottom: '16mm', left: '10mm', right: '10mm' }, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
        footerTemplate: '<div style="width: 100%; padding: 0 10mm; display: flex; justify-content: space-between; font: 8px Arial, sans-serif; color: #777;"><span>Syncoop - www.syncoop.org</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>'
      }));
    } finally {
      await closeBrowser(context);
    }
  }

  /** The file is kept, and still has to be added to the documents. */
  async generatePDF(condoid, urlkey, parameters, user, selector = undefined) {
    return { _id: await this.writeFile(condoid, await this.printPage(urlkey, parameters, user, selector)), filetype: 'pdf' };
  }

  /** Print a page of the application, whose element has the name of the page, for everybody. */
  async generateDocument(condoid, urlkey, parameters, user, { name, category }) {
    const { _id, filetype } = await this.generatePDF(condoid, urlkey, parameters, user, '#' + urlkey);
    await this.create(condoid, _id, { name, filetype, category });
    return { document: _id };
  }
}
