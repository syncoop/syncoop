import { createRouter } from './route.js';
import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const expenses = container.get('expense');

  const reviews = createRouter(app, container, 'expense-reviews', 'expense');
  reviews('get', '', (condo, { user, reader }) => expenses.listReviews(condo, user, reader.manager), { everybody: true });
  reviews('get', '/reviewers', (condo, { user }) => expenses.reviewers(condo, user._id));
  reviews('get', '/:itemid/file', (condo, { user, itemid }) => expenses.reviewFile(condo, itemid, user), { everybody: true });
  reviews('post', '/:itemid/advice', (condo, { itemid, body, user }) => expenses.decideReview(condo, itemid, body, user, true), { open: true });
  reviews('post', '', (condo, { body, user }) => expenses.submitReview(condo, body, user));
  reviews('post', '/:itemid', async (condo, { itemid, body, user }) => {
    const result = await expenses.decideReview(condo, itemid, body, user);
    if (result?.record) container.get('track').create({ user: user._id, condo: String(condo._id), action: 'created', objecttype: 'expense', objectid: result.record });
    return result;
  });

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
    expenses.getAllExpenses(req.params.condoid, req.query.fromdate).then(async (expenses) => {
      res.json(expenses);
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/expense', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    expenses.createExpense(req.params.condoid, req.body).then((expense) => {
      res.json(expense);
      track(req, expense._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/expense/:expenseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    expenses.getExpense(req.params.condoid, req.params.expenseid).then(async (expense) => {
      if (expense == null) return res.sendStatus(404);
      res.json(expense);
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/expense/:expenseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    expenses.updateExpense(req.params.condoid, req.params.expenseid, req.body).then((expense) => {
      res.json(expense);
      track(req, req.params.expenseid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/expense/:expenseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    expenses.removeExpense(req.params.condoid, req.params.expenseid).then((removal) => {
      res.json(removal);
      track(req, req.params.expenseid, 'removed');
    }).catch((error) => sendError(res, error));
  });
}
