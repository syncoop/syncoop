import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const estatesets = container.get('estateset');
  const seesAll = ({ permissions }) => permissions.includes('write') || permissions.includes('audit');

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
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/estateset', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estatesets.create(req.params.condoid, req.body).then((estateset) => {
      res.json(estateset);
      track(req, estateset._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/estateset/:estatesetid/estates', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    estatesets.getAllEstates(req.params.condoid, req.params.estatesetid).then(async (estates) => {
      const reader = await container.get('balanceprivacy').getReader(req);
      res.json(seesAll(req) ? estates : estates.map((estate) => condominiums.hidePastOwners(reader ? reader.getEstate(estate) : estate)));
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/estateset/:estatesetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    estatesets.getById(req.params.condoid, req.params.estatesetid).then((estateset) => {
      if (estateset == null) return res.sendStatus(404);
      res.json(estateset);
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/estateset/:estatesetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estatesets.update(req.params.condoid, req.params.estatesetid, req.body).then((estateset) => {
      res.json(estateset);
      track(req, req.params.estatesetid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/estateset/:estatesetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estatesets.remove(req.params.condoid, req.params.estatesetid).then((removal) => {
      res.json(removal);
      track(req, req.params.estatesetid, 'removed');
    }).catch((error) => sendError(res, error));
  });
}
