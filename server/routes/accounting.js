export default function (app, container) {
  const authService = container.get('authentication');
  const accounting = container.get('accounting');

  const track = function (req, number, action) {
    container.get('track').create({
      user: req.user._id,
      action: action,
      objecttype: 'accountingnumber',
      objectid: number
    });
  }

  app.get('/accounting/numbers/all', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    accounting.getAllAccountingNumbers(req.query.region, undefined).then(async (numbers) => {
      res.json(numbers);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/accounting/numbers{/:nclass}{/:parentid}', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    accounting.getAllAccountingNumbers(req.query.region, req.params.nclass, req.params.parentid).then(async (numbers) => {
      res.json(numbers);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/accounting/number', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    accounting.createAccountingNumber(req.body).then((number) => {
      res.json(number);
      track(req, number._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/accounting/number/defaults', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    accounting.createDefaultAccountingNumbers().then((created) => {
      res.json(created);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/accounting/number/:numberid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    accounting.getAccountingNumber(req.params.numberid).then((number) => {
      res.json(number);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/accounting/number/:numberid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    accounting.updateAccountingNumber(req.params.numberid, req.body).then((number) => {
      res.json(number);
      track(req, number._id, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/accounting/number/:numberid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    accounting.removeAccountingNumber(req.params.numberid).then((removal) => {
      res.json(removal);
      track(req, req.params.numberid, 'deleted');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
