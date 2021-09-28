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

  app.get('/condominium/:condoid/accounting/account/:accountid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    let withEntries;
    if (req.query.withEntries) {
      withEntries = JSON.parse(req.query.withEntries);
    }
    accounting.getAccount(req.params.condoid, req.params.accountid, req.query.withRefs, withEntries).then(async (account) => {
      res.json(account);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
