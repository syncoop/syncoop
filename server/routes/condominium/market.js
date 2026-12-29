import { matchTown } from '../../modules/municipalities.js';
import { createRouter } from './route.js';
import { prices, toId } from '../../db/sci.js';
import { estimateMarket, propertyContext, trend } from '../../services/market.js';
import { InvalidRequestError } from '../../services/errors.js';
import { createLimiter } from '../limits.js';

export default function (app, container) {
  const market = createRouter(app, container, 'market', 'estate');
  const limit = createLimiter({ minutes: 15, limit: 50, key: req => ['market', req.user._id], shared: true });
  const sources = () => container.get('module').getActive('market');
  const localSources = () => container.get('module').getActive('locality');
  market('get', '/locality/enabled', async () => ({ enabled: (await localSources()).length > 0 }), { everybody: true });
  market('get', '/:itemid/locality', async (condo, { itemid }) => {
    const property = await propertyContext(condo, toId(itemid));
    if (!property) return null;
    const services = await localSources();
    const profile = services.find(item => item.lookup && !item.hazards);
    const risks = services.find(item => item.hazards);
    const { city, postalcode, country } = property.address || {};
    if (!services.length || country !== 'FR') return {};
    const result = {};
    const sources = services.filter(item => item.scope === 'address').map(({ id, name, website }) => ({ id, name, website }));
    if (sources.length) {
      result.sources = sources;
      const own = property.ownAddress;
      if (own?.country === 'FR' && own.street && own.postalcode) {
        result.location = [own.street, own.postalcode, own.city].filter(Boolean).join(' ');
      }
    }
    if (!profile && !risks) return result;
    try {
      const town = postalcode && matchTown(await (profile || risks).lookup(postalcode.trim()), city);
      if (!town) return { ...result, reason: 'unknownTown' };
      result.town = profile ? town : { name: town.name, code: town.code };
      if (risks) result.hazards = await risks.hazards(town.code);
    } catch {
      if (result.town) result.hazards = null;
      else result.reason = 'unavailable';
    }
    return result;
  }, { everybody: true, upload: limit });
  market('get', '/:itemid/nearby', async (condo, { itemid }) => {
    const services = (await localSources()).filter(item => item.scope === 'address');
    if (!services.length) return null;
    const property = await propertyContext(condo, toId(itemid));
    if (!property) return null;
    // Never geocode an address borrowed from another entity's linked record.
    const address = property.ownAddress;
    if (address?.country !== 'FR' || !address.street || !address.postalcode) return { reason: 'unknownTown' };
    const geocoder = await container.get('module').getFirst('geocoder');
    if (!geocoder) return { reason: 'noGeocoder' };
    const { street, postalcode, city, country } = address;
    const point = await geocoder.find({ street, postalcode, city, country }, true);
    if (!Number.isFinite(point?.latitude) || !Number.isFinite(point?.longitude) || (point.postcode && point.postcode !== address.postalcode.trim()) || point.score < 0.8) return { reason: 'noPoint' };
    const results = await Promise.allSettled(services.map(service => service.evaluate(point)));
    return {
      label: point.label,
      values: Object.fromEntries(services.map(({ id }, index) => [id, results[index].value ?? null]))
    };
  }, { everybody: true, upload: limit });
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
