export default class AutoExternalContactService {
  constructor(container) {
    this.userService = container.get('user');
    this.logger = container.get('logger');
  }

  check() {
    return Promise.resolve(true);
  }

  close() {
    return Promise.resolve();
  }

  sendRegisterConfirmation(user) {
    return new Promise((resolve, reject) => {
      this.userService.changeState(user.username, 'active');
      resolve(true);
    });
  }

  sendLostPassword(user) {
    return new Promise((resolve, reject) => {
      resolve(false);
    });
  }

  async sendNewEmail(user, email, code) {
    await this.userService.confirmNewEmail(code);
  }

  sendPasswordChanged(user) {
    return new Promise((resolve, reject) => {
      resolve(false);
    });
  }

  sendSecurityChange() {
    return Promise.resolve(undefined);
  }

  sendLoginCode() {
    return Promise.resolve(undefined);
  }

  canSend() {
    return false;
  }

  sendRepresentative() {
    return Promise.resolve(undefined);
  }

  sendToUser(user, model, locals) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }

  sendToEstate(condoid, estateid, model, locals) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }

  sendToAllOwners(condoid, model, locals) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }

  sendToContact(contact, model, locals) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }
}
