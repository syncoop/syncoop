export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');

  app.get('/condominium/:condoid/owner/user/:userid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    condominiums.getMember(req.condo, req.params.userid).then((owner) => {
      if (owner == null) return res.sendStatus(404);
      res.json(owner);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/owner/guest/:guestid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    condominiums.getGuest(req.condo, req.params.guestid).then((owner) => {
      if (owner == null) return res.sendStatus(404);
      res.json(owner);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
