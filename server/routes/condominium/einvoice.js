import { sendError } from '../errors.js';
import { createRouter } from './route.js';

/** Electronic invoices, for a condominium and an SCI. */
export default function (app, container) {
  const einvoices = container.get('einvoice');
  const route = createRouter(app, container, 'einvoices', 'einvoice');

  const organisation = (method, path, task, { action } = {}) => {
    app[method]('/hoa/:hoaid/einvoices' + path, container.get('authentication').authenticateAccessToken,
      (req, res, next) => container.get('hoa').checkHOAPermissions(req, res, next, 'write'), async (req, res) => {
        if (req.hoa.profile !== 'professional' || !req.hoa.siren) return res.sendStatus(404);
        try {
          const result = await task(req.hoa, { ...req.params, body: req.body ?? {}, query: req.query });
          if (result == null || result.deleted === 0) return res.sendStatus(404);
          if (Buffer.isBuffer(result)) return res.type('application/pdf').set('Cache-Control', 'no-store').send(result);
          res.json(result);
          if (action) container.get('track').create({ user: req.user._id, hoa: req.hoa._id, action, objecttype: 'einvoice', objectid: req.params.itemid || result._id || req.hoa._id });
        } catch (error) {
          sendError(res, error);
        }
      });
  };
  for (const register of [route, organisation]) {
    register('get', '', (condo, { query }) => einvoices.getAll(condo, query.direction));
    register('get', '/accounts', (condo) => einvoices.connectors.getAll(condo._id));
    register('put', '/accounts/:provider', (condo, { provider, body }) => einvoices.saveAccount(condo, provider, body), { action: 'connected' });
    register('delete', '/accounts/:provider', (condo, { provider }) => einvoices.removeAccount(condo, provider), { action: 'disconnected' });
    register('post', '/read', (condo) => einvoices.readNow(condo));
    register('get', '/:itemid/file', (condo, { itemid }) => einvoices.readFile(condo, itemid));
    register('put', '/:itemid/refuse', (condo, { itemid, body }) => einvoices.refuse(condo, itemid, body), { action: 'refused' });
  }
  route('get', '/call/:itemid', (condo, { itemid, query }) => einvoices.getFile(condo, itemid, query.format));
  route('post', '/call/:itemid', (condo, { itemid }) => einvoices.send(condo, itemid), { action: 'sent' });
  route('post', '/:itemid/record', (condo, { itemid, body }) => einvoices.record(condo, itemid, body), { action: 'recorded' });
  organisation('post', '/fees', (hoa, { body }) => einvoices.sendFee(hoa, body), { action: 'sent' });
}
