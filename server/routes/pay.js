import { sendError } from './errors.js';
import { createLimiter } from './limits.js';

/** Page of somebody who pays a call for funds or a rent: the token of their link replaces the session. */
export default function (app, container) {
  const payments = container.get('payment');
  const getToken = (req) => req.get('Payment-Token');
  const limits = {
    address: createLimiter({ minutes: 15, limit: 100, key: () => [] }),
    start: createLimiter({ minutes: 60, limit: 20, key: (req) => [String(getToken(req)).slice(0, 24)], shared: true })
  };

  const route = (method, path, task, ...before) => app[method]('/pay' + path, limits.address, ...before, async (req, res) => {
    try {
      const result = await task(await payments.getByToken(getToken(req)), req.body ?? {});
      return result ? res.set('Cache-Control', 'no-store').json(result) : res.sendStatus(404);
    } catch (error) {
      sendError(res, error);
    }
  });

  route('get', '', (link) => payments.getPage(link));
  route('post', '/start', (link, body) => payments.start(link, body), limits.start);
  route('post', '/check', (link, { payment }) => payments.check(link, payment));
}
