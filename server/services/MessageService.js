const monk = require('monk');
const messages = require('../db/messages');

export default class MessageService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid, userid, withRefs = false, thread = undefined, limit = 50, privatemsg = true, globalmsg = true) {
    return messages.getAll(monk.id(condoid.toString()), monk.id(userid.toString()), thread, limit, privatemsg, globalmsg).then(async (msgs) => {
      if (withRefs) {
        const userService = this.container.get('user');
        for (let i = 0; i < msgs.length; ++i) {
          msgs[i].refs = {};
          if (msgs[i].fromuser) {
            msgs[i].refs.fromuser = await userService.getById(msgs[i].fromuser)
          }
          if (msgs[i].foruser) {
            msgs[i].refs.foruser = await userService.getById(msgs[i].foruser)
          }
        }
      }
      return msgs;
    });
  }

  sendMessage(condoid, fromuser, message, foruser) {
    this.logger.info('Sending message from ' + fromuser + ' to ' + foruser);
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
        category: 'message',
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
    this.logger.info('Removing message #' + msgid);
    return messages.removeById(monk.id(userid.toString()), monk.id(msgid.toString()));
  }
}
