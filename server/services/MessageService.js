import { id } from '../db/connection.js';
import * as messages from '../db/messages.js';

export default class MessageService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid, userid, withRefs = false, thread = undefined, limit = 50, privatemsg = true, globalmsg = true) {
    return messages.getAll(id(condoid.toString()), id(userid.toString()), thread, limit, privatemsg, globalmsg).then(async (msgs) => {
      if (withRefs) {
        const userService = this.container.get('user');
        for (let i = 0; i < msgs.length; ++i) {
          msgs[i].refs = {};
          if (msgs[i].fromuser) {
            msgs[i].refs.fromuser = await userService.getPerson(msgs[i].fromuser, condoid)
          }
          if (msgs[i].foruser) {
            msgs[i].refs.foruser = await userService.getPerson(msgs[i].foruser, condoid)
          }
        }
      }
      return msgs;
    });
  }

  sendMessage(condoid, fromuser, message, foruser) {
    this.logger.info('Sending message from ' + fromuser + ' to ' + foruser);
    message.created = new Date();
    message.condo = id(condoid.toString());
    message.fromuser = id(fromuser.toString());
    // Only the checked one
    delete message.foruser;
    if (foruser) {
      message.foruser = id(foruser.toString());
    }
    if (!message.thread) {
      message.thread = id().toString();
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
        notif.user = id(nmessage.foruser.toString());
        this.container.get('notification').pushNotificationToUser(notif);
      } else {
        this.container.get('notification').pushNotificationToAllUsers(notif);
      }
      return nmessage;
    });
  }

  getById(condoid, userid, msgid) {
    return messages.getById(id(condoid.toString()), id(userid.toString()), id(msgid.toString()));
  }

  remove(userid, msgid) {
    this.logger.info('Removing message #' + msgid);
    return messages.removeById(id(userid.toString()), id(msgid.toString()));
  }
}
