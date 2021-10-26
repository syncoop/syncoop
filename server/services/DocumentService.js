const monk = require('monk');
const config = require('../config.js');
const documents = require('../db/documents');

const multer  = require('multer');
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer');

function getUploadDirectory(condoid) {
  const dir = path.join(config.upload.directory, condoid.toString());
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir);
  }
}

function newDocument() {
  return {
    _id: monk.id(),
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

  getAll(condoid, userid) {
    return documents.getAll(monk.id(condoid.toString()), monk.id(userid.toString()));
  }

  getCategories(condoid) {
    return Promise.resolve(config.upload.categories);
  }

  create(condoid, docid, doc) {
    doc.condo = monk.id(condoid.toString());
    this.logger.info('Creating new document for condominium #' + condoid);
    return documents.create(docid, doc).then((ndoc) => {
      this.container.get('notification').pushNotificationToAllUsers({
        title: 'notif.newdoc',
        description: 'notif.newdoc_descr',
        condo: condoid,
        icon: 'file-document-multiple',
        category: 'document',
        label: doc.name,
        route: '/condominium/' + condoid + '/document/' + ndoc._id // TODO: change this to something more generic to work on all clients
      });
      return ndoc;
    });
  }

  getById(condoid, docid) {
    return documents.getById(monk.id(condoid.toString()), monk.id(docid.toString()));
  }

  downloadById(condoid, docid) {
    return documents.getById(monk.id(condoid.toString()), monk.id(docid.toString())).then(async (doc) => {
      if (doc == null) return null;
      return fs.readFileSync(path.join(config.upload.directory, doc.condo.toString(), doc._id.toString() + '.' + doc.filetype), 'binary');
    });
  }

  remove(condoid, docid) {
    this.logger.info('Removing document #' + docid);
    return documents.removeById(monk.id(condoid.toString()), monk.id(docid.toString()));
  }

  getPDFUrl(urlkey, parameters) {
    if (!config.frontend.pdf[urlkey]) {
      throw new Error('Cannot found frendend url for PDF key `' + urlkey + '`.');
    }

    let url = process.env.WEBSITE_ROOT + config.frontend.pdf[urlkey];
    Object.keys(parameters).forEach(key => {
      url.replace(':' + key, paremeters[key]);
    });

    return url;
  }

  async generatePDF(condoid, urlkey, parameters) {
    const url = this.getPDFUrl(urlkey, parameters);
    this.logger.info('Generating PDF from url `' + url + '`');
    const browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'networkidle0' });
    const doc = newDocument();
    const pdfpath = path.join(getUploadDirectory(condoid), doc._id.toString() + '.pdf')
    await page.pdf({ path: pdfpath, format: 'A4' });

    await browser.close();
    return doc;
  }
}
