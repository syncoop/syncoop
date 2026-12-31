import { withUnits } from '../../services/subscriptions.js';
import { privateFiles } from '../../services/privateFiles.js';
import { createRouter, receiveFile } from './route.js';
import { estimateRent } from '../../services/market.js';
import { connectFeed, listFeeds, refreshFeed } from '../../services/seasonconnections.js';
import * as sci from '../../db/sci.js';
import { change } from '../../services/lock.js';
import { sendError } from '../errors.js';

/** Everything about an SCI, below `/condominium/:condoid/sci`. */
export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const company = container.get('sci');
  const operations = container.get('scioperation');
  const rentals = container.get('rental');
  const results = container.get('sciresult');
  const attachments = privateFiles(container);
  const base = 'sci/private-files';
  app.use('/condominium/:condoid/' + base, (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.method === 'GET' && req.path !== '/') res.set('Content-Disposition', 'attachment');
    if (req.headers['x-support-grant']) return res.sendStatus(403);
    next();
  });
  const register = createRouter(app, container, base, undefined, { entityType: 'sci' });
  register('get', '', attachments.list, { everybody: true });
  register('post', '/:kind/:itemid', attachments.add, { open: true, upload: receiveFile });
  register('get', '/:kind/:itemid/:fileid', attachments.download, { everybody: true });
  register('delete', '/:kind/:itemid/:fileid', attachments.remove, { open: true });

  /**
   * The handler returns what to send, or null (nothing changed, nothing found) for an unknown object.
   * The changes are tracked with the type of the object, and are written entirely or not at all. The documents and the emails take time and
   * leave the database: they are `external`.
   */
  const route = function (method, path, permission, handler, objecttype = undefined, external = false, multipart = false) {
    app[method]('/condominium/:condoid/sci' + path, authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, permission), ...(multipart ? [receiveFile] : []), async (req, res) => {
      if (req.condo.type !== 'sci') {
        return res.sendStatus(404);
      }
      try {
        const itemid = req.params.itemid ? sci.toId(req.params.itemid) : undefined;
        const run = () => handler(req.condo, { req, itemid, body: req.body ?? {}, query: req.query });
        const result = await (method === 'get' || external ? run() : change(req.condo._id, run));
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
  route('put', '/associate/:itemid', 'write', (condo, { body, itemid, req }) => company.updateAssociate(condo._id, itemid, body, req.user._id), 'sciassociate');
  route('delete', '/associate/:itemid', 'write', (condo, { itemid }) => company.removeAssociate(condo._id, itemid), 'sciassociate');
  route('get', '/owneraccounts', 'read', (condo) => container.get('owneraccount').getAccounts(condo));
  route('get', '/moves', 'read', (condo) => company.getMoves(condo._id));
  route('post', '/move', 'write', (condo, { body }) => company.createMove(condo._id, body), 'scisharemove');
  route('delete', '/move/:itemid', 'write', (condo, { itemid }) => company.removeMove(condo._id, itemid), 'scisharemove');

  route('get', '/properties', 'read', (condo) => company.getProperties(condo._id));
  route('get', '/linkable', 'write', (condo, { req }) => company.getLinkableEstates(req.user._id));
  route('post', '/property', 'write', (condo, { body, req }) => withUnits(condo.hoa, () => company.createProperty(condo._id, body, req.user._id)), 'sciproperty');
  route('put', '/property/:itemid', 'write', (condo, { body, itemid, req }) => withUnits(condo.hoa, () => company.updateProperty(condo._id, itemid, body, req.user._id)), 'sciproperty');
  route('delete', '/property/:itemid', 'write', (condo, { itemid }) => attachments.removeParent(condo, 'property', itemid, () => company.removeProperty(condo._id, itemid)), 'sciproperty', true);

  route('get', '/buildings', 'read', (condo) => company.getBuildings(condo._id));
  route('post', '/building', 'write', (condo, { body, req }) => withUnits(condo.hoa, () => company.createBuilding(condo._id, body, req.user._id)), 'scibuilding');
  route('put', '/building/:itemid', 'write', (condo, { body, itemid }) => company.updateBuilding(condo._id, itemid, body), 'scibuilding');
  route('put', '/building/:itemid/properties', 'write', (condo, { body, itemid }) => company.attachProperties(condo._id, itemid, body), 'scibuilding');
  route('put', '/building/:itemid/documents', 'write', (condo, { body, itemid }) => company.setBuildingDocuments(condo._id, itemid, body.documents), 'scibuilding');
  route('delete', '/building/:itemid', 'write', (condo, { itemid }) => company.removeBuilding(condo._id, itemid), 'scibuilding');

  route('get', '/loans', 'read', (condo) => company.getLoans(condo._id));
  route('get', '/loan/:itemid/schedule', 'read', (condo, { itemid }) => company.getSchedule(condo._id, itemid));
  route('post', '/loan', 'write', (condo, { body }) => company.saveLoan(condo._id, body), 'sciloan');
  route('put', '/loan/:itemid', 'write', (condo, { body, itemid }) => company.saveLoan(condo._id, body, itemid), 'sciloan');
  route('delete', '/loan/:itemid', 'write', (condo, { itemid }) => attachments.removeParent(condo, 'loan', itemid, () => company.removeLoan(condo._id, itemid)), 'sciloan', true);

  route('get', '/categories', 'read', (condo) => operations.getCategories(condo.company.regime));
  route('get', '/operations', 'read', (condo, { query }) => operations.getAll(condo._id, query));
  route('post', '/rent-payments', 'write', (condo, { body }) => rentals.recordPayments(condo._id, body.payments), 'scioperation');
  route('post', '/operation', 'write', (condo, { body }) => operations.create(condo._id, body), 'scioperation');
  route('put', '/operation/:itemid', 'write', (condo, { body, itemid }) => operations.update(condo._id, itemid, body), 'scioperation');
  route('put', '/operation/:itemid/confirm', 'write', (condo, { body, itemid }) => operations.confirm(condo._id, itemid, body.date), 'scioperation');
  route('delete', '/operation/:itemid', 'write', (condo, { itemid }) => operations.remove(condo._id, itemid), 'scioperation');

  // Only the managers write to the tenants: the associates and the accountants don't need how to contact them
  const hideContacts = (req, lease) => (!lease || req.permissions.includes('write') ? lease : { ...lease, tenants: lease.tenants.map(({ firstname, lastname }) => ({ firstname, lastname })), ...(lease.aid && { aid: { ...lease.aid, claimnumber: undefined } }) });
  route('get', '/rentindexes', 'write', () => container.get('rentindex').getSeries());
  route('get', '/leases', 'read', async (condo, { req }) => (await rentals.getAll(condo._id)).map((lease) => hideContacts(req, lease)));
  route('get', '/lease/:itemid', 'read', async (condo, { req, itemid }) => {
    const lease = await rentals.getById(condo._id, itemid);
    if (lease?.refs.property?.type === 'dwelling' && !lease.paymentmonths?.length) {
      lease.canEstimateRent = (await container.get('module').getActive('market')).some(item => item.method === 'rent');
    }
    return hideContacts(req, lease);
  });
  route('get', '/lease/:itemid/market-rent', 'read', async (condo, { itemid }) => {
    const lease = await sci.leases.getById(condo._id, itemid);
    if (!lease) return null;
    const property = await sci.properties.getById(condo._id, lease.property);
    return { marketRent: await estimateRent(lease, property, container) };
  });
  route('post', '/lease', 'write', (condo, { body }) => rentals.create(condo._id, body), 'scilease');
  route('put', '/lease/:itemid', 'write', (condo, { body, itemid }) => rentals.update(condo._id, itemid, body), 'scilease');
  route('delete', '/lease/:itemid', 'write', (condo, { itemid }) => rentals.remove(condo._id, itemid), 'scilease');
  route('put', '/lease/:itemid/end', 'write', (condo, { body, itemid }) => rentals.end(condo._id, itemid, body.enddate), 'scilease');
  route('put', '/lease/:itemid/terms', 'write', (condo, { body, itemid }) => rentals.changeTerms(condo._id, itemid, body), 'scilease');
  route('put', '/lease/:itemid/aid', 'write', (condo, { body, itemid }) => rentals.recordAidStep(condo._id, itemid, body), 'scilease');
  route('get', '/lease/:itemid/adjustment', 'write', (condo, { itemid }) => rentals.getAdjustment(condo._id, itemid));
  route('put', '/lease/:itemid/skip-revision', 'write', (condo, { body, itemid }) => rentals.skipRevision(condo._id, itemid, body.date), 'scilease');
  route('put', '/lease/:itemid/revision', 'write', (condo, { body, itemid }) => rentals.revise(condo._id, itemid, body), 'scilease');
  route('get', '/lease/:itemid/charges/:year', 'read', (condo, { itemid, req }) => rentals.getChargeStatement(condo._id, itemid, req.params.year));
  route('post', '/lease/:itemid/charges', 'write', (condo, { body, itemid }) => rentals.settleCharges(condo._id, itemid, body), 'scilease');
  route('get', '/call/:itemid', 'read', async (condo, { req, itemid }) => {
    const call = await rentals.getCall(condo._id, itemid);
    return call && { ...call, lease: hideContacts(req, call.lease) };
  });
  route('post', '/lease/:itemid/vault', 'write', (condo, { itemid, body, req }) => container.get('vault').view({ condo: condo._id, lease: itemid }, body, req.user._id), undefined, true);
  route('post', '/call/:itemid/receipt', 'write', (condo, { itemid }) => rentals.generateReceipt(condo, itemid), 'scirentcall', true);
  route('delete', '/call/:itemid', 'write', (condo, { itemid }) => rentals.removeSettlement(condo._id, itemid), 'scirentcall');

  const seasonal = container.get('seasonal');
  route('get', '/seasonfeeds', 'read', async condo => ({ feeds: await listFeeds(condo._id), pending: await seasonal.pending(condo) }));
  route('post', '/seasonfeeds', 'write', (condo, { body }) => connectFeed(condo._id, body), undefined, true);
  route('post', '/seasonfeeds/:itemid', 'write', (condo, { itemid }) => refreshFeed(condo._id, itemid), undefined, true);
  route('delete', '/seasonfeeds/:itemid', 'write', (condo, { itemid }) => sci.seasonfeeds.remove(condo._id, { _id: itemid }));
  route('get', '/seasons/:year', 'read', (condo, { req }) => seasonal.getYear(condo, req.params.year));
  route('post', '/season', 'write', (condo, { body }) => seasonal.save(condo, body), 'sciseason');
  route('put', '/season/:itemid', 'write', (condo, { body, itemid }) => seasonal.save(condo, body, itemid), 'sciseason');
  route('delete', '/season/:itemid', 'write', (condo, { itemid }) => seasonal.remove(condo, itemid), 'sciseason');
  route('get', '/furnished/:year', 'read', (condo, { req }) => container.get('furnished').getYear(condo, req.params.year));

  route('get', '/gains', 'read', (condo) => container.get('gain').getAll(condo));
  route('put', '/gain/:itemid', 'write', (condo, { body, itemid }) => container.get('gain').save(condo, itemid, body), 'scigain');

  const letters = container.get('leaseletter');
  route('get', '/lease/:itemid/letters', 'write', (condo, { itemid }) => letters.getAll(condo._id, itemid));
  route('post', '/lease/:itemid/contract', 'write', (condo, { itemid, req }) => letters.importContract(condo, itemid, req.file?.buffer), 'scileaseletter', false, true);
  route('post', '/lease/:itemid/letter', 'write', (condo, { itemid, body }) => letters.create(condo, itemid, body), 'scileaseletter', true);
  route('get', '/letter/:itemid', 'write', (condo, { itemid }) => letters.getById(condo, itemid));
  route('post', '/letter/:itemid/send', 'write', (condo, { itemid }) => letters.send(condo, itemid), 'scileaseletter', true);
  route('delete', '/letter/:itemid', 'write', (condo, { itemid }) => letters.remove(condo._id, itemid), 'scileaseletter');
  route('get', '/lease/:itemid/inspections', 'write', (condo, { itemid }) => letters.getInspections(condo._id, itemid));
  route('post', '/inspection', 'write', (condo, { body }) => letters.saveInspection(condo._id, body), 'sciinspection');
  route('put', '/inspection/:itemid', 'write', (condo, { itemid, body }) => letters.saveInspection(condo._id, body, itemid), 'sciinspection');
  route('delete', '/inspection/:itemid', 'write', (condo, { itemid }) => letters.removeInspection(condo._id, itemid), 'sciinspection');

  const reports = container.get('scireport');
  route('get', '/statements/:itemid/forms', 'read', (condo, { itemid }) => reports.getForms(condo, itemid));
  route('get', '/deadlines', 'read', (condo) => reports.getDeadlines(condo));
  route('get', '/performance', 'read', (condo, { query }) => reports.getProfitability(condo, undefined, query));
  route('get', '/profitability/:year', 'read', (condo, { req }) => reports.getProfitability(condo, req.params.year));
  route('get', '/vat', 'read', (condo) => reports.getVatReturns(condo));
  route('get', '/vat/:period', 'read', (condo, { req }) => reports.getVatReturn(condo, req.params.period));
  route('post', '/vat/:period', 'write', (condo, { req }) => reports.recordVatReturn(condo, req.params.period), 'scivatreturn');
  route('delete', '/vat/:itemid', 'write', (condo, { itemid }) => reports.removeVatReturn(condo, itemid), 'scivatreturn');

  const opening = container.get('sciopening');
  route('get', '/opening', 'write', (condo) => opening.getProposal(condo));
  route('post', '/opening', 'write', (condo, { body }) => opening.apply(condo, body), 'sci');
  route('delete', '/opening', 'write', (condo) => opening.remove(condo), 'sci');

  route('get', '/income/:year', 'read', (condo, { req }) => results.getIncome(condo, req.params.year));
  route('put', '/income/:year', 'write', async (condo, { req, body }) => {
    await results.saveTaxYear(condo, req.params.year, body);
    return results.getIncome(condo, req.params.year);
  }, 'scitaxyear');
  route('post', '/income/:year/document', 'write', (condo, { req }) => results.generateIncomeDocument(condo, req.params.year), 'scitaxyear', true);

  route('get', '/assets', 'read', (condo) => results.getAssets(condo._id));
  route('post', '/asset', 'write', (condo, { body }) => results.saveAsset(condo, body), 'sciasset');
  route('post', '/components', 'write', (condo, { body }) => results.createComponents(condo, body), 'sciasset');
  route('put', '/asset/:itemid', 'write', (condo, { body, itemid }) => results.saveAsset(condo, body, itemid), 'sciasset');
  route('delete', '/asset/:itemid', 'write', (condo, { itemid }) => results.removeAsset(condo, itemid), 'sciasset');

  route('put', '/statements/:itemid/close', 'write', (condo, { itemid, body }) => results.closeExercise(condo, itemid, body), 'accountingexercise');
  route('put', '/statements/:itemid/allocation', 'write', (condo, { itemid, body }) => results.allocateResult(condo, itemid, body), 'accountingexercise');

  // The standard file of the entries is downloaded as it is
  app.get('/condominium/:condoid/sci/statements/:itemid/entries', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), async (req, res) => {
    try {
      const file = req.condo.type === 'sci' ? await container.get('accounting').getEntriesFile(req.condo, sci.toId(req.params.itemid)) : null;
      if (!file) {
        return res.sendStatus(404);
      }
      res.json(file);
    } catch (error) {
      sendError(res, error);
    }
  });
}
