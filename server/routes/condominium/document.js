module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const documents = container.get('document');

  app.get('/condominium/:condoid/documents', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    // TODO: add filters support like req.query.year, req.query.category etc...
    documents.getAll(req.params.condoid, req.user._id).then(async (docs) => {
      res.json(docs);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/documents/categories', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    documents.getCategories(req.params.condoid).then((categories) => {
      res.json(categories);
    });
  });

  app.post('/condominium/:condoid/documents/upload', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), documents.docupload.single('file'), (req, res) => {
    delete req.body.file;
    req.body.filetype = req.doc.filetype;
    documents.create(req.params.condoid, req.doc._id, req.body).then(async (doc) => {
      res.json(doc);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/documents/:docid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    documents.getById(req.params.condoid, req.params.docid).then(async (doc) => {
      if (doc == null) return res.sendStatus(404);
      res.contentType('application/pdf');
      res.end(doc, 'binary');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/documents/:docid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    documents.remove(req.params.condoid, req.params.docid).then((removal) => {
      res.json(removal);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
