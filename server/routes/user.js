import { sendError } from './errors.js';
import { createLimiter, getSubject } from './limits.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const users = container.get('user');
  const logger = container.get('logger');
  // By address for everything, then by account: several people can share the same address
  const limits = {
    address: createLimiter({ minutes: 15, limit: 100, key: () => [] }),
    login: createLimiter({ minutes: 15, limit: 10, key: (req) => [String(req.body?.username).trim().toLowerCase()], failures: true }),
    code: createLimiter({ minutes: 15, limit: 10, key: (req) => [req.user?._id || getSubject(req.body?.challenge)], shared: true, failures: true }),
    email: createLimiter({ minutes: 60, limit: 5, key: (req) => [req.params.email.trim().toLowerCase()], shared: true })
  };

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
  app.post('/auth/login', limits.address, limits.login, (req, res) => {
    const { username, password } = req.body ?? {};
    const name = typeof username === 'string' ? username.trim().toLowerCase() : undefined;
    users.authenticate(name, password).then((user) => {
      if (!user) {
        return res.status(401).json({ error: 'Authentication failed.' });
      }
      res.json(user.twofactor?.enabled ? authService.createChallenge(user) : authService.createSession(user));
    }).catch((error) => sendError(res, error));
  });

  // Second step of the sign-in, with the challenge given by the first one
  app.post('/auth/twofactor', limits.address, limits.code, async (req, res) => {
    const { challenge, code } = req.body ?? {};
    const user = await authService.getChallengeUser(challenge);
    if (!user?.twofactor?.enabled || !await users.checkTwoFactor(user, code)) {
      return res.status(401).json({ error: 'Authentication failed.' });
    }
    res.json(authService.createSession(user));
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
   *                  $ref: '#/components/schemas/Contact'
   *                terms:
   *                  type: string
   *                  description: The version of the terms of use which is accepted.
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
  app.post('/auth/register', limits.address, (req, res) => {
    users.register(req.body ?? {}).then((user) => {
        res.json(user._id);
        track(req, user._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  // The accounts created before the current version of the terms
  app.put('/user/terms', authService.authenticateAccessToken, (req, res) => {
    users.acceptTerms(req.user._id, req.body?.version).then((updated) => {
      res.json(updated);
      track(req, req.user._id, 'terms');
    }).catch((error) => sendError(res, error));
  });

  app.put('/auth/confirm/:username/:code', limits.address, (req, res) => {
    users.confirmUser(req.params.username, req.params.code).then((updated) => {
      if (!updated) {
        res.status(401);
        res.json({ error: "Confirmation code invalid." });
      } else {
        res.json({ updated: updated });
        //track(req, req.user._id, 'confirmed');
      }
    }).catch((error) => sendError(res, error));
  });

  app.put('/auth/lostpassword/:email', limits.address, limits.email, (req, res) => {
    users.lostPassword(req.params.email).then((sent) => {
      if (!sent) {
        logger.warn('Lost password of an unknown account');
      }
      res.json({ sent: true });
    }).catch((error) => sendError(res, error));
  });

  app.post('/auth/resetpassword/:email/:code', limits.address, limits.email, (req, res) => {
    users.changePassword(req.params.email, req.params.code, req.body?.newpassword, true).then((updated) => {
      if (!updated) {
        res.status(401);
        res.json({ error: "Cannot reset the password, please check confirmation code." });
      } else {
        res.json({ updated: updated });
        //track(req, req.user._id, 'confirmed');
      }
    }).catch((error) => sendError(res, error));
  });

  app.put('/auth/confirmemail/:code', limits.address, (req, res) => {
    users.confirmNewEmail(req.params.code).then((updated) => {
      res.status(updated ? 200 : 401).json({ updated });
    }).catch((error) => sendError(res, error));
  });

  app.post('/user/twofactor', authService.authenticateAccessToken, (req, res) => {
    users.prepareTwoFactor(req.user._id).then((result) => res.json(result)).catch((error) => sendError(res, error));
  });

  app.put('/user/twofactor', authService.authenticateAccessToken, limits.code, (req, res) => {
    users.enableTwoFactor(req.user._id, req.body?.code).then((result) => {
      res.json(result);
      track(req, req.user._id, 'twofactoron');
    }).catch((error) => sendError(res, error));
  });

  app.post('/user/twofactor/disable', authService.authenticateAccessToken, limits.code, (req, res) => {
    users.disableTwoFactor(req.user._id, req.body?.password, req.body?.code).then((updated) => {
      res.json({ updated });
      track(req, req.user._id, 'twofactoroff');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/user/profile/:userid/twofactor', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    users.resetTwoFactor(req.params.userid).then((result) => {
      res.json(result);
      track(req, req.params.userid, 'twofactoroff');
    }).catch((error) => sendError(res, error));
  });

  app.get('/user/profile', authService.authenticateAccessToken, (req, res) => {
    users.getByUsernameOrEmail(req.user.username).then((user) => {
      res.json(user);
    }).catch((error) => sendError(res, error));
  });

  app.get('/user/profile/:userid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    users.getById(req.params.userid).then((user) => {
      res.json(user);
    }).catch((error) => sendError(res, error));
  });

  app.post('/user/profile', authService.authenticateAccessToken, (req, res) => {
    users.update(req.user.username, req.body ?? {}).then((user) => {
      res.json(user);
      track(req, req.user._id, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.post('/user/profile/:userid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    users.updateById(req.params.userid, req.body ?? {}).then((user) => {
      res.json(user);
      track(req, req.user._id, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.post('/user/password', authService.authenticateAccessToken, limits.code, (req, res) => {
    users.changePassword(req.user.username, req.body?.password, req.body?.newpassword).then((updated) => {
      if (!updated) {
        res.status(401);
        res.json({ error: "Authentication failed." });
      } else {
        res.json({ updated: updated });
        track(req, req.user._id, 'pwdchanged');
      }
    }).catch((error) => sendError(res, error));
  });

  app.get('/user/export', authService.authenticateAccessToken, (req, res) => {
    container.get('privacy').export(req.user._id).then((data) => res.json(data)).catch((error) => sendError(res, error));
  });

  // The password is asked again, as nothing can be restored
  app.post('/user/erase', authService.authenticateAccessToken, limits.code, (req, res) => {
    container.get('privacy').erase(req.user._id, req.body?.password).then((removal) => res.json(removal)).catch((error) => sendError(res, error));
  });

  app.get('/user/list', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    users.getAll(req.query.page, req.query.size, req.query.criteria).then((user) => {
      res.json(user);
    }).catch((error) => sendError(res, error));
  });
}
