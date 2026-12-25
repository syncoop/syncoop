import jwt from 'jsonwebtoken';
import config from '../config.js';
import { id } from '../db/connection.js';
import * as users from '../db/users.js';

const ALGORITHM = 'HS256';
const SESSION = '3600s';
const CHALLENGE = '300s';
const ASSISTANT = '120s';
// Each token has a single use: the one given between the two steps does not open a session
const PURPOSES = { session: 'session', challenge: 'twofactor' };

export default class AuthenticationService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.authenticateAccessToken = this.authenticateAccessToken.bind(this);
  }

  sign(user, purpose, expiresIn, values = {}) {
    return jwt.sign({ _id: user._id.toString(), purpose, version: user.sessionversion || 0, ...values }, config.tokenSecret, { algorithm: ALGORITHM, expiresIn });
  }

  /** The user of a token, as they are now. Undefined when they were blocked, or changed their password since. */
  async verify(token, purpose) {
    let content;
    try {
      content = jwt.verify(token, config.tokenSecret, { algorithms: [ALGORITHM] });
    } catch {
      return undefined;
    }
    if (content.purpose !== purpose) {
      return undefined;
    }
    const user = await users.getById(id(content._id), true);
    if (!user || user.state !== 'active' || (user.sessionversion || 0) !== content.version) {
      return undefined;
    }
    return { user, content };
  }

  /** The internal sessions are the ones of the server itself, to generate the documents on behalf of a manager. */
  createSession(user, internal = false) {
    return {
      accessToken: this.sign(user, PURPOSES.session, SESSION, internal ? { internal: true } : {}),
      roles: user.roles,
      _id: user._id.toString()
    };
  }

  /** For one call of an assistant, on behalf of the user. It cannot change anything unless `write` is set. */
  createAssistantSession(user, write) {
    return { accessToken: this.sign(user, PURPOSES.session, ASSISTANT, write ? {} : { readonly: true }) };
  }

  /** After the password, when the second step is needed. */
  createChallenge(user) {
    return { twofactor: true, challenge: this.sign(user, PURPOSES.challenge, CHALLENGE) };
  }

  async getChallengeUser(challenge) {
    return typeof challenge === 'string' ? (await this.verify(challenge, PURPOSES.challenge))?.user : undefined;
  }

  async authenticateAccessToken(req, res, next) {
    const [scheme, token] = (req.headers['authorization'] || '').split(' ');
    const session = scheme === 'Bearer' && token ? await this.verify(token, PURPOSES.session) : undefined;
    if (!session) {
      return res.sendStatus(401);
    }
    if (session.content.readonly && req.method !== 'GET') {
      return res.sendStatus(403);
    }
    const { _id, username, roles, language, twofactor } = session.user;
    req.user = { _id: _id.toString(), username, roles, language, secured: !!twofactor?.enabled || !!session.content.internal };
    next();
  }

  checkIsAdmin(req, res, next) {
    if (!req.user || !req.user.roles.includes('ROLE_ADMIN')) return res.sendStatus(401);

    next();
  }
}
