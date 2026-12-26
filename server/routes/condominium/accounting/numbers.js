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
      objecttype: 'accountingnumber',
      objectid: entry
    });
  }

  app.get('/condominium/:condoid/accounting/numbers', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    // The numbers shared by all condominiums of the region, then the ones of this condominium
    Promise.all([
      accounting.getAllAccountingNumbers(req.condo.region, undefined, undefined, null),
      accounting.getAllAccountingNumbers(req.condo.region, undefined, undefined, req.params.condoid)
    ]).then(async ([numbers, condonumbers]) => {
      const reader = await privacy.getReader(req);
      res.json(numbers.concat(reader ? reader.getNumbers(condonumbers) : condonumbers));
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/accounting/number/:numberid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAccountingNumber(req.params.numberid, req.params.condoid).then(async (account) => {
      if ((await privacy.getReader(req))?.hides(req.params.numberid)) return res.sendStatus(404);
      res.json(account);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid/number/:numberid/entries', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    const { fromdate, todate, state, type, withRefs } = req.query;
    privacy.getReader(req).then((reader) => (reader
      ? reader.getEntries(req.params.exerciseid, req.params.numberid, { fromdate, todate, state, type })
      : accounting.getAllEntriesOnExercise(req.params.condoid, req.params.exerciseid, req.params.numberid, fromdate, todate, state, type, withRefs))).then((entries) => {
      res.json(entries);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid/number/:numberid/account', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    let withEntries;
    if (req.query.withEntries) {
      withEntries = parseHistory(req.query.withEntries);
    }
    accounting.getAccountByAccountingNumber(req.params.condoid, req.params.exerciseid, req.params.numberid, req.query.withRefs, withEntries).then(async (account) => {
      const reader = await privacy.getReader(req);
      const visible = reader ? await reader.getAccount(account, withEntries) : account;
      if (reader && !visible) return res.sendStatus(404);
      res.json(visible);
    }).catch((error) => sendError(res, error));
  });
}
