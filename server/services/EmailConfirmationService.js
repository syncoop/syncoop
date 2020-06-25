export default class EmailConfirmationService {
  constructor(container) {
    this.emailService = container.get('user');
  }

  sendConfirmation(user) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }
}
