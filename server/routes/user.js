module.exports = function(app, container) {
  const authService = container.get('authentication');
  const users = container.get('user');

  const track = function (req, user, action) {
    container.get('track').create({
      user: req.user._id ? req.user._id : user,
      condo: req.params.condoid,
      action: action,
      objecttype: 'user',
      objectid: user
    });
  }

  app.post('/auth/login', (req, res) => {
    const username = req.body.username.toLowerCase();
    users.authenticate(username, req.body.password).then((user) => {
      if (!user) {
        res.status(401);
        res.json({ error: 'Authentication failed.' });
      } else {
        res.json({
          accessToken: authService.generateAccessToken({
            _id: user._id.toString(),
            username: user.username,
            language: user.language
          }),
          _id: user._id.toString()
        });
      }
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/auth/register', (req, res) => {
    users.create(req.body).then((user) => {
        res.json(user);
        track(req, user._id, 'created');
    }).catch((error) => {
        console.log(error);
        res.status(500);
        res.json(error);
    });
  });

  app.get('/user/profile', authService.authenticateAccessToken, (req, res) => {
    users.getByUsernameOrEmail(req.user.username).then((user) => {
      res.json(user);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/user/profile', authService.authenticateAccessToken, (req, res) => {
    users.update(req.user.username, req.body).then((user) => {
      res.json(user);
      track(req, req.user._id, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/user/password', authService.authenticateAccessToken, (req, res) => {
    users.changePassword(req.user.username, req.body.password, req.body.newpassword).then((updated) => {
      if (!updated) {
        res.status(401);
        res.json({ error: "Authentication failed." });
      } else {
        res.json({ updated: updated });
        track(req, req.user._id, 'pwdchanged');
      }
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
