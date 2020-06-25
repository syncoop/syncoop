export default class AutoConfirmationService {
  constructor(container) {
    this.userService = container.get('user');
  }

  sendConfirmation(user) {
    return new Promise((resolve, reject) => {
      this.userService.changeState(user.username, 'active');
      resolve(true);
    });
  }
}
