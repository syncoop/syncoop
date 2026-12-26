import { sendError } from '../../errors.js';
import { parseHistory } from './history.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const accounting = container.get('accounting');
  const privacy = container.get('balanceprivacy');

  const track = function (req, entry, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'accountingaccount',
      objectid: entry
    });
  }

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid/accounts', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    const { condoid, exerciseid } = req.params;
    privacy.getReader(req).then((reader) => (reader ? reader.getAllAccounts(exerciseid, req.query.withRefs) : accounting.getAllAccounts(condoid, exerciseid, req.query.withRefs))).then((accounts) => {
      res.json(accounts);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/accounting/account/:accountid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    let withEntries;
    if (req.query.withEntries) {
      withEntries = parseHistory(req.query.withEntries);
    }
    accounting.getAccount(req.params.condoid, req.params.accountid, req.query.withRefs, withEntries).then(async (account) => {
      const reader = await privacy.getReader(req);
      const visible = reader ? await reader.getAccount(account, withEntries) : account;
      if (reader && !visible) return res.sendStatus(404);
      res.json(visible);
    }).catch((error) => sendError(res, error));
  });
}
