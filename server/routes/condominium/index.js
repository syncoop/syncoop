module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');

  const track = function (req, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'condominium',
      objectid: req.params.condoid
    });
  }

  app.get('/condominium/:condoid/properties', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    if (req.query.withRefs) {
      condominiums.getCondoExtendedInfo(req.condo, req.user._id).then(() => {
        res.json(req.condo);
      });
    } else {
      res.json(req.condo);
    }
  });

  app.get('/condominium/list', authService.authenticateAccessToken, (req, res) => {
    condominiums.getAll(req.user._id).then((condos) => {
      res.json(condos);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/properties', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    // TODO: allow permissions change
    // req.body.users = req.condo.users;
    condominiums.update(req.params.condoid, req.body).then((condo) => {
      res.json(condo);
      track(req, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    condominiums.remove(req.params.condoid).then((removal) => {
      res.json(removal);
      track(req, 'removed');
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
  require('./meeting')(app, container);
  require('./accounting')(app, container);
  require('./expense')(app, container);
  require('./budget')(app, container);
  require('./fundraising')(app, container);
}
