module.exports = function(app, container) {
  const authService = container.get('authentication');
  const notifications = container.get('notification');

  app.get('/notification/user', authService.authenticateAccessToken, (req, res) => {
    notifications.getAll(req.user._id, undefined, req.query.readIncluded === 'true', parseInt(req.query.limit)).then((notifs) => {
      res.json(notifs);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/notification/condominium/:condoid', authService.authenticateAccessToken, (req, res) => {
    notifications.getAll(req.user._id, req.params.condoid, req.query.readIncluded === 'true', parseInt(req.query.limit)).then((notifs) => {
      res.json(notifs);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/notification/:notifid/read', authService.authenticateAccessToken, (req, res) => {
    notifications.markAsRead(req.user._id, req.params.notifid).then((notif) => {
      res.json(notif);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/notification/:notifid', authService.authenticateAccessToken, (req, res) => {
    notifications.remove(req.user._id, req.params.notifid).then((removal) => {
      res.json(removal);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
