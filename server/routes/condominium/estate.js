import { withUnits } from '../../services/subscriptions.js';
import { getPeople, isCurrentOwner } from '../../services/owners.js';
import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const estates = container.get('estate');

  const privacy = container.get('balanceprivacy');

  const seesAll = ({ permissions }) => permissions.includes('write') || permissions.includes('audit');

  const track = function (req, estate, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'estate',
      objectid: estate
    });
  }

  app.get('/condominium/:condoid/estates', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    condominiums.getAllEstates(req.params.condoid).then(async (estates) => {
      const reader = await privacy.getReader(req);
      const { owner } = req.query;
      if (owner) {
        estates = estates.filter(({ owners = [] }) => owners.some((item) => isCurrentOwner(item) && getPeople(item).some(({ user }) => String(user) === owner)));
        if (owner === String(req.user._id) && req.query.withRentals === 'true') {
          await condominiums.addRentalLinks(req.condo._id, estates, req.user);
        }
      }
      res.json(seesAll(req) ? estates : estates.map((estate) => condominiums.hidePastOwners(reader ? reader.getEstate(estate) : estate)));
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/estates/group', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estates.setGroup(req.params.condoid, req.body.ids, req.body.unlink, req.body.confirmGuests).then(result => {
      res.json(result);
      req.body.ids.forEach(key => track(req, key, 'updated'));
    }).catch(error => sendError(res, error));
  });

  app.put('/condominium/:condoid/estates/shares', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estates.updateShares(req.params.condoid, req.body.estates, req.body.total).then((result) => {
      res.json(result);
      req.body.estates.forEach((estate) => track(req, estate._id, 'updated'));
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/estate', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    withUnits(req.condo.hoa, () => estates.create(req.params.condoid, req.body, req.condo.region)).then((estate) => {
      res.json(estate);
      track(req, estate._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/estate/:estateid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    estates.getById(req.params.condoid, req.params.estateid, req.query.withRefs).then(async (estate) => {
      if (estate == null) return res.sendStatus(404);
      const reader = await privacy.getReader(req);
      res.json(seesAll(req) ? estate : condominiums.hidePastOwners(reader ? reader.getEstate(estate) : estate));
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/estate/:estateid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    withUnits(req.condo.hoa, () => estates.update(req.params.condoid, req.params.estateid, req.body)).then((estate) => {
      res.json(estate);
      track(req, req.params.estateid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/estate/:estateid/owner', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    Promise.resolve().then(() => container.get('estatesale').changeOwner(req.condo, req.params.estateid, req.body)).then((estate) => {
      res.json(estate);
      for (const key of req.body.estateids || [req.params.estateid]) track(req, key, 'changeowner');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/estate/:estateid/joint', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    Promise.resolve().then(() => estates.saveJoint(req.params.condoid, req.params.estateid, req.body || {})).then((result) => {
      res.json(result);
      track(req, req.params.estateid, 'changeowner');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/estate/:estateid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    estates.remove(req.params.condoid, req.params.estateid).then((removal) => {
      res.json(removal);
      track(req, req.params.estateid, 'removed');
    }).catch((error) => sendError(res, error));
  });
}
