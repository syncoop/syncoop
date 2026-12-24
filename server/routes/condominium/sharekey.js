import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const sharekeys = container.get('sharekey');

  const track = function (req, key, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'sharekey',
      objectid: key
    });
  }

  app.get('/condominium/:condoid/sharekeys', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    sharekeys.getAll(req.params.condoid).then((keys) => res.json(keys)).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/sharekey', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    sharekeys.create(req.params.condoid, req.body ?? {}).then((key) => {
      res.json(key);
      track(req, key._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/sharekey/:keyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    sharekeys.update(req.params.condoid, req.params.keyid, req.body ?? {}).then((result) => {
      if (!result.matched) return res.sendStatus(404);
      res.json(result);
      track(req, req.params.keyid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/sharekey/:keyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    sharekeys.remove(req.params.condoid, req.params.keyid).then((removal) => {
      res.json(removal);
      track(req, req.params.keyid, 'removed');
    }).catch((error) => sendError(res, error));
  });
}
