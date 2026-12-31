import { createRouter } from './route.js';

/** Paid plan of the service, for a condominium or an SCI. */
export default function (app, container) {
  const plan = container.get('plan');
  const route = createRouter(app, container, 'plan', 'planorder');

  route('get', '', (condo, { user }) => plan.getState(condo, user));
  route('post', '/order', (condo, { body, user }) => plan.order(condo, body, user), { action: 'created' });
  route('post', '/order/:itemid/pay', (condo, { itemid, body }) => plan.pay(condo, itemid, body));
  route('put', '/order/:itemid/cancel', (condo, { itemid }) => plan.cancel(condo, itemid), { action: 'canceled' });
  route('put', '/order/:itemid/stop', (condo, { itemid }) => plan.stopRenewal(condo, itemid), { action: 'canceled' });
  route('post', '/check', (condo, { body }) => plan.checkPayment(condo, body.payment));
}
