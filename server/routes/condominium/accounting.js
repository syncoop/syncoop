module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const accounting = container.get('accounting');

  const track = function (req, entry, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'accountingentry',
      objectid: entry
    });
  }

  app.get('/condominium/:condoid/accounting/numbers', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAllAccountingNumbers().then(async (numbers) => {
      accounting.getAllAccountingNumbers(undefined, undefined, req.params.condoid).then(async (condonumbers) => {
        res.json(numbers.concat(condonumbers));
      });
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

  app.get('/condominium/:condoid/accounting/number/:numberid/entries', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAllEntries(req.params.condoid, req.params.numberid).then(async (entries) => {
      res.json(entries);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/accounting/entries', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAllEntries(req.params.condoid).then(async (entries) => {
      res.json(entries);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/accounting/entry', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    accounting.createEntry(req.params.condoid, req.body).then((entry) => {
      res.json(entry);
      track(req, entry._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/condominium/:condoid/accounting/entry/:entryid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    accounting.createEntry(req.params.condoid, req.params.entryid, req.body).then((entry) => {
      res.json(entry);
      track(req, req.params.entryid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/accounting/entry/:entryid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getEntryById(req.params.condoid, req.params.entryid, req.query.withRefs).then(async (entry) => {
      if (entry == null) return res.sendStatus(404);
      res.json(entry);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/accounting/entry/:entryid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    accounting.removeEntry(req.params.condoid, req.params.entryid).then((removal) => {
      res.json(removal);
      track(req, req.params.entryid, 'deleted');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
