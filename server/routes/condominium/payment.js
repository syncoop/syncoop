import config from '../../config.js';
import { createRouter } from './route.js';

/** Payment of what is due to a condominium or an SCI. */
export default function (app, container) {
  const payments = container.get('payment');
  const route = createRouter(app, container, 'payments', 'onlinepayment');

  route('get', '', (condo) => payments.getAll(condo));
  route('get', '/options', () => ({ online: config.chargePayments }));
  route('get', '/mine', (condo, { user }) => payments.getOwn(condo, user._id), { everybody: true });
  route('get', '/links', (condo) => payments.getLinks(condo));
  route('get', '/accounts', (condo) => payments.connectors.getAll(condo._id));
  route('put', '/accounts/:provider', (condo, { provider, body }) => payments.saveAccount(condo, provider, body), { action: 'connected' });
  route('delete', '/accounts/:provider', (condo, { provider }) => payments.removeAccount(condo, provider), { action: 'disconnected' });
  route('put', '/:itemid/refresh', (condo, { itemid }) => payments.refreshById(condo, itemid));
}
