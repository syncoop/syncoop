const jwt = require('jsonwebtoken');
const config = require('../config.js');

export default class AuthenticationService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  generateAccessToken(user) {
    return jwt.sign(user, config.tokenSecret, { expiresIn: '3600s' });
  }

  authenticateAccessToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.sendStatus(401);

    jwt.verify(token, config.tokenSecret, (err, user) => {
      if (err) return res.sendStatus(401);
      req.user = user;
      next();
    });
  }

  checkIsAdmin(req, res, next) {
    if (!req.user || !req.user.roles.includes('ROLE_ADMIN')) return res.sendStatus(401);

    next();
  }
}
