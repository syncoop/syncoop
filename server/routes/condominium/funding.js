import { ledger, updateFund } from '../../services/worksfund.js';
import { sendError } from '../errors.js';

/** Loans and subsidies, sale of an estate, and accounts of the small condominiums. */
export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const fundings = container.get('funding');
  const sales = container.get('estatesale');
  const cashbook = container.get('cashbook');
  const privacy = container.get('balanceprivacy');

  /** The answer is the result of the task, 404 without any. Each change is in the history. */
  const route = (method, path, permission, task, tracked = undefined) => {
    app[method]('/condominium/:condoid' + path, authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, permission), async (req, res) => {
      if (req.condo.type === 'sci') {
        return res.sendStatus(404);
      }
      try {
        const result = await task(req.condo, req.params, req.body ?? {}, req);
        if (result == null) {
          return res.sendStatus(404);
        }
        res.json(result);
        if (tracked) {
          const [objecttype, action, getId] = tracked;
          container.get('track').create({ user: req.user._id, condo: req.params.condoid, action, objecttype, objectid: getId ? getId(req.params, result) : req.params.condoid });
        }
      } catch (error) {
        sendError(res, error);
      }
    });
  };
  const byFunding = ({ fundingid }) => fundingid;

  route('get', '/fundings', 'read', (condo) => fundings.getAll(condo._id));
  route('get', '/worksfund', 'read', async (condo) => ({ amount: await fundings.getWorksFund(condo._id) }));
  route('get', '/worksfund/ledger', 'read', (condo, params, body, req) => (
    req.permissions.some(p => p === 'write' || p === 'audit') ? ledger(container, condo, req.query.call) : null
  ));
  route('put', '/worksfund/ledger', 'write', (condo, params, body) => updateFund(container, condo, body), ['funding', 'updated']);
  route('post', '/funding', 'write', (condo, params, body) => fundings.create(condo, body), ['funding', 'created', (params, { _id }) => _id]);
  route('post', '/funding/:fundingid/receipt', 'write', (condo, { fundingid }, body) => fundings.receive(condo, fundingid, body), ['funding', 'updated', byFunding]);
  route('put', '/funding/:fundingid/settle', 'write', (condo, { fundingid }) => fundings.settle(condo, fundingid), ['funding', 'updated', byFunding]);
  route('delete', '/funding/:fundingid', 'write', (condo, { fundingid }) => fundings.remove(condo, fundingid), ['funding', 'removed', byFunding]);

  // The debts of an owner: only for the managers, who give the document
  route('get', '/estate/:estateid/sales', 'write', (condo, { estateid }) => sales.getAll(condo, estateid));
  route('post', '/estate/:estateid/sale', 'write', (condo, { estateid }, body) => sales.create(condo, estateid, body), ['estate', 'sale', ({ estateid }) => estateid]);
  route('get', '/estate/:estateid/sale/claims', 'write', (condo, { estateid }) => sales.getClaims(condo, estateid));
  const bySale = ['estate', 'sale', (params, { estate }) => estate];
  route('put', '/sale/:saleid/sent', 'write', (condo, { saleid }, { date }) => sales.setSent(condo, saleid, date), bySale);
  route('post', '/sale/:saleid/fee', 'write', (condo, { saleid }, { amount }) => sales.charge(condo, saleid, amount), bySale);
  route('delete', '/sale/:saleid/fee', 'write', (condo, { saleid }) => sales.removeFee(condo, saleid), bySale);
  route('delete', '/sale/:saleid', 'write', (condo, { saleid }) => sales.remove(condo, saleid), bySale);
  route('get', '/sale/:saleid', 'write', (condo, { saleid }) => sales.getById(condo, saleid));
  route('post', '/sale/:saleid/document', 'write', (condo, { saleid }) => sales.generateDocument(condo, saleid));

  route('get', '/simplified', 'read', (condo) => cashbook.getEligibility(condo));
  route('put', '/simplified', 'write', (condo, params, { simplified }) => cashbook.setSimplified(condo, simplified), ['condominium', 'updated']);
  route('post', '/accounting/receipt', 'write', (condo, params, body) => cashbook.receive(condo, body), ['accountingentry', 'created', (params, { _id }) => _id]);
  route('get', '/accounting/exercise/:exerciseid/cashbook', 'read', async (condo, { exerciseid }, body, req) => cashbook.getBook(condo, exerciseid, await privacy.getReader(req)));
  route('put', '/privatebalances', 'write', (condo, params, { enabled }) => privacy.setPrivate(condo, enabled), ['condominium', 'updated']);
  route('post', '/accounting/exercise/:exerciseid/cashbook', 'write', (condo, { exerciseid }) => cashbook.generateDocument(condo, exerciseid));
}
