import { createLimiter } from '../limits.js';
import { createRouter } from './route.js';

/** Electronic signature of the documents: the same for a condominium and an SCI. Only for the managers and the accountants, as it shows the addresses. */
export default function (app, container) {
  const service = container.get('signature');
  const route = createRouter(app, container, 'signatures', 'signature');
  // Each one sends an email
  const requests = createLimiter({ minutes: 60, limit: 30, key: (req) => ['signatures', req.user._id], shared: true });
  const reminders = createLimiter({ minutes: 60, limit: 5, key: (req) => ['signature', req.params.itemid, req.params.key], shared: true });
  route('get', '', (condo, { query }) => service.getAll(condo, query.document));
  route('get', '/document/:docid', (condo, { docid }) => service.getOptions(condo, docid));
  route('post', '', (condo, { body, user }) => service.create(condo, user, body), { action: 'created', upload: requests });
  route('get', '/:itemid/:type', (condo, { itemid, type }) => (['original', 'record'].includes(type) ? service.readFile(condo, itemid, type) : null));
  route('post', '/:itemid/signer/:key', (condo, { itemid, key, body, user }) => service.signOnDevice(condo, itemid, key, user, body), { action: 'signed' });
  route('post', '/:itemid/signer/:key/reminder', (condo, { itemid, key }) => service.remind(condo, itemid, key), { action: 'reminded', upload: reminders });
  route('put', '/:itemid/cancel', (condo, { itemid }) => service.cancel(condo, itemid), { action: 'canceled' });
  route('put', '/:itemid/refresh', (condo, { itemid }) => service.refresh(condo, itemid));
}
