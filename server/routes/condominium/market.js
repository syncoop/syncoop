import { createRouter } from './route.js';
import { prices, toId } from '../../db/sci.js';
import { estimateMarket, propertyContext, trend } from '../../services/market.js';
import { InvalidRequestError } from '../../services/errors.js';
import { createLimiter } from '../limits.js';

export default function (app, container) {
  const market = createRouter(app, container, 'market', 'estate');
  const limit = createLimiter({ minutes: 15, limit: 50, key: req => ['market', req.user._id], shared: true });
  const sources = () => container.get('module').getActive('market');
  market('get', '/:itemid', async (condo, { itemid, query }) => {
    const property = await propertyContext(condo, toId(itemid));
    if (!property) return null;
    const { history, address, type } = property;
    const modules = await sources();
    const results = {};
    for (const service of modules.filter(item => ['building', 'yield'].includes(item.method))) {
      try {
        results[service.method] = await service.evaluate(property, container);
      } catch (error) {
        container.get('logger').warn('Market method ' + service.id + ' failed: ' + error.message);
        results[service.method] = { reason: 'unavailable' };
      }
    }
    const summary = query.estimate === '1' ? await estimateMarket(modules, property, results.building) : undefined;
    return {
      summary,
      history, type, city: address?.city, postcode: address?.country === 'FR' ? address.postalcode : undefined,
      enabled: modules.some(service => service.sales), indexed: modules.some(service => service.method === 'index'), results
    };
  });
  market('post', '/:itemid/index', async (condo, { itemid, body }) => {
    const service = (await sources()).find(item => item.method === 'index');
    if (!service) return null;
    const context = await propertyContext(condo, toId(itemid));
    if (!context) return null;
    const postcode = body.postcode || context.address?.postalcode;
    if (postcode && !/^\d{5}$/.test(String(postcode))) throw new InvalidRequestError('Invalid postal code.');
    const city = typeof body.city === 'string' ? body.city : postcode === context.address?.postalcode ? context.address?.city : undefined;
    return service.evaluate({
      type: body.type || context.type, history: context.history,
      address: { city, country: context.address?.country || 'FR', postalcode: String(postcode || '') }
    });
  }, { upload: limit });
  market('post', '/:itemid/prices', async (condo, { itemid, body }) => {
    const estate = toId(itemid);
    if (condo.type === 'sci') return null;
    const context = await propertyContext(condo, estate);
    if (!context) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date)) throw new InvalidRequestError('Invalid acquisition date.');
    const values = prices.validate({ condo: condo._id, estate, price: body.price, date: body.date });
    if (values.date.toISOString().slice(0, 10) !== body.date || context.history.some(item => +item.date === +values.date)) throw new InvalidRequestError('Invalid or duplicate acquisition date.');
    return prices.create(values);
  }, { action: 'updated' });
  market('delete', '/:itemid/prices/:key', (condo, { itemid, key }) => prices.remove(condo._id, { estate: toId(itemid), _id: toId(key) }), { action: 'updated' });
  market('post', '/:itemid/search', async (condo, { itemid, body }) => {
    const service = (await sources()).find(item => item.sales);
    if (!service) return null;
    const property = await propertyContext(condo, toId(itemid));
    if (!property) return null;
    if (!body.code) return service.towns(String(body.postcode));
    return trend(await service.sales(String(body.code)), body.type || property.type, property.history[0], property.area, String(body.code));
  }, { upload: limit });
}
