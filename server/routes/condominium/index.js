module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');

  app.get('/condominium/:condoid/properties', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    res.json(req.condo);
  });

  app.post('/condominium/:condoid/properties', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    // TODO: allow permissions change
    req.body.users = req.hoa.users;
    condominiums.update(req.params.condoid, req.body).then((condo) => {
      res.json(condo);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    condominiums.remove(req.params.condoid).then((removal) => {
      res.json(removal);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  require('./estateset')(app, container);
  require('./estate')(app, container);
  require('./document')(app, container);
  require('./user')(app, container);
  require('./message')(app, container);
}
