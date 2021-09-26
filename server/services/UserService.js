const monk = require('monk');
const bcrypt = require('bcrypt');
const users = require('../db/users');

export default class UserService {
  constructor(container, logger) {
    this.container = container;
    this.logger = logger;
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
    user.state = 'unconfirmed';
    user.roles = [ 'ROLE_USER' ];
    user.created = new Date();

    return users.create(user).then((user) => {
      this.sanitizeOutput(user);
      this.container.get('externalcontact').sendRegisterConfirmation(user);
      return user;
    });
  }

  getById(userid) {
    return users.getById(monk.id(userid.toString()));
  }

  getByUsernameOrEmail(username) {
    return users.getByUsernameOrEmail(username);
  }

  sanitizeInput(user, isAdmin = false) {
    delete user._id;
    delete user.created;
    delete user.salt;
    if (!isAdmin) {
      delete user.username;
      delete user.state;
      delete user.roles;
    }
  }

  sanitizeOutput(user) {
    delete user.password;
    delete user.salt;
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

  removeAll() {
    return users.removeAll();
  }
}
