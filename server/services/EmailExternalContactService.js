const Email = require('email-templates');
const config = require('../config.js');

export default class EmailConfirmationService {
  constructor(container) {
    this.condoService = container.get('condominium');
    this.estateService = container.get('estate');
    this.userService = container.get('user');
    this.logger = container.get('logger');
    this.email = new Email({
      message: {
        from: config.email.from
      },
      // uncomment below to send emails in development/test env:
      // send: true
      transport: {
        jsonTransport: true
      },
      i18n: {
        logger: this.logger
      }
    });
  }

  sendRegisterConfirmation(user) {
    return this.sendToUser(user._id, 'confirmregister', {
      locale: 'en',
      firstname: user.contact.firstname,
      link: process.env.WEBSITE_ROOT + '/confirm/' + encodeURIComponent(user.username) + '/' + encodeURIComponent(user.confirmcode)
    });
  }

  sendToUser(userid, model, locals) {
    return this.userService.getById(userid).then((user) => {
      if (user) {
        return this.send(user.contact.email, model, locals);
      }

      return false;
    });
  }

  sendToEstate(condoid, estateid, model, locals) {
    return this.estateService.getById(condoid, estateid, true).then((estate) => {
      if (estate && estate.owner) {
        return this.sendToContact(estate.owner.contact, model, locals);
      }

      return false;
    });
  }

  sendToAllOwners(condoid, model, locals) {
    return this.condoService.getAllEstates(condoid).then((estates) => {
      estates.forEach(async (estate) => {
        if (estate.owner) {
          await this.sendToContact(estate.owner.contact, model, locals);
        }
      });

      return true;
    });
  }

  sendToContact(contact, model, locals) {
    return this.send(contact.email, model, locals);
  }

  send(toemail, model, locals) {
    return this.email.send({
      template: model,
      message: {
        to: toemail
      },
      locals: locals
    });
  }
}
