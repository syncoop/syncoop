module.exports = function(app, container) {
  const authService = container.get('authentication');
  const hoas = container.get('hoa');

  const trackHOA = function (req, hoa, action) {
    container.get('track').create({
      user: req.user._id,
      action: action,
      objecttype: 'hoa',
      objectid: hoa
    });
  }

  const trackCondo = function (req, condo, action) {
    container.get('track').create({
      user: req.user._id,
      condo: condo,
      action: action,
      objecttype: 'condominium',
      objectid: condo
    });
  }

  app.get('/hoa/list', authService.authenticateAccessToken, (req, res) => {
    hoas.getAllByUser(req.user._id).then((hoas) => {
      res.json(hoas);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/hoa', authService.authenticateAccessToken, (req, res) => {
    hoas.create(req.user._id, req.body).then(async (hoa) => {
      res.json(hoa);
      trackHOA(req, hoa._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/hoa/:hoaid', authService.authenticateAccessToken, (req, res) => {
    hoas.getById(req.params.hoaid).then((hoa) => {
      res.json(hoa);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/hoa/:hoaid/properties', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'read'), (req, res) => {
    res.json(req.hoa);
  });

  app.post('/hoa/:hoaid/properties', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.update(req.params.hoaid, req.body).then((hoa) => {
      res.json(hoa);
      trackHOA(req, req.params.hoaid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/hoa/:hoaid/condominium', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.createCondominium(req.params.hoaid, req.body).then(async (condo) => {
      res.json(condo);
      trackCondo(req, condo._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/hoa/:hoaid/condominiums', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'read'), (req, res) => {
    hoas.getAllCondominiums(req.params.hoaid).then((condominiums) => {
      res.json(condominiums);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
