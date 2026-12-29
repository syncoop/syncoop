import { notifyCopies } from './notificationCopies.js';
import { id } from '../db/connection.js';
import * as notifications from '../db/notifications.js';

export default class NotificationService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(userid, condoid, readIncluded = false, limit = 50) {
    return notifications.getAll(id(userid.toString()), (condoid) ? id(condoid.toString()) : undefined, readIncluded, limit);
  }

  pushNotificationToUser(notif, withEmail = true) {
    this.logger.info('Pusing notification to user #' + notif.user);
    const users = this.container.get('user');
    return users.getById(notif.user).then((user) => {
      if (user) {
        let unotif = {
          enabled: true,
          email: true
        };
        if (user.notifications) {
          if (notif.category && user.notifications[notif.category]) {
            unotif = user.notifications[notif.category];
          } else {
            unotif = user.notifications['other'];
          }
        }
        if (unotif.enabled) {
          notif.created = new Date();
          notif.read = false;
          if (notif.condo) {
            notif.condo = id(notif.condo.toString());
          }
          return notifications.create(notif).then(async () => {
            if (unotif.email && withEmail) {
              const contact = this.container.get('externalcontact');
              const condo = notif.condo && await this.container.get('condominium').getById(notif.condo);
              contact.sendToUser(user, 'notification', { ...notif, condoname: condo?.name });
              await notifyCopies(contact, user, condo, notif).catch(error => this.logger.error(error));
            }
          });
        }
      } else {
        this.logger.warn('Cannot found user #' + notif.user);
      }
    });
  }

  /** Each user is only notified once. */
  pushNotificationToUsers(userids, notif, withEmail = true) {
    const users = [...new Set(userids.map((userid) => userid.toString()))];
    return Promise.all(users.map((userid) => this.pushNotificationToUser({ ...notif, user: id(userid) }, withEmail)));
  }

  pushNotificationToAllUsers(notif) {
    this.logger.info('Pusing notification to all users');
    notif.created = new Date();
    notif.read = false;
    if (notif.condo) {
      notif.condo = id(notif.condo.toString());
    }
    return this.container.get('condominium').getCurrentOwners(notif.condo, true, false).then((owners) => {
      let pushs = [];
      owners.forEach((owner) => {
        const copy = { user: id(owner.owner) };
        pushs.push(this.pushNotificationToUser(Object.assign(copy, notif)));
      });
      return Promise.all(pushs);
    });
  }

  getById(userid, notifid) {
    return notifications.getById(id(userid.toString()), id(notifid.toString()));
  }

  remove(userid, notifid) {
    this.logger.info('Removing notification #' + notifid);
    return notifications.removeById(id(userid.toString()), id(notifid.toString()));
  }

  markAllAsRead(userid, condoid) {
    this.logger.info('Marking the notifications of user #' + userid + ' as read.');
    return notifications.markAllAsRead(id(userid.toString()), condoid ? id(condoid.toString()) : undefined);
  }

  markAsRead(userid, notifid) {
    this.logger.info('Marking notification #' + notifid + ' as read.');
    return notifications.markAsRead(id(userid.toString()), id(notifid.toString()));
  }
}
