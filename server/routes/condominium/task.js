import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const tasks = container.get('task');

  const track = function (req, task, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'task',
      objectid: task
    });
  }

  app.get('/condominium/:condoid/tasks', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), async (req, res) => {
    try {
      const permissions = await condominiums.getCondoPermissionsForUser(req.condo, req.user._id);
      const canWrite = permissions.includes('write');
      res.json({
        tasks: await tasks.getAll(req.params.condoid),
        suggestions: await tasks.getSuggestions(req.condo, req.user._id, canWrite),
        ...(canWrite && { waiting: await tasks.isWaiting(req.condo) })
      });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/condominium/:condoid/task', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    tasks.create(req.params.condoid, req.body).then((task) => {
      res.json(task);
      track(req, task._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/task/:taskid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    tasks.update(req.params.condoid, req.params.taskid, req.body).then((result) => {
      if (!result.matched) return res.sendStatus(404);
      res.json(result);
      track(req, req.params.taskid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/task/:taskid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    tasks.remove(req.params.condoid, req.params.taskid).then((removal) => {
      res.json(removal);
      track(req, req.params.taskid, 'removed');
    }).catch((error) => sendError(res, error));
  });
}
