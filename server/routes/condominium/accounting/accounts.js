module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const accounting = container.get('accounting');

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
    accounting.getAllAccounts(req.params.condoid, req.params.exerciseid, req.query.withRefs).then(async (accounts) => {
      res.json(accounts);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/accounting/account/:accountid/entries', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAllEntriesForAccount(req.params.condoid, req.params.accountid, req.query.fromdate, req.query.todate, req.query.state, req.query.type, req.query.withRefs).then(async (entries) => {
      res.json(entries);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/accounting/account/:accountid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAccount(req.params.condoid, req.params.accountid, req.query.withRefs).then(async (account) => {
      res.json(account);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
