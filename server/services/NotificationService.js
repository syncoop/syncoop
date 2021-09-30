const monk = require('monk');
const notifications = require('../db/notifications');

export default class NotificationService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(userid, condoid, readIncluded = false, limit = 50) {
    return notifications.getAll(monk.id(userid.toString()), (condoid) ? monk.id(condoid.toString()) : undefined, readIncluded, limit);
  }

  pushNotificationToUser(notif) {
    const users = this.container.get('user');
    return users.getById(notif.user).then((user) => {
      let unotif = {
        enabled: true,
        email: true
      };
      if (users.notifications) {
        if (notif.category && users.notifications[notif.category]) {
          unotif = users.notifications[notif.category];
        } else {
          unotif = users.notifications['other'];
        }
      }
      if (unotif.enabled) {
        notif.created = new Date();
        notif.read = false;
        if (notif.condo) {
          notif.condo = monk.id(notif.condo.toString());
        }
        return notifications.create(notif).then(() => {
          if (unotif.email) {
            const contact = this.container.get('externalcontact');
            contact.sendToUser(user._id, 'notification', notif);
          }
        });
      }
    });
  }

  pushNotificationToAllUsers(notif) {
    notif.created = new Date();
    notif.read = false;
    if (notif.condo) {
      notif.condo = monk.id(notif.condo.toString());
    }
    return this.container.get('condominium').getCurrentOwners(notif.condo, true, false).then((owners) => {
      let pushs = [];
      owners.forEach((owner) => {
        const copy = { user: monk.id(owner.owner) };
        pushs.push(this.pushNotificationToUser(Object.assign(copy, notif)));
      });
      return Promise.all(pushs);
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
