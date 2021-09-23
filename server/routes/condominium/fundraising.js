module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const fundraisings = container.get('fundraising');

  const track = function (req, fundraising, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'fundraising',
      objectid: fundraising
    });
  }

  app.get('/condominium/:condoid/fundraisings', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    fundraisings.getAll(req.params.condoid, req.query.type).then(async (fundraisings) => {
      res.json(fundraisings);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/fundraising', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    fundraisings.createFundraising(req.params.condoid, req.body).then((fundraising) => {
      res.json(fundraising);
      track(req, fundraising._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/fundraising/:fundraisingid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    fundraisings.getFundraising(req.params.condoid, req.params.fundraisingid).then(async (fundraising) => {
      if (fundraising == null) return res.sendStatus(404);
      res.json(fundraising);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/condominium/:condoid/fundraising/:fundraisingid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    fundraisings.updateFundraising(req.params.condoid, req.params.fundraisingid, req.body).then((fundraising) => {
      res.json(fundraising);
      track(req, req.params.fundraisingid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/condominium/:condoid/fundraising/:fundraisingid/state', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    fundraisings.updateFundraisingState(req.params.condoid, req.params.fundraisingid, req.body.state).then((state) => {
      res.json(state);
      track(req, req.params.fundraisingid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/fundraising/:fundraisingid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    fundraisings.removeFundraising(req.params.condoid, req.params.fundraisingid).then((removal) => {
      res.json(removal);
      track(req, req.params.fundraisingid, 'removed');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
