import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const estates = container.get('estate');

  const track = function (req, estate, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'estate',
      objectid: estate
    });
  }

  app.get('/condominium/:condoid/estates', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    condominiums.getAllEstates(req.params.condoid).then(async (estates) => {
      res.json(estates);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/condominium/:condoid/estates/shares', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estates.updateShares(req.params.condoid, req.body.estates).then((result) => {
      res.json(result);
      req.body.estates.forEach((estate) => track(req, estate._id, 'updated'));
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/estate', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estates.create(req.params.condoid, req.body, req.condo.region).then((estate) => {
      res.json(estate);
      track(req, estate._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/estate/:estateid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    estates.getById(req.params.condoid, req.params.estateid, req.query.withRefs).then(async (estate) => {
      if (estate == null) return res.sendStatus(404);
      res.json(estate);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/estate/:estateid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estates.update(req.params.condoid, req.params.estateid, req.body).then((estate) => {
      res.json(estate);
      track(req, req.params.estateid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/estate/:estateid/owner', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estates.changeOwner(req.params.condoid, req.params.estateid, req.body).then((estate) => {
      res.json(estate);
      track(req, req.params.estateid, 'changeowner');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/estate/:estateid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estates.remove(req.params.condoid, req.params.estateid).then((removal) => {
      res.json(removal);
      track(req, req.params.estateid, 'removed');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
