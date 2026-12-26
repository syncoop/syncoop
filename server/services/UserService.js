import { id } from '../db/connection.js';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import config from '../config.js';
import * as users from '../db/users.js';
import { RuleError } from './errors.js';
import * as totp from './totp.js';

const DAY = 24 * 3600 * 1000;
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
    if (user.username) {
      user.username = user.username.toLowerCase();
    }
    if (user.contact && user.contact.email) {
      user.contact.email = user.contact.email.toLowerCase();
    }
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

    return users.create(user).then((user) => {
      this.container.get('externalcontact').sendRegisterConfirmation(user);
      this.sanitizeOutput(user);
      return user;
    });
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
    if (!user) {
      return user;
    }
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

  /** To add somebody: their username is not enough, as it is easy to guess. */
  getByEmail(email) {
    return typeof email === 'string' && email.includes('@') ? users.getByUsernameOrEmail(email.trim().toLowerCase()) : null;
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

  /**
   * Profile changed by the user. Several rights are found from the email address, so a new one is only used once its owner confirmed it.
   */
  async update(username, { contact, language, notifications }) {
    const current = await this.getByUsernameOrEmail(username);
    const email = typeof contact?.email === 'string' ? contact.email.trim().toLowerCase() : undefined;
    const isChanged = !!email && email !== current.contact.email;
    const values = { ...(contact && { contact: { ...contact, email: current.contact.email } }), ...(language && { language }), ...(notifications && { notifications }) };
    const result = await users.update(username, values);
    if (!isChanged) {
      return result;
    }
    users.validateEmail(email);
    if (await this.getByUsernameOrEmail(email)) {
      throw new RuleError('user_exists', 'This email address is already used.');
    }
    const { confirmcode: code, confirmexpire: expires } = createConfirmation();
    await users.setNewEmail(current._id, { email, code, expires });
    this.container.get('externalcontact').sendNewEmail(current, email, code);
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

  async changePassword(username, password, newpassword, resetcode = false) {
    const user = await users.getByUsernameOrEmail(username, true);
    if (!user || user.state !== 'active') {
      return false;
    }
    if (!(resetcode ? this.isConfirmCodeValid(user, password) : await this.authenticate(username, password))) {
      return false;
    }
    await users.validatePassword(newpassword);
    // The other sessions are closed
    await users.updatePassword(user.username, await this.hashPassword(newpassword, user.salt));
    this.container.get('externalcontact').sendPasswordChanged(user);
    return true;
  }

  /** The application is only used once a first code proved that it works. */
  async prepareTwoFactor(userid) {
    const user = await users.getById(id(userid.toString()), true);
    if (user.twofactor?.enabled) {
      throw new RuleError('twofactor_enabled', 'The two-step sign-in is already enabled.');
    }
    const secret = totp.createSecret();
    await users.setTwoFactor(user._id, { secret });
    return { secret, uri: totp.getUri(secret, user.contact.email) };
  }

  /** Returns the recovery codes: only their hash is kept. */
  async enableTwoFactor(userid, code) {
    const user = await users.getById(id(userid.toString()), true);
    const counter = user.twofactor && !user.twofactor.enabled ? totp.verifyCode(user.twofactor.secret, String(code ?? '').trim()) : undefined;
    if (!counter) {
      throw new RuleError('twofactor_code', 'The code is not valid.');
    }
    const recovery = totp.createRecoveryCodes();
    await users.setTwoFactor(user._id, { secret: user.twofactor.secret, enabled: new Date(), counter, recovery: recovery.map(totp.hashRecoveryCode) });
    return { recovery };
  }

  /** Code of the application, or one of the recovery codes. Each one is accepted once. */
  async checkTwoFactor(user, code) {
    const { secret, counter: last } = user.twofactor;
    const text = String(code ?? '').replace(/\s/g, '');
    const counter = /^\d{6}$/.test(text) ? totp.verifyCode(secret, text, last) : undefined;
    return counter ? users.useCode(user._id, counter) : users.useRecoveryCode(user._id, totp.hashRecoveryCode(text));
  }

  async disableTwoFactor(userid, password, code) {
    const user = await users.getById(id(userid.toString()), true);
    if (!user.twofactor?.enabled) {
      return false;
    }
    if (!await this.authenticate(user.username, password) || !await this.checkTwoFactor(user, code)) {
      throw new RuleError('twofactor_code', 'The password or the code is not valid.');
    }
    await users.setTwoFactor(user._id);
    return true;
  }

  /** By an administrator, for somebody who lost their phone and their recovery codes. */
  async resetTwoFactor(userid) {
    await users.setTwoFactor(id(userid.toString()));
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

  confirmUser(username, code) {
    return users.getByUsernameOrEmail(username, true).then((user) => {
      if (user && user.state === 'unconfirmed' && this.isConfirmCodeValid(user, code)) {
        return this.changeState(username, 'active');
      }

      return false;
    })
  }

  lostPassword(email) {
    return this.getByUsernameOrEmail(email.trim().toLowerCase()).then((user) => {
      if (user && user.state === 'active') {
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
