import { id } from '../../db/connection.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const documents = container.get('document');

  const track = function (req, doc, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'document',
      objectid: doc
    });
  }

  const getReader = async function (req) {
    const permissions = await condominiums.getCondoPermissionsForUser(req.condo, req.user._id);
    return { userid: id(req.user._id.toString()), manager: permissions.includes('write') || permissions.includes('audit') };
  }

  app.get('/condominium/:condoid/document', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    // TODO: add filters support like req.query.year, req.query.category etc...
    getReader(req).then((reader) => documents.getAll(req.params.condoid, reader)).then(async (docs) => {
      res.json(docs);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/document/categories', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    documents.getCategories(req.params.condoid).then((categories) => {
      res.json(categories);
    });
  });

  app.post('/condominium/:condoid/document/upload', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), documents.docupload.single('file'), (req, res) => {
    delete req.body.file;
    req.body.filetype = req.doc.filetype;
    documents.create(req.params.condoid, req.doc._id, req.body).then((doc) => {
      res.json(doc);
      track(req, doc._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/document/:docid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    getReader(req).then((reader) => documents.getById(req.params.condoid, req.params.docid, reader)).then((doc) => {
      if (doc == null) return res.sendStatus(404);
      res.json(doc);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/document/:docid/download', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    getReader(req).then((reader) => documents.downloadById(req.params.condoid, req.params.docid, reader)).then((doc) => {
      if (doc == null) return res.sendStatus(404);
      res.contentType('application/pdf');
      res.end(doc, 'binary');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/document/:docid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    documents.remove(req.params.condoid, req.params.docid).then((removal) => {
      res.json(removal);
      track(req, req.params.docid, 'deleted');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
