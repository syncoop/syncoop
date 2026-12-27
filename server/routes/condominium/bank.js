import multer from 'multer';
import { change } from '../../services/lock.js';
import { sendError } from '../errors.js';

const MAX_BYTES = 5 * 1024 * 1024;

/** Bank accounts and direct debits: the same for a condominium and an SCI. The bank data is only for the managers and the accountants. */
export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const bank = container.get('bank');
  const sepa = container.get('sepa');
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1, fields: 5, fieldSize: 1000 } }).single('file');
  const receive = (req, res, next) => upload(req, res, (error) => (error ? sendError(res, error) : next()));

  // The co-owners and the associates can read the rest, but not this
  const checkReader = (req, res, next) => (req.permissions.includes('write') || req.permissions.includes('audit') ? next() : res.sendStatus(401));

  const route = (method, path, task, tracked = undefined, ...before) => {
    const track = tracked && ((req, objectid) => container.get('track').create({ user: req.user._id, condo: req.params.condoid, action: tracked[1], objecttype: tracked[0], objectid: objectid || req.params.itemid || req.params.condoid }));
    app[method]('/condominium/:condoid' + path, authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, method === 'get' ? 'read' : 'write'), checkReader, ...before, async (req, res) => {
      try {
        const result = await task(req.condo, { itemid: req.params.itemid, provider: req.params.provider, body: req.body ?? {}, query: req.query, user: req.user, file: req.file });
        if (result === null || result === undefined || result.matched === 0 || result.deleted === 0) {
          return res.sendStatus(404);
        }
        res.json(result);
        track?.(req, result._id);
      } catch (error) {
        sendError(res, error);
      }
    });
  };

  route('get', '/bank', (condo) => bank.getOverview(condo));
  route('post', '/bank/account', (condo, { body }) => bank.createAccount(condo, body), ['bankaccount', 'created']);
  route('put', '/bank/account/:itemid', (condo, { itemid, body }) => bank.updateAccount(condo, itemid, body), ['bankaccount', 'updated']);
  route('delete', '/bank/account/:itemid', (condo, { itemid }) => bank.removeAccount(condo, itemid), ['bankaccount', 'removed']);
  route('post', '/bank/account/:itemid/import', (condo, { itemid, file }) => {
    if (!file) {
      return null;
    }
    return bank.importFile(condo, itemid, file.buffer);
  }, ['bankaccount', 'imported'], receive);
  route('get', '/bank/account/:itemid/transactions', (condo, { itemid, query }) => bank.getTransactions(condo, itemid, query));
  route('post', '/bank/account/:itemid/confirm', (condo, { itemid, body }) => bank.confirmAll(condo, itemid, body.transactions), ['bankaccount', 'matched']);
  route('get', '/bank/account/:itemid/reconciliation', (condo, { itemid }) => bank.getReconciliation(condo, itemid));
  route('get', '/bank/transaction/:itemid/candidates', (condo, { itemid }) => bank.getCandidates(condo, itemid));
  route('put', '/bank/transaction/:itemid/match', (condo, { itemid, body }) => bank.match(condo, itemid, body.choice), ['banktransaction', 'matched']);
  route('put', '/bank/transaction/:itemid/ignore', (condo, { itemid }) => bank.ignore(condo, itemid), ['banktransaction', 'ignored']);
  route('put', '/bank/transaction/:itemid/undo', (condo, { itemid }) => bank.undo(condo, itemid), ['banktransaction', 'restored']);

  route('get', '/bank/sync', (condo) => bank.getSync(condo));
  route('get', '/bank/sync/banks', () => bank.getBanks());
  // Banks which give a key to their customer
  route('get', '/bank/providers', (condo) => bank.connectors.getAll(condo._id));
  route('put', '/bank/providers/:provider', (condo, { provider, body }) => bank.saveKey(condo, provider, body), ['bankaccount', 'connected']);
  route('delete', '/bank/providers/:provider', (condo, { provider }) => bank.removeKey(condo, provider), ['bankaccount', 'disconnected']);
  route('post', '/bank/account/:itemid/connection', (condo, { itemid, body, user }) => bank.connect(condo, itemid, body, user), ['bankaccount', 'updated']);
  route('post', '/bank/connection', (condo, { body, user }) => bank.finishConnection(condo, body, user), ['bankaccount', 'connected']);
  route('delete', '/bank/account/:itemid/connection', (condo, { itemid }) => bank.disconnect(condo, itemid), ['bankaccount', 'disconnected']);
  route('post', '/bank/account/:itemid/sync', (condo, { itemid }) => bank.synchronize(condo, itemid));

  route('get', '/debits/creditor', async (condo) => (await sepa.getCreditor(condo)) ?? {});
  route('put', '/debits/creditor', (condo, { body }) => sepa.saveCreditor(condo, body), ['sepacreditor', 'updated']);
  route('get', '/debits/targets', async (condo) => [...await container.get('late').getDues(condo)].map(([_id, values]) => ({ _id, ...values })));
  route('get', '/debits/mandates', (condo) => sepa.getMandates(condo));
  route('post', '/debits/mandate', (condo, { body }) => sepa.saveMandate(condo, body), ['sepamandate', 'created']);
  route('put', '/debits/mandate/:itemid', (condo, { itemid, body }) => sepa.saveMandate(condo, body, itemid), ['sepamandate', 'updated']);
  route('put', '/debits/mandate/:itemid/revoke', (condo, { itemid }) => sepa.revoke(condo, itemid), ['sepamandate', 'revoked']);
  route('get', '/debits', (condo) => sepa.getBatches(condo));
  route('get', '/debits/proposal', (condo, { query }) => sepa.getProposal(condo, query.date ? new Date(query.date) : undefined));
  route('post', '/debits', (condo, { body }) => sepa.createBatch(condo, body), ['sepabatch', 'created']);
  route('get', '/debits/:itemid/file', (condo, { itemid }) => sepa.getFile(condo, itemid));
  route('put', '/debits/:itemid/collect', (condo, { itemid, body }) => sepa.collect(condo, itemid, { date: body.date }), ['sepabatch', 'collected']);
  route('put', '/debits/:itemid/cancel', (condo, { itemid }) => change(condo._id, () => sepa.cancel(condo, itemid)), ['sepabatch', 'canceled']);
  route('delete', '/debits/:itemid', (condo, { itemid }) => sepa.removeBatch(condo, itemid), ['sepabatch', 'removed']);
}
