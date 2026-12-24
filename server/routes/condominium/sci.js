import * as sci from '../../db/sci.js';
import { sendError } from '../errors.js';

/** Everything about an SCI, below `/condominium/:condoid/sci`. */
export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const company = container.get('sci');
  const operations = container.get('scioperation');
  const rentals = container.get('rental');
  const results = container.get('sciresult');

  /**
   * The handler returns what to send, or null (nothing changed, nothing found) for an unknown object.
   * The changes are tracked with the type of the object.
   */
  const route = function (method, path, permission, handler, objecttype = undefined) {
    app[method]('/condominium/:condoid/sci' + path, authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, permission), async (req, res) => {
      if (req.condo.type !== 'sci') {
        return res.sendStatus(404);
      }
      try {
        const itemid = req.params.itemid ? sci.toId(req.params.itemid) : undefined;
        const result = await handler(req.condo, { req, itemid, body: req.body ?? {}, query: req.query });
        if (result === null || result === undefined || result.matched === 0 || result.deleted === 0) {
          return res.sendStatus(404);
        }
        res.json(result);
        if (objecttype) {
          const action = { post: itemid ? 'updated' : 'created', put: 'updated', delete: 'removed' }[method];
          container.get('track').create({ user: req.user._id, condo: req.params.condoid, action, objecttype, objectid: itemid || result._id || req.condo._id });
        }
      } catch (error) {
        sendError(res, error);
      }
    });
  };

  route('get', '/overview', 'read', (condo) => company.getOverview(condo));
  route('put', '/company', 'write', (condo, { body }) => company.updateCompany(condo, body), 'sci');

  route('get', '/associates', 'read', (condo, { query }) => company.getAssociates(condo._id, query.date ? new Date(query.date) : undefined));
  route('post', '/associate', 'write', (condo, { body }) => company.createAssociate(condo._id, body), 'sciassociate');
  route('put', '/associate/:itemid', 'write', (condo, { body, itemid }) => company.updateAssociate(condo._id, itemid, body), 'sciassociate');
  route('delete', '/associate/:itemid', 'write', (condo, { itemid }) => company.removeAssociate(condo._id, itemid), 'sciassociate');
  route('get', '/moves', 'read', (condo) => company.getMoves(condo._id));
  route('post', '/move', 'write', (condo, { body }) => company.createMove(condo._id, body), 'scisharemove');
  route('delete', '/move/:itemid', 'write', (condo, { itemid }) => company.removeMove(condo._id, itemid), 'scisharemove');

  route('get', '/properties', 'read', (condo) => company.getProperties(condo._id));
  route('get', '/linkable', 'write', (condo, { req }) => company.getLinkableEstates(req.user._id));
  route('post', '/property', 'write', (condo, { body, req }) => company.createProperty(condo._id, body, req.user._id), 'sciproperty');
  route('put', '/property/:itemid', 'write', (condo, { body, itemid, req }) => company.updateProperty(condo._id, itemid, body, req.user._id), 'sciproperty');
  route('delete', '/property/:itemid', 'write', (condo, { itemid }) => company.removeProperty(condo._id, itemid), 'sciproperty');

  route('get', '/loans', 'read', (condo) => company.getLoans(condo._id));
  route('get', '/loan/:itemid/schedule', 'read', (condo, { itemid }) => company.getSchedule(condo._id, itemid));
  route('post', '/loan', 'write', (condo, { body }) => company.saveLoan(condo._id, body), 'sciloan');
  route('put', '/loan/:itemid', 'write', (condo, { body, itemid }) => company.saveLoan(condo._id, body, itemid), 'sciloan');
  route('delete', '/loan/:itemid', 'write', (condo, { itemid }) => company.removeLoan(condo._id, itemid), 'sciloan');

  route('get', '/categories', 'read', () => operations.getCategories());
  route('get', '/operations', 'read', (condo, { query }) => operations.getAll(condo._id, query));
  route('post', '/operation', 'write', (condo, { body }) => operations.create(condo._id, body), 'scioperation');
  route('put', '/operation/:itemid', 'write', (condo, { body, itemid }) => operations.update(condo._id, itemid, body), 'scioperation');
  route('put', '/operation/:itemid/confirm', 'write', (condo, { body, itemid }) => operations.confirm(condo._id, itemid, body.date), 'scioperation');
  route('delete', '/operation/:itemid', 'write', (condo, { itemid }) => operations.remove(condo._id, itemid), 'scioperation');

  route('get', '/leases', 'read', (condo) => rentals.getAll(condo._id));
  route('get', '/lease/:itemid', 'read', (condo, { itemid }) => rentals.getById(condo._id, itemid));
  route('post', '/lease', 'write', (condo, { body }) => rentals.create(condo._id, body), 'scilease');
  route('put', '/lease/:itemid', 'write', (condo, { body, itemid }) => rentals.update(condo._id, itemid, body), 'scilease');
  route('delete', '/lease/:itemid', 'write', (condo, { itemid }) => rentals.remove(condo._id, itemid), 'scilease');
  route('put', '/lease/:itemid/end', 'write', (condo, { body, itemid }) => rentals.end(condo._id, itemid, body.enddate), 'scilease');
  route('put', '/lease/:itemid/terms', 'write', (condo, { body, itemid }) => rentals.changeTerms(condo._id, itemid, body), 'scilease');
  route('put', '/lease/:itemid/revision', 'write', (condo, { body, itemid }) => rentals.revise(condo._id, itemid, body), 'scilease');
  route('get', '/lease/:itemid/charges/:year', 'read', (condo, { itemid, req }) => rentals.getChargeStatement(condo._id, itemid, req.params.year));
  route('post', '/lease/:itemid/charges', 'write', (condo, { body, itemid }) => rentals.settleCharges(condo._id, itemid, body), 'scilease');
  route('post', '/lease/:itemid/reminder', 'write', (condo, { itemid }) => rentals.remind(condo, itemid), 'scilease');
  route('get', '/call/:itemid', 'read', (condo, { itemid }) => rentals.getCall(condo._id, itemid));
  route('post', '/call/:itemid/receipt', 'write', (condo, { itemid }) => rentals.generateReceipt(condo, itemid), 'scirentcall');
  route('delete', '/call/:itemid', 'write', (condo, { itemid }) => rentals.removeSettlement(condo._id, itemid), 'scirentcall');

  route('get', '/income/:year', 'read', (condo, { req }) => results.getIncome(condo, req.params.year));
  route('put', '/income/:year', 'write', async (condo, { req, body }) => {
    await results.saveTaxYear(condo, req.params.year, body);
    return results.getIncome(condo, req.params.year);
  }, 'scitaxyear');
  route('post', '/income/:year/document', 'write', (condo, { req }) => results.generateIncomeDocument(condo, req.params.year), 'scitaxyear');

  route('get', '/assets', 'read', (condo) => results.getAssets(condo._id));
  route('post', '/asset', 'write', (condo, { body }) => results.saveAsset(condo, body), 'sciasset');
  route('post', '/components', 'write', (condo, { body }) => results.createComponents(condo, body), 'sciasset');
  route('put', '/asset/:itemid', 'write', (condo, { body, itemid }) => results.saveAsset(condo, body, itemid), 'sciasset');
  route('delete', '/asset/:itemid', 'write', (condo, { itemid }) => sci.assets.remove(condo._id, { _id: itemid }), 'sciasset');

  route('get', '/statements/:itemid', 'read', (condo, { itemid, query }) => results.getStatements(condo, itemid, query.adjustments));
  route('put', '/statements/:itemid/close', 'write', (condo, { itemid, body }) => results.closeExercise(condo, itemid, body), 'accountingexercise');
  route('put', '/statements/:itemid/allocation', 'write', (condo, { itemid, body }) => results.allocateResult(condo, itemid, body), 'accountingexercise');

  // The standard file of the entries is downloaded as it is
  app.get('/condominium/:condoid/sci/statements/:itemid/entries', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), async (req, res) => {
    try {
      const file = req.condo.type === 'sci' ? await results.getEntriesFile(req.condo, sci.toId(req.params.itemid)) : null;
      if (!file) {
        return res.sendStatus(404);
      }
      res.json(file);
    } catch (error) {
      sendError(res, error);
    }
  });
}
