const monk = require('monk');
const notifications = require('../db/notifications');

export default class NotificationService {
  constructor(container, logger) {
    this.container = container;
    this.logger = logger;
  }

  getAll(userid, condoid, readIncluded = false, limit = 50) {
    return notifications.getAll(monk.id(userid.toString()), (condoid) ? monk.id(condoid.toString()) : undefined, readIncluded, limit);
  }

  pushNotificationToUser(notif) {
    notif.created = new Date();
    notif.read = false;
    if (notif.condo) {
      notif.condo = monk.id(notif.condo.toString());
    }
    return notifications.create(notif);
  }

  pushNotificationToAllUsers(notif) {
    notif.created = new Date();
    notif.read = false;
    if (notif.condo) {
      notif.condo = monk.id(notif.condo.toString());
    }
    return this.container.get('condominium').getCurrentOwners(notif.condo, true, false).then(async (owners) => {
      let notifs = [];
      owners.forEach((owner) => {
        const copy = { user: monk.id(owner.owner) };
        notifs.push(Object.assign(copy, notif));
      });
      if (notifs.length > 0) {
        return await notifications.create(notifs);
      } else {
        return [];
      }
    });
  }

  getById(userid, notifid) {
    return notifications.getById(monk.id(userid.toString()), monk.id(notifid.toString()));
  }

  remove(userid, notifid) {
    return notifications.removeById(monk.id(userid.toString()), monk.id(notifid.toString()));
  }

  markAsRead(userid, notifid) {
    return notifications.markAsRead(monk.id(userid.toString()), monk.id(notifid.toString()));
  }
}
