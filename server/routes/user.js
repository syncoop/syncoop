module.exports = function(app, container) {
  const authService = container.get('authentication');
  const users = container.get('user');
  const logger = container.get('logger');

  const track = function (req, user, action) {
    container.get('track').create({
      user: (req.user && req.user._id) ? req.user._id : user,
      condo: req.params.condoid,
      action: action,
      objecttype: 'user',
      objectid: user
    });
  }

  /**
   * @openapi
   *  components:
   *    schemas:
   *      Address:
   *        type: object
   *        required:
   *          - street
   *          - city
   *          - postalcode
   *          - country
   *        properties:
   *          street:
   *            type: string
   *            description: The street and number.
   *          city:
   *            type: string
   *            description: The city.
   *          postalcode:
   *            type: string
   *            description: The city's postal code.
   *          state:
   *            type: string
   *            description: The state.
   *          country:
   *            type: string
   *            description: The country.
   *      Contact:
   *        type: object
   *        required:
   *          - firstname
   *          - lastname
   *        properties:
   *          firstname:
   *            type: string
   *            description: Firstname.
   *          lastname:
   *            type: string
   *            description: Lastname.
   *          address:
   *            $ref: '#/components/schemas/Address'
   *          email:
   *            type: string
   *            decription: Email address.
   *          mobile:
   *            type: string
   *            decription: Mobile phone number.
   *
   */

  /**
   * @openapi
   *  /auth/login:
   *    post:
   *      description: Authenticate an user.
   *      tags: [Authentication]
   *      requestBody:
   *        required: true
   *        content:
   *          application/json:
   *            schema:
   *              type: object
   *              required:
   *                - username
   *                - password
   *              properties:
   *                username:
   *                  type: string
   *                  description: The user's username or email.
   *                password:
   *                  type: string
   *                  description: The user's password.
   *      responses:
   *        200:
   *          description: The user has been authenticated successfully. Authentication token returned.
   *          content:
   *            application/json:
   *              schema:
   *                type: object
   *                properties:
   *                  accessToken:
   *                    type: string
   *                    description: The authentication token.
   *                  _id:
   *                    type: string
   *                    description: The authenticated user's identifier.
   *        401:
   *          description: Authentication failed.
   *        500:
   *          description: Unexpected error server side.
   */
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
            roles: user.roles,
            language: user.language
          }),
          roles: user.roles,
          _id: user._id.toString()
        });
      }
    }).catch((error) => {
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });

  /**
   * @openapi
   *  /auth/register:
   *    post:
   *      description: Regiser a new user.
   *      tags: [Authentication]
   *      requestBody:
   *        required: true
   *        content:
   *          application/json:
   *            schema:
   *              type: object
   *              required:
   *                - username
   *                - contact
   *                - passwords
   *              properties:
   *                username:
   *                  type: string
   *                  description: The user's username or email.
   *                password:
   *                  type: string
   *                  description: The user's password.
   *                contact:
 *                    $ref: '#/components/schemas/Contact'
   *      responses:
   *        200:
   *          description: The user has been successfully registered.
   *          content:
   *            application/json:
   *              schema:
*                   type: string
*                   description: The newly registered user's identifier.
   *        401:
   *          description: User registration failed.
   *        500:
   *          description: Unexpected error server side.
   */
  app.post('/auth/register', (req, res) => {
    users.create(req.body).then((user) => {
        res.json(user._id);
        track(req, user._id, 'created');
    }).catch((error) => {
        logger.error(error);
        res.status(500);
        res.json(error);
    });
  });

  app.put('/auth/confirm/:username/:code', (req, res) => {
    users.confirmUser(req.params.username, req.params.code).then((updated) => {
      if (!updated) {
        res.status(401);
        res.json({ error: "Confirmation code invalid." });
      } else {
        res.json({ updated: updated });
        //track(req, req.user._id, 'confirmed');
      }
    }).catch((error) => {
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/auth/lostpassword/:email', (req, res) => {
    users.lostPassword(req.params.email).then((sent) => {
      if (!sent) {
        logger.warn("Cannot reset password for account " + req.params.email);
      }
      res.json({ sent: true });
    }).catch((error) => {
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/auth/resetpassword/:email/:code', (req, res) => {
    users.changePassword(req.params.email, req.params.code, req.body.newpassword, true).then((updated) => {
      if (!updated) {
        res.status(401);
        res.json({ error: "Cannot reset the password, please check confirmation code." });
      } else {
        res.json({ updated: updated });
        //track(req, req.user._id, 'confirmed');
      }
    }).catch((error) => {
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/user/profile', authService.authenticateAccessToken, (req, res) => {
    users.getByUsernameOrEmail(req.user.username).then((user) => {
      res.json(user);
    }).catch((error) => {
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/user/profile/:userid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    users.getById(req.params.userid).then((user) => {
      res.json(user);
    }).catch((error) => {
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/user/profile', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    users.update(req.user.username, req.body).then((user) => {
      res.json(user);
      track(req, req.user._id, 'updated');
    }).catch((error) => {
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/user/profile/:userid', authService.authenticateAccessToken, (req, res) => {
    users.updateById(req.params.userid, req.body).then((user) => {
      res.json(user);
      track(req, req.user._id, 'updated');
    }).catch((error) => {
      logger.error(error);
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
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/user/list', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    users.getAll(req.query.page, req.query.size, req.query.criteria).then((user) => {
      res.json(user);
    }).catch((error) => {
      logger.error(error);
      res.status(500);
      res.json(error);
    });
  });
}
