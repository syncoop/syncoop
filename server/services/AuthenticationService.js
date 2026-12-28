import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import config from '../config.js';
import { id } from '../db/connection.js';
import * as users from '../db/users.js';

const ALGORITHM = 'HS256';
const HOUR = 3600;
const DAY = 24 * HOUR;
const RENEWAL = 600; // Seconds
const CHALLENGE = '300s';
const ASSISTANT = '120s';
/** A session in use is given again with this header, so that it does not end. */
export const SESSION_HEADER = 'X-Session-Token';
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

  /** Of the server itself, to generate the documents on behalf of a manager. */
  createInternalSession(user) {
    return this.getSession(user, HOUR, { internal: true });
  }

  /** It is `strong` after two steps or with a passkey. It started when the user signed in, in seconds. */
  createSession(user, { strong = false, start = Math.floor(Date.now() / 1000), sid = randomUUID() } = {}) {
    const { idle, max } = config.session;
    return this.getSession(user, Math.floor(Math.min(idle * DAY, start + max * DAY - Date.now() / 1000)), { start, sid, ...(strong && { strong }) });
  }

  /** Only a completed interactive login counts, never a session renewal. */
  async signIn(user, options) {
    const session = this.createSession(user, options);
    await users.recordSignIn(id(user._id));
    return session;
  }

  getSession(user, duration, values) {
    return {
      accessToken: this.sign(user, PURPOSES.session, duration, values),
      roles: user.roles,
      _id: user._id.toString()
    };
  }

  /** For one call of an assistant, on behalf of the user. It cannot change anything unless `write` is set. */
  createAssistantSession(user, write) {
    return { accessToken: this.sign(user, PURPOSES.session, ASSISTANT, { ...(user.strong && { strong: true }), ...(!write && { readonly: true }) }) };
  }

  /** After the password, when the second step is needed. */
  createChallenge(user) {
    return { twofactor: true, method: user.twofactor.method || 'app', challenge: this.sign(user, PURPOSES.challenge, CHALLENGE) };
  }

  async getChallengeUser(challenge) {
    return typeof challenge === 'string' ? (await this.verify(challenge, PURPOSES.challenge))?.user : undefined;
  }

  async authenticateAccessToken(req, res, next) {
    const [scheme, token] = (req.headers['authorization'] || '').split(' ');
    const session = scheme === 'Bearer' && token ? await this.verify(token, PURPOSES.session) : undefined;
    if (!session) {
      // Not only a right which is missing: the website asks to sign in again
      return res.set(SESSION_HEADER, 'ended').sendStatus(401);
    }
    if (session.content.readonly && req.method !== 'GET') {
      return res.sendStatus(403);
    }
    const { _id, username, roles, language, twofactor } = session.user;
    const { internal, strong, start, iat, sid } = session.content;
    req.sessionId = sid;
    req.auditResource = Object.fromEntries(Object.entries(req.params || {})
      .filter(([key, value]) => key.endsWith('id') && /^[a-f0-9]{24}$/i.test(value)));
    req.user = { _id: _id.toString(), username, roles, language, secured: !!twofactor?.enabled || !!internal || !!strong, session: { strong: !!strong, start } };
    // Only the sessions of the website have a start
    if (start && Date.now() / 1000 - iat > RENEWAL) {
      res.set(SESSION_HEADER, this.createSession(session.user, { strong, start, sid }).accessToken);
    }
    next();
  }

  checkIsAdmin(req, res, next) {
    if (!req.user || !req.user.roles.includes('ROLE_ADMIN')) return res.sendStatus(401);

    next();
  }
}
