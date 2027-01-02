import { prepareFile } from './files.js';
import { InvalidRequestError } from './errors.js';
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

  async withNames(rows) {
    const people = [...new Map(rows.flatMap(row => [row.fromuser, row.foruser]).filter(Boolean).map(user => [String(user), user])).values()];
    if (!people.length) return rows;
    const users = await this.container.get('user').getPeople(people, rows[0].condo);
    const names = new Map(users.map(({ _id, contact }) => [String(_id), [contact.firstname, contact.lastname].filter(Boolean).join(' ')]));
    return rows.map(row => ({ ...row, sender: names.get(String(row.fromuser)), recipient: names.get(String(row.foruser)) }));
  }

  async conversations(condo, actor, query) {
    return this.withNames(await messages.conversations(id(String(condo)), id(String(actor)), cursor(query),
      query.private !== 'false', query.global !== 'false', query.q, query.state));
  }

  async conversation(condo, actor, thread, query) {
    const rows = await messages.conversation(id(String(condo)), id(String(actor)), thread, cursor(query));
    return { more: rows.length > 30, rows: await this.withNames(rows.slice(0, 30).reverse()) };
  }

  async mark(condo, user, message, state) {
    if (!['read', 'unread', 'done', 'archived'].includes(state) ||
        !await messages.mark(id(condo), id(String(user)), id(message), state)) throw new InvalidRequestError('Unknown message.');
    return { state };
  }

  attachment(condo, user, message) {
    return messages.attachment(id(condo), id(String(user)), id(message));
  }

  async sendMessage(condoid, fromuser, message, foruser, upload) {
    if (!message || typeof message.text !== 'string' || !message.text.trim()) throw new InvalidRequestError('Missing message.');
    if (message.thread) {
      if (typeof message.thread !== 'string') throw new InvalidRequestError('Invalid thread.');
      const [last] = await messages.conversation(id(String(condoid)), id(String(fromuser)), message.thread, {}, 1);
      const peer = last?.foruser && (String(last.fromuser) === String(fromuser) ? last.foruser : last.fromuser);
      if (!last || String(peer) !== String(foruser)) throw new InvalidRequestError('Invalid thread.');
      message.subject = last.subject;
    }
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

    delete message.attachment;
    if (upload?.size > 5 * 1024 * 1024) throw new InvalidRequestError('File exceeds 5 MB.');
    const file = upload && await prepareFile(upload.buffer, ['pdf', 'jpg']);
    if (file) message.attachment = file.filetype;
    return messages.create(message, file).then((nmessage) => {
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

  remove(condo, userid, msgid) {
    this.logger.info('Removing message #' + msgid);
    return messages.removeById(id(String(condo)), id(userid.toString()), id(msgid.toString()));
  }
}

export function cursor(query) {
  if (!query.before) return {};
  if (typeof query.before !== 'string' || !/^[a-f0-9]{24}$/.test(query.before)) throw new InvalidRequestError('Invalid cursor.');
  return { _id: { $lt: id(query.before) } };
}
