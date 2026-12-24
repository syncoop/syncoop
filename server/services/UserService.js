import { id } from '../db/connection.js';
import bcrypt from 'bcrypt';
import * as users from '../db/users.js';

export default class UserService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async create(user) {
    await users.validatePassword(user.password);
    if (user.username) {
      user.username = user.username.toLowerCase();
    }
    if (user.contact && user.contact.email) {
      user.contact.email = user.contact.email.toLowerCase();
    }
    user.salt = bcrypt.genSaltSync(10);
    user.password = this.hashPassword(user.password, user.salt);
    user.confirmcode = bcrypt.genSaltSync(10);
    user.confirmexpire = new Date();
    user.confirmexpire.setDate(user.confirmexpire.getDate() + 1);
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

  getByUsernameOrEmail(username) {
    return users.getByUsernameOrEmail(username);
  }

  sanitizeInput(user, isAdmin = false) {
    delete user._id;
    delete user.created;
    delete user.salt;
    delete user.confirmcode;
    delete user.confirmexpire;
    if (!isAdmin) {
      delete user.username;
      delete user.state;
      delete user.roles;
    }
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

  update(username, user) {
    this.sanitizeInput(user);
    user.username = username;

    return users.update(username, user);
  }

  updateById(userid, user) {
    this.sanitizeInput(user, true);
    const address = user.contact?.address;
    if (address && !address.street && !address.city && !address.postalcode) {
      user.contact.address = {};
    }

    return users.updateById(id(userid.toString()), user);
  }

  hashPassword(password, salt) {
    return bcrypt.hashSync(password, salt);
  }

  authenticate(username, password) {
    return users.getByUsernameOrEmail(username, true).then((user) => {
      if (!user || user.state !== 'active' || user.password !== this.hashPassword(password, user.salt)) return undefined;
      return user;
    });
  }

  changePassword(username, password, newpassword, resetcode = false) {
    return users.getByUsernameOrEmail(username, true).then(async (user) => {
      if (!user || user.state !== 'active') {
        return false;
      }

      const authorized = (resetcode) ?
        this.isConfirmCodeValid(user, password) :
        user.password === this.hashPassword(password, user.salt);
      if (!authorized) {
        return false;
      }

      await users.validatePassword(newpassword);
      return users.updatePassword(user.username, this.hashPassword(newpassword, user.salt)).then(() => {
        this.container.get('externalcontact').sendPasswordChanged(user);
        return true;
      });
    });
  }

  isConfirmCodeValid(user, code) {
    return !!code && user.confirmcode === code && user.confirmexpire > new Date();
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
    return this.getByUsernameOrEmail(email).then((user) => {
      if (user && user.state === 'active') {
        user.confirmcode = bcrypt.genSaltSync(10);
        user.confirmexpire = new Date();
        user.confirmexpire.setDate(user.confirmexpire.getDate() + 1);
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
