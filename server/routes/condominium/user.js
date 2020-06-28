module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const users = container.get('user');
  const guests = container.get('guest');

  app.get('/condominium/:condoid/owner/user/:userid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    users.getById(req.params.userid).then((owner) => {
      res.json(owner);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/owner/guest/:guestid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    guests.getById(req.params.guestid).then((owner) => {
      res.json(owner);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
