import { sendError } from './errors.js';

/** Orders of the paid plan, for the operator of the service. */
export default function (app, container) {
  const plan = container.get('plan');
  const authService = container.get('authentication');

  const route = (method, path, task) => app[method]('/plan' + path, authService.authenticateAccessToken, authService.checkIsAdmin, async (req, res) => {
    try {
      const result = await task({ ...req.params, body: req.body ?? {} });
      if (!result) {
        return res.sendStatus(404);
      }
      return Buffer.isBuffer(result) ? res.contentType('application/pdf').send(result) : res.json(result);
    } catch (error) {
      sendError(res, error);
    }
  });

  route('get', '/orders', () => plan.getAllOrders());
  route('put', '/order/:orderid/receive', ({ orderid, body }) => plan.confirmTransfer(orderid, body));
  route('put', '/order/:orderid/refund', ({ orderid }) => plan.confirmRefund(orderid));
  route('get', '/order/:orderid/:type', ({ orderid, type }) => plan.getFile(orderid, type));
}
