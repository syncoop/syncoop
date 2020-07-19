module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const estatesets = container.get('estateset');

  const track = function (req, estateset, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'estateset',
      objectid: estateset
    });
  }

  app.get('/condominium/:condoid/estatesets', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    condominiums.getAllEstatesets(req.params.condoid).then(async (estatesets) => {
      res.json(estatesets);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/estateset', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estatesets.create(req.params.condoid, req.body).then((estateset) => {
      res.json(estateset);
      track(req, estateset._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/estateset/:estatesetid/estates', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    estatesets.getAllEstates(req.params.condoid, req.params.estatesetid).then((estates) => {
      res.json(estates);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/estateset/:estatesetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    estatesets.getById(req.params.condoid, req.params.estatesetid).then((estateset) => {
      if (estateset == null) return res.sendStatus(404);
      res.json(estateset);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/estateset/:estatesetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estatesets.update(req.params.condoid, req.params.estatesetid, req.body).then((estateset) => {
      res.json(estateset);
      track(req, req.params.estatesetid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/estateset/:estatesetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estatesets.remove(req.params.condoid, req.params.estatesetid).then((removal) => {
      res.json(removal);
      track(req, req.params.estatesetid, 'removed');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
