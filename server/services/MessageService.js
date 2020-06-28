const monk = require('monk');
const messages = require('../db/messages');

export default class MessageService {
  constructor(container) {
    this.container = container;
  }

  getAll(condoid, userid, thread = undefined, limit = 50) {
    return messages.getAll(monk.id(condoid.toString()), monk.id(userid.toString()), thread, limit);
  }

  sendMessage(condoid, fromuser, message, foruser) {
    message.created = new Date();
    message.condo = monk.id(condoid.toString());
    message.fromuser = monk.id(fromuser.toString());
    if (foruser) {
      message.foruser = monk.id(foruser.toString());
    }
    if (!message.thread) {
      message.thread = monk.id().toString();
    }

    return messages.create(message).then((nmessage) => {
      const notif = {
        title: 'notif.newmsg',
        description: 'notif.newmsg_descr',
        condo: condoid,
        icon: 'message',
        label: nmessage.subject,
        route: '/condominium/' + condoid + '/message/' + nmessage.thread + "#" + nmessage._id // TODO: change this to something more generic to work on all clients
      };
      if (nmessage.foruser) {
        notif.user = monk.id(nmessage.foruser.toString());
        this.container.get('notification').pushNotificationToUser(notif);
      } else {
        this.container.get('notification').pushNotificationToAllUsers(notif);
      }
      return nmessage;
    });
  }

  getById(condoid, userid, msgid) {
    return messages.getById(monk.id(condoid.toString()), monk.id(userid.toString()), monk.id(msgid.toString()));
  }

  remove(userid, msgid) {
    return messages.removeById(monk.id(userid.toString()), monk.id(msgid.toString()));
  }
}
