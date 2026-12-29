import { manageCopies, answerCopy } from '../../services/notificationCopies.js';
import { createLimiter } from '../limits.js';
import { sendError } from '../errors.js';
import estatesetRoutes from './estateset.js';
import marketRoutes from './market.js';
import estateRoutes from './estate.js';
import documentRoutes from './document.js';
import userRoutes from './user.js';
import messageRoutes from './message.js';
import meetingRoutes from './meeting.js';
import accountingRoutes from './accounting/index.js';
import expenseRoutes from './expense.js';
import budgetRoutes from './budget.js';
import fundraisingRoutes from './fundraising.js';
import fundingRoutes from './funding.js';
import sciRoutes from './sci.js';
import sharekeyRoutes from './sharekey.js';
import bankRoutes from './bank.js';
import importRoutes from './import.js';
import mailRoutes from './mail.js';
import signatureRoutes from './signature.js';
import paymentRoutes from './payment.js';
import einvoiceRoutes from './einvoice.js';
import invoiceRoutes from './invoice.js';
import pictureRoutes from './picture.js';
import planRoutes from './plan.js';
import registerRoutes from './register.js';
import managementRoutes from './management.js';
import taskRoutes from './task.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');

  const invites = createLimiter({ minutes: 60, limit: 10, shared: true, key: req => [req.user._id] });
  for (const method of ['get', 'post', 'delete']) {
    app[method]('/condominium/:condoid/copies' + (method === 'delete' ? '/:copy' : ''), authService.authenticateAccessToken,
      (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'participate'), ...(method === 'post' ? [invites] : []),
      (req, res) => manageCopies(container, req).then(rows => res.set('Cache-Control', 'no-store').json(rows)).catch(error => sendError(res, error)));
  }
  app.post('/copies', createLimiter({ minutes: 15, limit: 60, key: () => [] }), (req, res) => {
    answerCopy(req.body || {}).then(ok => res.json({ ok })).catch(error => sendError(res, error));
  });

  const track = function (req, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'condominium',
      objectid: req.params.condoid
    });
  }

  app.get('/condominium/:condoid/properties', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    if (req.query.withRefs) {
      condominiums.getCondoExtendedInfo(req.condo, req.user._id, req.permissions).then(() => {
        res.json(req.condo);
      }).catch((error) => sendError(res, error));
    } else {
      res.json(req.condo);
    }
  });

  // The co-owners can't access the association itself, but its address is on their fundraising calls
  app.get('/condominium/:condoid/hoa', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    container.get('hoa').getById(req.condo.hoa).then((hoa) => {
      if (hoa == null) return res.sendStatus(404);
      const { _id, name, address, look } = hoa;
      res.json({ _id, name, address, look, ...(hoa.profile === 'professional' && { profile: hoa.profile }) });
    }).catch((error) => sendError(res, error));
  });

  /** The other members see the phone number and the postal address of the user, or not anymore. */
  app.put('/condominium/:condoid/sharing', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    container.get('user').setSharing(req.user._id, req.condo._id, req.body?.shared).then((result) => res.json(result)).catch((error) => sendError(res, error));
  });

  app.get('/condominium/list', authService.authenticateAccessToken, (req, res) => {
    condominiums.getAll(req.user).then((condos) => container.get('picture').addCovers(condos)).then((condos) => {
      res.json(condos);
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/properties', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    // TODO: allow permissions change
    // req.body.users = req.condo.users;
    condominiums.update(req.params.condoid, req.body).then((condo) => {
      res.json(condo);
      track(req, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    condominiums.remove(req.params.condoid).then((removal) => {
      res.json(removal);
      track(req, 'removed');
    }).catch((error) => sendError(res, error));
  });

  estatesetRoutes(app, container);
  estateRoutes(app, container);
  marketRoutes(app, container);
  documentRoutes(app, container);
  userRoutes(app, container);
  messageRoutes(app, container);
  meetingRoutes(app, container);
  accountingRoutes(app, container);
  expenseRoutes(app, container);
  budgetRoutes(app, container);
  fundraisingRoutes(app, container);
  fundingRoutes(app, container);
  sciRoutes(app, container);
  sharekeyRoutes(app, container);
  bankRoutes(app, container);
  importRoutes(app, container);
  mailRoutes(app, container);
  signatureRoutes(app, container);
  paymentRoutes(app, container);
  einvoiceRoutes(app, container);
  invoiceRoutes(app, container);
  pictureRoutes(app, container);
  planRoutes(app, container);
  registerRoutes(app, container);
  managementRoutes(app, container);
  taskRoutes(app, container);
}
