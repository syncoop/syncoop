import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const budgets = container.get('budget');

  const track = function (req, budget, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'budget',
      objectid: budget
    });
  }

  app.get('/condominium/:condoid/budgets', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    budgets.getAll(req.params.condoid, req.query.type).then(async (budgets) => {
      res.json(budgets);
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/budget', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    budgets.createBudget(req.params.condoid, req.body).then((budget) => {
      res.json(budget);
      track(req, budget._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/budget/:budgetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    budgets.getBudget(req.params.condoid, req.params.budgetid).then(async (budget) => {
      if (budget == null) return res.sendStatus(404);
      res.json(budget);
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/budget/:budgetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    budgets.updateBudget(req.params.condoid, req.params.budgetid, req.body).then((budget) => {
      res.json(budget);
      track(req, req.params.budgetid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/budget/:budgetid/finish', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    container.get('closing').finishWorks(req.condo, req.params.budgetid).then((result) => {
      if (result == null) return res.sendStatus(404);
      res.json(result);
      track(req, req.params.budgetid, 'finished');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/budget/:budgetid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    budgets.removeBudget(req.params.condoid, req.params.budgetid).then((removal) => {
      res.json(removal);
      track(req, req.params.budgetid, 'removed');
    }).catch((error) => sendError(res, error));
  });
}
