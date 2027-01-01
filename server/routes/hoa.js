import { Connectors } from '../services/connectors.js';
import { officeRoutes } from './office.js';
import { pendingTransfers, requestTransfer, decideTransfer } from '../services/transfers.js';
import { allocate } from '../services/subscriptions.js';
import config from '../config.js';
import { getOrganisation } from '../services/PlanService.js';
import { receiveFile } from './condominium/route.js';
import { sendError } from './errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const hoas = container.get('hoa');
  officeRoutes(app, container);

  const owner = (req, res, next) => hoas.checkHOAWritePermissions(req, res, next);
  app.get('/hoa/transfers', authService.authenticateAccessToken, (req, res) => {
    pendingTransfers(req.user).then(rows => res.json(rows)).catch(error => sendError(res, error));
  });
  app.post('/hoa/:hoaid/transfers', authService.authenticateAccessToken, owner, (req, res) => {
    requestTransfer(req.hoa, req.user, req.body || {}).then(result => res.json(result)).catch(error => sendError(res, error));
  });
  app.put('/hoa/:hoaid/transfers/:request', authService.authenticateAccessToken, owner, (req, res) => {
    decideTransfer(req.hoa, req.user, req.params.request, req.body?.state).then(result => res.json(result)).catch(error => sendError(res, error));
  });

  const trackHOA = function (req, hoa, action) {
    container.get('track').create({
      user: req.user._id,
      action: action,
      objecttype: 'hoa',
      objectid: hoa
    });
  }

  const trackCondo = function (req, condo, action) {
    container.get('track').create({
      user: req.user._id,
      condo: condo,
      action: action,
      objecttype: 'condominium',
      objectid: condo
    });
  }

  app.get('/hoa/all', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    hoas.listOrganisations().then((items) => res.json(items)).catch((error) => sendError(res, error));
  });

  app.get('/hoa/list', authService.authenticateAccessToken, (req, res) => {
    hoas.getAllByUser(req.user._id).then((hoas) => {
      res.json(req.query.options === 'true' ? { hoas, personalEnabled: config.personalOrganization } : hoas);
    }).catch((error) => sendError(res, error));
  });

  app.put('/hoa/personal', authService.authenticateAccessToken, async (req, res) => {
    try {
      const { _id, created } = await hoas.ensurePersonal(req.user._id, req.body ?? {});
      res.json({ _id });
      if (created) trackHOA(req, _id, 'created');
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/hoa', authService.authenticateAccessToken, (req, res) => {
    hoas.create(req.user._id, req.body).then(async (hoa) => {
      res.json(hoa);
      trackHOA(req, hoa._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.put('/hoa/:hoaid/processing', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.acceptProcessing(req.hoa, req.user._id, req.body?.version).then((updated) => {
      res.json(updated);
      trackHOA(req, req.params.hoaid, 'processing');
    }).catch((error) => sendError(res, error));
  });

  app.put('/hoa/:hoaid/twofactor', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.setTwoFactor(req.hoa, req.user, req.body?.required).then((updated) => {
      res.json(updated);
      trackHOA(req, req.params.hoaid, 'twofactor');
    }).catch((error) => sendError(res, error));
  });

  app.put('/hoa/:hoaid/look', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), receiveFile, (req, res) => {
    hoas.setLook(req.hoa, req.body ?? {}, req.file?.buffer).then((look) => {
      res.json(look);
      trackHOA(req, req.params.hoaid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.get('/hoa/:hoaid', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'read'), (req, res) => {
    res.json(req.hoa);
  });

  app.get('/hoa/:hoaid/properties', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'read'), (req, res) => {
    res.json(req.hoa);
  });

  app.post('/hoa/:hoaid/properties', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.update(req.params.hoaid, req.body).then((hoa) => {
      res.json(hoa);
      trackHOA(req, req.params.hoaid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/hoa/:hoaid', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.remove(req.params.hoaid).then((removal) => {
      res.json(removal);
      trackHOA(req, req.params.hoaid, 'removed');
    }).catch((error) => sendError(res, error));
  });

  app.get('/hoa/:hoaid/managers', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'read'), (req, res) => {
    hoas.getManagers(req.params.hoaid).then((managers) => {
      res.json(managers);
    }).catch((error) => sendError(res, error));
  });

  app.post('/hoa/:hoaid/manager', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.addManager(req.hoa, req.body?.email, req.body?.role, req.body?.restricted).then((managers) => {
      res.json(managers);
      trackHOA(req, req.params.hoaid, 'manageradded');
    }).catch((error) => sendError(res, error));
  });

  app.put('/hoa/:hoaid/manager/:userid', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.setManagerRole(req.hoa, req.params.userid, req.body?.role).then((managers) => {
      if (managers == null) return res.sendStatus(404);
      res.json(managers);
      trackHOA(req, req.params.hoaid, 'managerchanged');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/hoa/:hoaid/manager/:userid', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.removeManager(req.hoa, req.params.userid).then((managers) => {
      if (managers == null) return res.sendStatus(404);
      res.json(managers);
      trackHOA(req, req.params.hoaid, 'managerremoved');
    }).catch((error) => sendError(res, error));
  });

  app.post('/hoa/:hoaid/condominium', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    hoas.createCondominium(req.params.hoaid, req.body).then(async (condo) => {
      res.json(condo);
      trackCondo(req, condo._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.post('/hoa/:hoaid/sci', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
    container.get('sci').create(req.params.hoaid, req.body ?? {}, req.user._id).then((condo) => {
      res.json(condo);
      trackCondo(req, condo._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.put('/hoa/:hoaid/condominium/:condoid/restore', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), async (req, res) => {
    try {
      const condo = (await hoas.getAllCondominiums(req.params.hoaid, true)).find(({ _id }) => _id.toString() === req.params.condoid);
      if (!condo) {
        return res.sendStatus(404);
      }
      res.json(await allocate(req.hoa._id, 'entities', () => container.get('condominium').restore(condo._id)));
      trackCondo(req, condo._id, 'restored');
    } catch (error) {
      sendError(res, error);
    }
  });

  // The accounts of these providers are paid by the organisation: only its owner changes them
  const ai = new Connectors('aiprovider', container);
  for (const kind of ['mail', 'signature', 'pdfsign', 'sms', 'aiprovider']) {
    const getConnectors = () => kind === 'aiprovider' ? ai : container.get(kind).connectors;

    app.get('/hoa/:hoaid/' + kind, authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
      getConnectors().getAll(req.hoa._id).then((list) => res.json(list)).catch((error) => sendError(res, error));
    });

    app.put('/hoa/:hoaid/' + kind + '/:provider', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
      getConnectors().save(req.hoa._id, req.params.provider, req.body ?? {}).then((saved) => {
        if (saved == null) return res.sendStatus(404);
        res.json(saved);
        trackHOA(req, req.params.hoaid, kind + 'connected');
      }).catch((error) => sendError(res, error));
    });

    app.delete('/hoa/:hoaid/' + kind + '/:provider', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), (req, res) => {
      getConnectors().remove(req.hoa._id, req.params.provider).then((removal) => {
        if (removal.deleted === 0) return res.sendStatus(404);
        res.json(removal);
        trackHOA(req, req.params.hoaid, kind + 'disconnected');
      }).catch((error) => sendError(res, error));
    });
  }

  // The plan is paid by the organisation: only its owner orders it
  const planRoute = (method, path, task, action = undefined) => app[method]('/hoa/:hoaid/plan' + path, authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'write'), async (req, res) => {
    try {
      const result = await task(getOrganisation(req.hoa), { ...req.params, body: req.body ?? {}, user: req.user });
      if (!result) {
        return res.sendStatus(404);
      }
      if (Buffer.isBuffer(result)) {
        return res.contentType('application/pdf').send(result);
      }
      res.json(result);
      if (action) {
        trackHOA(req, req.params.hoaid, action);
      }
    } catch (error) {
      sendError(res, error);
    }
  });
  const plan = container.get('plan');
  planRoute('get', '', (hoa) => plan.getState(hoa));
  planRoute('post', '/order', (hoa, { body, user }) => plan.order(hoa, body, user), 'planordered');
  planRoute('post', '/order/:orderid/pay', (hoa, { orderid, body }) => plan.pay(hoa, orderid, body));
  planRoute('put', '/order/:orderid/cancel', (hoa, { orderid }) => plan.cancel(hoa, orderid), 'plancanceled');
  planRoute('get', '/order/:orderid/:type', (hoa, { orderid, type }) => plan.getFile(orderid, type, hoa));
  planRoute('put', '/order/:orderid/stop', (hoa, { orderid }) => plan.stopRenewal(hoa, orderid), 'plancanceled');
  planRoute('post', '/check', (hoa, { body }) => plan.checkPayment(hoa, body.payment));

  app.get('/hoa/:hoaid/overview', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'read'), (req, res) => {
    hoas.getOverview(req.params.hoaid, req.user._id).then((entities) => res.json(entities)).catch((error) => sendError(res, error));
  });

  app.get('/hoa/:hoaid/condominiums', authService.authenticateAccessToken, (req, res, next) => hoas.checkHOAPermissions(req, res, next, 'read'), (req, res) => {
    hoas.getAllCondominiums(req.params.hoaid, req.query.archived === 'true', req.user._id).then((condominiums) => container.get('picture').addCovers(condominiums)).then((condominiums) => {
      res.json(condominiums);
    }).catch((error) => sendError(res, error));
  });
}
