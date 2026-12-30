import { id } from '../db/connection.js';
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import bcrypt from 'bcrypt';
import config from '../config.js';
import { getSettings } from '../modules/settings.js';
import * as users from '../db/users.js';
import { RuleError } from './errors.js';
import * as totp from './totp.js';

const DAY = 24 * 3600 * 1000;
const CODE_LIFE = 10 * 60000;
const CODE_WAIT = 60000;
const CODE_ATTEMPTS = 5;
/** With the secret of the server: there are few codes, so a simple hash would be easy to find. */
const hashCode = ({ _id }, code) => createHmac('sha256', config.tokenSecret).update(['logincode', _id, code].join(':')).digest('hex');
const createConfirmation = () => ({ confirmcode: randomBytes(24).toString('hex'), confirmexpire: new Date(Date.now() + DAY) });

export default class UserService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  checkTerms(version) {
    if (version !== config.legal.terms) {
      throw new RuleError('terms_required', 'The current terms of use must be accepted.');
    }
  }

  /** From the user: the version of the terms they accepted is kept as a proof. */
  async register({ terms, username, password, contact, language }) {
    this.checkTerms(terms);
    return this.create({ username, password, contact, language, terms: { version: terms, date: new Date() } });
  }

  async acceptTerms(userid, version) {
    this.checkTerms(version);
    return users.setTerms(id(userid.toString()), version);
  }

  async create(user) {
    await users.validatePassword(user.password);
    if (typeof user.username === 'string') user.username = user.username.trim().toLowerCase();
    for (const field of ['firstname', 'lastname', 'email']) {
      if (typeof user.contact?.[field] === 'string') user.contact[field] = user.contact[field].trim();
    }
    if (typeof user.contact?.email === 'string') user.contact.email = user.contact.email.toLowerCase();
    user.salt = await bcrypt.genSalt(10);
    user.password = await this.hashPassword(user.password, user.salt);
    Object.assign(user, createConfirmation());
    user.state = 'unconfirmed';
    user.roles = [ 'ROLE_USER' ];
    user.created = new Date();
    user.notifications = {
      document: {
        enabled: true,
        email: true
      },
      message: {
        enabled: true,
        email: true
      },
      other: {
        enabled: true,
        email: false
      }
    };

    const created = await users.create(user);
    const delivery = await this.container.get('externalcontact').sendRegisterConfirmation(created);
    this.sanitizeOutput(created);
    created.confirmation = delivery === true ? 'active' : delivery?.accepted?.length ? 'sent' : 'failed';
    return created;
  }

  getById(userid) {
    return users.getById(id(userid.toString()));
  }

  /**
   * What the other members of a condominium can know about somebody. Anybody can write an email address in the condominium they created:
   * the phone number and the postal address are only given once the user accepted it.
   */
  async getPerson(userid, condoid) {
    const user = await this.getById(userid);
    return user && this.preparePerson(user, condoid);
  }

  async getPeople(userids, condoid) {
    return (await users.getByIds(userids)).map((user) => this.preparePerson(user, condoid));
  }

  preparePerson(user, condoid) {
    const { _id, username, contact } = user;
    const { firstname, lastname, email } = contact;
    return this.isSharing(user, condoid) ? { _id, username, contact } : { _id, contact: { firstname, lastname, email }, limited: true };
  }

  isSharing({ sharing = [] }, condoid) {
    return sharing.some((item) => item.toString() === condoid.toString());
  }

  setSharing(userid, condoid, shared) {
    return users.setSharing(id(userid.toString()), id(condoid.toString()), shared === true);
  }

  /** To add somebody: their username is not enough, as it is easy to guess. Before the confirmation, anybody could have registered with this address. */
  async getByEmail(email) {
    const user = typeof email === 'string' && email.includes('@') ? await users.getByUsernameOrEmail(email.trim().toLowerCase()) : null;
    return user?.state === 'active' ? user : null;
  }

  getByUsernameOrEmail(username) {
    return users.getByUsernameOrEmail(username);
  }

  sanitizeOutput(user) {
    delete user.password;
    delete user.salt;
    delete user.confirmcode;
    delete user.confirmexpire;
  }

  getAll(page, size, criteria) {
    if (size !== undefined) {
      size = parseInt(size);
    }
    if (size === undefined || size < 1) {
      size = 30;
    }
    if (page !== undefined) {
      page = parseInt(page);
    }
    if (page === undefined || page < 1) {
      page = 1;
    }
    const offset = (page - 1) * size;

    return users.getAll(offset, size, criteria).then((result) => {
      result.currentPage = page;
      result.totalPages = Math.ceil(result.totalDocs / size)
      return result;
    });
  }

  /** Outside of a session: whether they have the two-step sign-in, or a passkey. */
  async isSecured({ _id, twofactor }) {
    return !!twofactor?.enabled || (await this.container.get('passkey').getAll(_id)).length > 0;
  }

  /**
   * Profile changed by the user. Several rights are found from the email address, so a new one needs a `proof`, and is only used once its owner
   * confirmed it. The previous one is told.
   */
  async update(username, { contact, language, notifications, proof }) {
    const current = await this.getByUsernameOrEmail(username);
    const email = typeof contact?.email === 'string' ? contact.email.trim().toLowerCase() : undefined;
    const isChanged = !!email && email !== current.contact.email;
    const values = { ...(contact && { contact: { ...contact, email: current.contact.email } }), ...(language && { language }), ...(notifications && { notifications }) };
    if (!isChanged) {
      return users.update(username, values);
    }
    if (current.twofactor?.enabled && current.twofactor.method === 'email') {
      // The codes would go to somebody else
      throw new RuleError('twofactor_address', 'Disable the codes sent by email first.');
    }
    users.validateEmail(email);
    await this.checkProof(current._id, proof ?? {});
    if (await this.getByUsernameOrEmail(email)) {
      throw new RuleError('user_exists', 'This email address is already used.');
    }
    const result = await users.update(username, values);
    const { confirmcode: code, confirmexpire: expires } = createConfirmation();
    await users.setNewEmail(current._id, { email, code, expires });
    this.container.get('externalcontact').sendNewEmail(current, email, code);
    this.container.get('externalcontact').sendSecurityChange(current, 'emailchange');
    return { ...result, emailpending: email };
  }

  async confirmNewEmail(code) {
    const user = typeof code === 'string' && code ? await users.getByNewEmailCode(code) : undefined;
    if (!user) {
      return false;
    }
    await users.replaceEmail(user._id, user.newemail.email);
    return true;
  }

  updateById(userid, { username, contact, language, notifications, state, roles }) {
    const address = contact?.address;
    const isEmpty = address && !address.street && !address.city && !address.postalcode;
    return users.updateById(id(userid.toString()), {
      username, state, roles, contact: isEmpty ? { ...contact, address: {} } : contact, ...(language && { language }), ...(notifications && { notifications })
    });
  }

  hashPassword(password, salt) {
    return bcrypt.hash(password, salt);
  }

  async authenticate(username, password) {
    if (typeof username !== 'string' || typeof password !== 'string') {
      return undefined;
    }
    const user = await users.getByUsernameOrEmail(username, true);
    // An unknown user takes the same time as a wrong password
    const hash = await this.hashPassword(password, user ? user.salt : '$2b$10$abcdefghijklmnopqrstuu');
    return user && user.state === 'active' && user.password === hash ? user : undefined;
  }

  async changePassword(userid, proof, newpassword) {
    await users.validatePassword(newpassword);
    return this.setPassword(await users.getById((await this.checkProof(userid, proof))._id, true), newpassword);
  }

  /** With the code of an email. It also confirms the address: somebody else could have registered with it before. */
  async resetPassword(username, code, newpassword) {
    const user = await users.getByUsernameOrEmail(username.trim().toLowerCase(), true);
    if (!user || user.state === 'blocked' || !this.isConfirmCodeValid(user, code)) {
      return false;
    }
    await users.validatePassword(newpassword);
    if (user.state === 'unconfirmed') {
      await this.changeState(user.username, 'active');
    }
    return this.setPassword(user, newpassword);
  }

  async setPassword(user, newpassword) {
    // The other sessions are closed
    await users.updatePassword(user.username, await this.hashPassword(newpassword, user.salt));
    this.container.get('externalcontact').sendPasswordChanged(user);
    return true;
  }

  visitTour(userid, tour) {
    return users.visitTour(id(userid), tour);
  }

  /* ---- Sign-in ---- */

  /** What the user can change about their sign-in. */
  async getSecurity(userid) {
    const { password, twofactor } = await users.getById(id(userid.toString()), true);
    return {
      password: !!password, passkeys: await this.container.get('passkey').getAll(userid), twofactor: { enabled: twofactor?.enabled, method: twofactor?.enabled && (twofactor.method || 'app') }, email: this.canEmailCodes()
    };
  }

  /** Before a change of the security: the session could be the one of a computer left open. A passkey, or the password with the code of the second step. */
  async checkProof(userid, { passkey, password, code } = {}) {
    if (passkey) {
      return this.container.get('passkey').verify(passkey, userid);
    }
    const user = await users.getById(id(userid.toString()), true);
    if (!await this.authenticate(user.username, password) || (user.twofactor?.enabled && !await this.checkTwoFactor(user, code))) {
      throw new RuleError('twofactor_code', 'The password or the code is not valid.');
    }
    return user;
  }

  /** The passkey is the proof that it works. Without email, a lost device would close the account for good. */
  async removePassword(userid, { passkey }) {
    const user = await this.container.get('passkey').verify(passkey, userid);
    if (!this.canEmailCodes() && (await this.container.get('passkey').getAll(userid)).length < 2) {
      throw new RuleError('passkey_recovery', 'Add a second passkey first.');
    }
    await users.removePassword(user._id);
    this.container.get('externalcontact').sendSecurityChange(user, 'passwordremoved');
    return { removed: true };
  }

  /** Everywhere. Returns the user, to open a new session here. */
  async closeSessions(userid) {
    await users.closeAllSessions(id(userid.toString()));
    return users.getById(id(userid.toString()));
  }

  /** The codes can only be sent with a real server. */
  canEmailCodes() {
    return !!getSettings('smtp').host;
  }

  /** Returns false when the last one is too recent: it can still be used. */
  async sendCode(user) {
    const { sent } = user.twofactor?.code || {};
    if (sent && Date.now() - sent < CODE_WAIT) {
      return false;
    }
    const code = String(randomInt(1000000)).padStart(6, '0');
    await users.setEmailCode(user._id, { hash: hashCode(user, code), sent: new Date(), expires: new Date(Date.now() + CODE_LIFE), attempts: 0 });
    // Not awaited: the answer must not wait for the email server
    this.container.get('externalcontact').sendLoginCode(user, code);
    return true;
  }

  /** From the page of the security: only when the codes are sent by email. */
  async sendOwnCode(userid) {
    const user = await users.getById(id(userid.toString()), true);
    return { sent: user.twofactor?.method === 'email' && await this.sendCode(user) };
  }

  /** The application or the email is only used once a first code proved that it works. Somebody else could close the account to its owner with it. */
  async prepareTwoFactor(userid, { method = 'app', ...proof } = {}) {
    const user = await users.getById(id(userid.toString()), true);
    if (user.twofactor?.enabled) {
      throw new RuleError('twofactor_enabled', 'The two-step sign-in is already enabled.');
    }
    await this.checkProof(userid, proof);
    if (method === 'email') {
      if (!this.canEmailCodes()) {
        throw new RuleError('twofactor_email', 'This server sends no email.');
      }
      const code = user.twofactor?.code;
      await users.setTwoFactor(user._id, { method, ...(code && { code }) });
      await this.sendCode({ ...user, twofactor: { method, code } });
      return { method, email: user.contact.email };
    }
    const secret = totp.createSecret();
    await users.setTwoFactor(user._id, { secret });
    const image = config.websiteRoot + '/icon-192.png';
    return { secret, uri: totp.getUri(secret, user.contact.email, 'Syncoop', image) };
  }

  /** Returns the recovery codes: only their hash is kept. */
  async enableTwoFactor(userid, code) {
    const user = await users.getById(id(userid.toString()), true);
    const { method, secret, enabled } = user.twofactor || {};
    const text = String(code ?? '').trim();
    const isEmail = method === 'email';
    const counter = !enabled && secret ? totp.verifyCode(secret, text) : undefined;
    if (enabled || !(isEmail ? await users.useEmailCode(user._id, hashCode(user, text), CODE_ATTEMPTS) : counter)) {
      throw new RuleError('twofactor_code', 'The code is not valid.');
    }
    const recovery = totp.createRecoveryCodes();
    await users.setTwoFactor(user._id, { ...(isEmail ? { method } : { secret, counter }), enabled: new Date(), recovery: recovery.map(totp.hashRecoveryCode) });
    this.container.get('externalcontact').sendSecurityChange(user, 'twofactoron');
    return { recovery };
  }

  /** Code of the application or of the email, or one of the recovery codes. Each one is accepted once. */
  async checkTwoFactor(user, code) {
    const { method, secret, counter: last } = user.twofactor;
    const text = String(code ?? '').replace(/\s/g, '');
    if (!/^\d{6}$/.test(text)) {
      return users.useRecoveryCode(user._id, totp.hashRecoveryCode(text));
    }
    if (method === 'email') {
      return users.useEmailCode(user._id, hashCode(user, text), CODE_ATTEMPTS);
    }
    const counter = totp.verifyCode(secret, text, last);
    return !!counter && users.useCode(user._id, counter);
  }

  /** The sessions which were opened with two steps are closed. Returns the user, to open a new one here. */
  async disableTwoFactor(userid, proof) {
    const user = await this.checkProof(userid, proof);
    if (!user.twofactor?.enabled) {
      return false;
    }
    await users.setTwoFactor(user._id);
    return this.closeSessions(user._id);
  }

  /** By an administrator, for somebody who lost their phone and their recovery codes. */
  async resetTwoFactor(userid) {
    await users.setTwoFactor(id(userid.toString()));
    await this.closeSessions(userid);
    return { updated: true };
  }

  isConfirmCodeValid(user, code) {
    return typeof code === 'string' && !!code && user.confirmcode === code && user.confirmexpire > new Date();
  }

  changeState(username, state) {
    return users.updateState(username, state).then(() => {
      return true;
    })
  }

  /** The code shows who has the mailbox, and the password that they are the one who registered. Without it, they can ask for a new one. */
  async confirmUser(username, code, password) {
    const user = await users.getByUsernameOrEmail(username, true);
    if (!user || user.state !== 'unconfirmed' || !this.isConfirmCodeValid(user, code)) {
      return false;
    }
    if (typeof password !== 'string' || await this.hashPassword(password, user.salt) !== user.password) {
      throw new RuleError('confirm_password', 'This is not the password given at the registration.');
    }
    await this.changeState(user.username, 'active');
    return this.authenticate(user.username, password);
  }

  lostPassword(email) {
    return this.getByUsernameOrEmail(email.trim().toLowerCase()).then((user) => {
      if (user && ['active', 'unconfirmed'].includes(user.state)) {
        Object.assign(user, createConfirmation());
        return users.updateConfirmCode(user._id, user.confirmcode, user.confirmexpire).then(() => {
          this.container.get('externalcontact').sendLostPassword(user);
          return true;
        });
      }

      return false;
    })
  }

  removeAll() {
    return users.removeAll();
  }
}
