const monk = require('monk');
const bcrypt = require('bcrypt');
const users = require('../db/users');

export default class UserService {
  constructor(container) {
    this.container = container;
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

  sanitizeInput(user) {
    delete user._id;
    delete user.state;
    delete user.created;
    delete user.salt;
  }

  sanitizeOutput(user) {
    delete user.password;
    delete user.salt;
  }

  update(username, user) {
    if (username !== user.username) {
      return Promise.reject("Unauthorized.");
    }
    this.sanitizeInput(user);

    return users.update(username, user).then((newuser) => {
      this.container.get('externalcontact').sendRegisterConfirmation(user);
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
}
