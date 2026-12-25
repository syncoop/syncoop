import { sendError } from '../errors.js';
import { receiveFile as receive } from './route.js';

/** Invoices of the suppliers, the same for a condominium and an SCI: reading of a file, which is not kept, then its document. */
export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const invoices = container.get('invoice');
  const checkReader = (req, res, next) => (req.permissions.includes('write') || req.permissions.includes('audit') ? next() : res.sendStatus(401));

  app.get('/condominium/:condoid/invoice', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), checkReader, (req, res) => {
    invoices.getSettings(req.condo).then((settings) => res.json(settings)).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/invoice/read', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), receive, (req, res) => {
    invoices.read(req.condo, req.file?.buffer, { local: req.body?.local === 'true' }).then((result) => res.json(result)).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/invoice', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), receive, (req, res) => {
    invoices.save(req.condo, req.file?.buffer, req.body?.name).then((doc) => {
      res.json(doc);
      container.get('track').create({ user: req.user._id, condo: req.params.condoid, action: 'created', objecttype: 'document', objectid: doc._id });
    }).catch((error) => sendError(res, error));
  });
}
