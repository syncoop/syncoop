module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const messages = container.get('message');

  app.get('/condominium/:condoid/message', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    // TODO: add filters support like req.query.year, pagination, etc...
    messages.getAll(req.params.condoid, req.user._id, req.query.withRefs).then(async (msgs) => {
      res.json(msgs);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/message/:thread', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    // TODO: add filters support like req.query.year, pagination, etc...
    messages.getAll(req.params.condoid, req.user._id, req.query.withRefs, req.params.thread).then(async (msgs) => {
      res.json(msgs);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/message/:userid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    messages.sendMessage(req.params.condoid, req.user._id, req.body, req.params.userid).then((message) => {
      res.json(message);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/message', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    messages.sendMessage(req.params.condoid, req.user._id, req.body).then((message) => {
      res.json(message);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/message/:msgid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    messages.remove(req.user._id, req.params.msgid).then((removal) => {
      res.json(removal);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
