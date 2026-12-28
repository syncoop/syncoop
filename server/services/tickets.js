import db, { id } from '../db/connection.js';
import { InvalidRequestError } from './errors.js';

const store = db.get('supportTickets');
store.createIndex({ user: 1, updated: -1 });
store.createIndex({ updated: -1 });
store.createIndex({ updated: 1 }, { expireAfterSeconds: 365 * 86400, partialFilterExpression: { closed: true } });

function text(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new InvalidRequestError('Invalid ticket.');
  return value.trim();
}

async function notify(container, ticket, operator) {
  const recipients = operator ? [ticket.user] : (await db.get('users').find({ roles: 'ROLE_ADMIN', state: 'active' }, { projection: { _id: 1 } })).map(item => item._id);
  await container.get('notification').pushNotificationToUsers(recipients, {
    title: 'ops.support', description: 'ops.ticketChanged', icon: 'lifebuoy', category: 'other',
    label: '#' + ticket._id, route: (operator ? '/user' : '/admin') + '/support'
  }, false);
}

export async function tickets(req, container, operator) {
  const user = id(req.user._id);
  const scope = operator ? {} : { user };
  const key = req.params.ticketid;
  if (req.method === 'GET' && !key) {
    return store.find(scope, { sort: { updated: -1 }, projection: { messages: 0 } });
  }
  const filter = { ...scope, _id: id(key) };
  const current = key && await store.findOne(filter);
  if (key && !current) throw Object.assign(new Error('Unknown ticket.'), { status: 404 });
  if (req.method === 'GET') return current;
  const updated = new Date();
  const body = req.body || {};
  const message = { operator, date: updated };
  if (body.closed !== undefined && key) {
    if (typeof body.closed !== 'boolean') throw new InvalidRequestError('Invalid state.');
    message.closed = body.closed;
  } else {
    message.text = text(body.text, 4000);
  }
  const ticket = await db.transaction(async () => {
    if (!key) return store.insert({ user, subject: text(body.subject, 140), closed: false, updated, messages: [message] });
    const result = await store.update({ ...filter, closed: body.closed === undefined ? false : !body.closed }, {
      $push: { messages: message }, $set: { updated, closed: body.closed ?? false }
    });
    if (!result.matched) throw new InvalidRequestError('Ticket state changed.');
    return store.findOne(filter);
  });
  await notify(container, ticket, operator).catch(error => container.get('logger').error(error));
  return ticket;
}
