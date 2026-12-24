import { id } from '../db/connection.js';
import config from '../config.js';
import * as documents from '../db/documents.js';

import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import puppeteer from 'puppeteer';

function getUploadDirectory(condoid) {
  const dir = path.join(config.upload.directory, condoid.toString());
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function newDocument() {
  return {
    _id: id(),
    filetype: 'pdf'
  };
}

var docstorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const dir = getUploadDirectory(req.condo._id);
    cb(null, dir);
  },
  filename: function (req, file, cb) {
    const allowedTypes = ['application/pdf'];
    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error("Incorrect file."), false);
    }
    req.doc = newDocument();
    cb(null, req.doc._id + '.' + req.doc.filetype);
  }
});

export default class DocumentService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.docupload = multer({
      storage: docstorage,
      limits: {
        fieldSize: config.upload.maxbytes
      }
    });
  }

  getAll(condoid, reader) {
    return documents.getAll(id(condoid.toString()), reader);
  }

  getCategories(condoid) {
    return Promise.resolve(config.upload.categories);
  }

  create(condoid, docid, doc) {
    doc.condo = id(condoid.toString());
    this.logger.info('Creating new document for condominium #' + condoid);
    return documents.create(docid, doc).then(async (ndoc) => {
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

  downloadById(condoid, docid, reader) {
    return documents.getById(id(condoid.toString()), id(docid.toString()), reader).then(async (doc) => {
      if (doc == null) return null;
      return fs.readFileSync(path.join(config.upload.directory, doc.condo.toString(), doc._id.toString() + '.' + doc.filetype), 'binary');
    });
  }

  async remove(condoid, docid) {
    this.logger.info('Removing document #' + docid);
    const removal = await documents.removeById(id(condoid.toString()), id(docid.toString()));
    await this.container.get('fundraising').forgetDocument(condoid, docid);
    await this.container.get('assembly').forgetDocument(condoid, docid);
    await this.container.get('rental').forgetDocument(condoid, docid);
    return removal;
  }

  getPDFUrl(urlkey, parameters) {
    if (!config.frontend.pdf[urlkey]) {
      throw new Error('Cannot found frendend url for PDF key `' + urlkey + '`.');
    }

    let url = config.websiteRoot + config.frontend.pdf[urlkey];
    Object.keys(parameters).forEach(key => {
      url = url.replace(':' + key, encodeURIComponent(parameters[key].toString()));
    });

    return url;
  }

  /** The selector is the one of an element which only exists once the page is complete. */
  async generatePDF(condoid, urlkey, parameters, user, selector = undefined) {
    const url = this.getPDFUrl(urlkey, parameters);
    this.logger.info('Generating PDF from url `' + url + '`');
    const browser = await puppeteer.launch({ headless: true });
    try {
      const page = await browser.newPage();
      // The page loads its data from the API, on behalf of the given user
      const session = this.container.get('authentication').createSession(user);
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
      const doc = newDocument();
      const pdfpath = path.join(getUploadDirectory(condoid), doc._id.toString() + '.pdf')
      await page.pdf({ path: pdfpath, format: 'A4', margin: { top: '10mm', bottom: '10mm' } });
      return doc;
    } finally {
      await browser.close();
    }
  }
}
