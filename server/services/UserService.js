const monk = require('monk');
const bcrypt = require('bcrypt');
const users = require('../db/users');

export default class UserService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  create(user) {
    if (user.username) {
      user.username = user.username.toLowerCase();
    }
    if (user.contact && user.contact.email) {
      user.contact.email = user.contact.email.toLowerCase();
    }
    if (user.password) {
      user.salt = bcrypt.genSaltSync(10);
      user.password = this.hashPassword(user.password, user.salt);
    }
    user.confirmcode = bcrypt.genSaltSync(10);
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
    return users.getById(monk.id(userid.toString()));
  }

  getByUsernameOrEmail(username, sanitize = true) {
    return users.getByUsernameOrEmail(username).then((user => {
      if (user && sanitize) {
        this.sanitizeOutput(user);
      }
      return user;
    }));
  }

  sanitizeInput(user, isAdmin = false) {
    delete user._id;
    delete user.created;
    delete user.salt;
    delete user.confirmcode;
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
    let offset = offset = (page - 1) * size;

    return users.getAll(offset, size, criteria).then((result) => {
      result.currentPage = page;
      result.totalPages = Math.ceil(result.totalDocs / size)
      return result;
    });
  }

  update(username, user) {
    this.sanitizeInput(user);
    user.username = username;

    return users.update(username, user).then((newuser) => {
      this.container.get('externalcontact').sendRegisterConfirmation(user);
      this.sanitizeOutput(newuser);
      return newuser;
    });
  }

  updateById(userid, user) {
    this.sanitizeInput(user, true);

    return users.updateById(monk.id(userid.toString()), user).then((newuser) => {
      this.sanitizeOutput(newuser);
      return newuser;
    });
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

  changePassword(username, password, newpassword) {
    return users.getByUsernameOrEmail(username, true).then((user) => {
      if (!user || user.state !== 'active' || user.password !== this.hashPassword(password, user.salt)) return false;
        return users.updatePassword(username, this.hashPassword(newpassword, user.salt)).then(() => {
          return true;
        });
    });
  }

  changeState(username, state) {
    return users.updateState(username, state).then(() => {
      return true;
    })
  }

  confirmUser(username, code) {
    return this.getByUsernameOrEmail(username, false).then((user) => {
      if (user && user.state === 'unconfirmed' && user.confirmcode === code) {
        return this.changeState(username, 'active');
      }

      return false;
    })
  }

  removeAll() {
    return users.removeAll();
  }
}
