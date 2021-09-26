export default class EmailConfirmationService {
  constructor(container, logger) {
    this.condoService = container.get('condominium');
    this.estateService = container.get('estate');
    this.userService = container.get('user');
    this.logger = logger;
  }

  sendRegisterConfirmation(user) {
    return new Promise((resolve, reject) => {
      resolve(true);
    });
  }

  sendToUser(userid, model) {
    return this.userService.getById(userid).then((user) => {
      if (user) {
        return this.sendToContact(estate.owner.contact);
      }

      return false;
    });
  }

  sendToEstate(condoid, estateid, model) {
    return this.estateService.getById(condoid, estateid, true).then((estate) => {
      if (estate && estate.owner) {
        return this.sendToContact(estate.owner.contact, model);
      }

      return false;
    });
  }

  sendToAllOwners(condoid, model) {
    return this.condoService.getAllEstates(condoid).then((estates) => {
      estates.forEach(async (estate) => {
        if (estate.owner) {
          await this.sendToContact(estate.owner.contact, model);
        }
      });

      return true;
    });
  }

  sendToContact(contact, model) {

  }
}
