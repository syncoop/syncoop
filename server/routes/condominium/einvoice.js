import { createRouter } from './route.js';

/** Electronic invoices, for a condominium and an SCI. */
export default function (app, container) {
  const einvoices = container.get('einvoice');
  const route = createRouter(app, container, 'einvoices', 'einvoice');

  route('get', '', (condo, { query }) => einvoices.getAll(condo, query.direction));
  route('get', '/accounts', (condo) => einvoices.connectors.getAll(condo._id));
  route('put', '/accounts/:provider', (condo, { provider, body }) => einvoices.saveAccount(condo, provider, body), { action: 'connected' });
  route('delete', '/accounts/:provider', (condo, { provider }) => einvoices.removeAccount(condo, provider), { action: 'disconnected' });
  route('post', '/read', (condo) => einvoices.readNow(condo));
  route('get', '/call/:itemid', (condo, { itemid, query }) => einvoices.getFile(condo, itemid, query.format));
  route('post', '/call/:itemid', (condo, { itemid }) => einvoices.send(condo, itemid), { action: 'sent' });
  route('get', '/:itemid/file', (condo, { itemid }) => einvoices.readFile(condo, itemid));
  route('post', '/:itemid/record', (condo, { itemid, body }) => einvoices.record(condo, itemid, body), { action: 'recorded' });
  route('put', '/:itemid/refuse', (condo, { itemid, body }) => einvoices.refuse(condo, itemid, body), { action: 'refused' });
}
