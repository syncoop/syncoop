const monk = require('monk');
const config = require('../config.js');
const documents = require('../db/documents');

const multer  = require('multer');
const path = require('path');
const fs = require('fs');

var docstorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const dir = path.join(config.upload.directory, req.condo._id.toString());
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir);
    }
    cb(null, dir);
  },
  filename: function (req, file, cb) {
    const allowedTypes = ['application/pdf'];
    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error("Incorrect file."), false);
    }
    req.doc = {
      _id: monk.id(),
      filetype: 'pdf'
    }
    cb(null, req.doc._id + '.' + req.doc.filetype);
  }
});

export default class DocumentService {
  constructor(container) {
    this.container = container;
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
    return documents.create(monk.id(condoid.toString()), req.doc._id, doc);
  }

  getById(condoid, docid) {
    return documents.getById(monk.id(condoid.toString()), monk.id(docid.toString())).then(async (doc) => {
      if (doc == null) return null;
      return fs.readFileSync(path.join(config.upload.directory, doc.condo.toString(), doc._id.toString() + '.' + doc.filetype), 'binary');
    });
  }
}
