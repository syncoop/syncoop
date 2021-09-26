export default class AutoConfirmationService {
  constructor(container, logger) {
    this.userService = container.get('user');
    this.logger = logger;
  }

  sendRegisterConfirmation(user) {
    return new Promise((resolve, reject) => {
      this.userService.changeState(user.username, 'active');
      resolve(true);
    });
  }

  sendToUser(userid, model) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }

  sendToEstate(condoid, estateid, model) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }

  sendToAllOwners(condoid, model) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }

  sendToContact(contact, model) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }
}
