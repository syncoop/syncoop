module.exports = function(app, container) {
  const authService = container.get('authentication');
  const expense = container.get('expense');

  const track = function (req, number, action) {
    container.get('track').create({
      user: req.user._id,
      action: action,
      objecttype: 'expensecategory',
      objectid: number
    });
  }

  app.get('/expense/categories', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    expense.getAllCategories(req.query.region).then(async (numbers) => {
      res.json(numbers);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/expense/category', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    expense.createCategory(req.body).then((category) => {
      res.json(category);
      track(req, category._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/expense/category/defaults', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    expense.createDefaultCategories().then((res) => {
      res.json(res);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/expense/category/:categoryid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    expense.getCategory(req.params.categoryid).then((category) => {
      res.json(category);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/expense/category/:categoryid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    expense.updateCategory(req.params.categoryid, req.body).then((category) => {
      res.json(category);
      track(req, category._id, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/expense/category/:categoryid', authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => {
    expense.removeCategory(req.params.categoryid).then((removal) => {
      res.json(removal);
      track(req, req.params.categoryid, 'deleted');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
