module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const expenses = container.get('expense');

  const track = function (req, expense, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'expense',
      objectid: expense
    });
  }

  app.get('/condominium/:condoid/expenses', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    expenses.getAllExpenses(req.params.condoid).then(async (expenses) => {
      res.json(expenses);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/expense', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    expenses.createExpense(req.params.condoid, req.body).then((expense) => {
      res.json(expense);
      track(req, expense._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/expense/:expenseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    expenses.getExpense(req.params.condoid, req.params.expenseid).then(async (expense) => {
      if (expense == null) return res.sendStatus(404);
      res.json(expense);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/condominium/:condoid/expense/:expenseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    expenses.updateExpense(req.params.condoid, req.params.expenseid, req.body).then((expense) => {
      res.json(expense);
      track(req, req.params.expenseid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/expense/:expenseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    expenses.removeExpense(req.params.condoid, req.params.expenseid).then((removal) => {
      res.json(removal);
      track(req, req.params.expenseid, 'removed');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
