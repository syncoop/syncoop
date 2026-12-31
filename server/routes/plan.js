import { sendError } from './errors.js';
import Joi from 'joi';
import config from '../config.js';

/** Orders of the paid plan, for the operator of the service. */
export default function (app, container) {
  const plan = container.get('plan');
  const authService = container.get('authentication');

  // Public estimator. No organisation IDs, buyer details or provider configuration.
  const count = Joi.number().integer().min(0).max(1000000).default(0);
  const premium = Joi.object({ level: Joi.valid('premium').required(), people: count }).required();
  const portfolio = premium.keys({ lot: count, rental: count });
  const pro = Joi.object({
    level: Joi.valid('pro'),
    people: count, entities: count, lot: count, rental: count, collaborator: count,
    activities: Joi.array().items(Joi.string().valid('syndic', 'management', 'letting')).unique().min(1).max(3).required()
  }).required();
  app.get('/plan/pricing', async (req, res) => {
    try {
      res.json(await plan.publicPricing());
    } catch (error) {
      sendError(res, error);
    }
  });
  app.post('/plan/estimate', (req, res) => {
    const single = req.body?.level === 'premium';
    if (!config.plan || (!single && !config.plan.pro)) return res.sendStatus(404);
    const schema = single ? (config.plan.units ? portfolio : premium) : pro;
    const { error, value } = schema.validate(req.body, { convert: false });
    if (error || (!config.plan.units && value.rental && !value.activities.includes('management'))) return res.sendStatus(400);
    res.json(plan.quote(plan.getOffer(single ? {} : { type: 'hoa', professional: true }), value));
  });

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
