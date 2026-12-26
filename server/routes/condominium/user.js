import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const hide = ({ condo, permissions }, owner) => (permissions.includes('write') || permissions.includes('audit') ? owner : condominiums.hidePast(condo, owner));

  app.get('/condominium/:condoid/owner/user/:userid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    condominiums.getMember(req.condo, req.params.userid).then((owner) => hide(req, owner)).then((owner) => {
      if (owner == null) return res.sendStatus(404);
      res.json(owner);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/owner/guest/:guestid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    condominiums.getGuest(req.condo, req.params.guestid).then((owner) => hide(req, owner)).then((owner) => {
      if (owner == null) return res.sendStatus(404);
      res.json(owner);
    }).catch((error) => sendError(res, error));
  });
}
