export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const accounting = container.get('accounting');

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
    ]).then(([numbers, condonumbers]) => {
      res.json(numbers.concat(condonumbers));
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/accounting/number/:numberid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAccountingNumber(req.params.numberid, req.params.condoid).then(async (account) => {
      res.json(account);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid/number/:numberid/entries', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAllEntriesOnExercise(req.params.condoid, req.params.exerciseid, req.params.numberid, req.query.fromdate, req.query.todate, req.query.state, req.query.type, req.query.withRefs).then(async (entries) => {
      res.json(entries);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid/number/:numberid/account', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    let withEntries;
    if (req.query.withEntries) {
      withEntries = JSON.parse(req.query.withEntries);
    }
    accounting.getAccountByAccountingNumber(req.params.condoid, req.params.exerciseid, req.params.numberid, req.query.withRefs, withEntries).then(async (account) => {
      res.json(account);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
