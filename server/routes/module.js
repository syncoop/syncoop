import { sendError } from './errors.js';
import { createLimiter } from './limits.js';

/** Connections with the outside services. */
export default function (app, container) {
  const modules = container.get('module');
  const authService = container.get('authentication');
  const isAdmin = [authService.authenticateAccessToken, authService.checkIsAdmin];
  const attempts = createLimiter({ minutes: 15, limit: 20, key: (req) => ['modules', req.user._id], shared: true });
  const answer = (task) => (req, res) => Promise.resolve().then(() => task(req)).then((result) => res.json(result)).catch((error) => sendError(res, error));

  // For the privacy policy, that everybody can read
  app.get('/modules/public', answer(() => modules.getPublic()));
  app.get('/modules', isAdmin, answer(() => modules.getAll()));
  app.put('/modules/:id', isAdmin, answer(async ({ params, body, user }) => {
    const list = await modules.setActive(params.id, body?.active);
    // The identifier of a module is not the one of a document
    container.get('logger').info('Module ' + params.id + ' changed by user #' + user._id);
    return list;
  }));

  app.post('/modules/pictures/search', isAdmin, attempts, answer(() => container.get('picture').searchAll()));

  // Somebody who changes the server of the emails reads the ones of everybody: a session left open is not enough
  app.put('/modules/:id/settings', isAdmin, attempts, answer(async ({ params, body, user }) => {
    await container.get('user').checkProof(user._id, body?.proof);
    return modules.saveSettings(params.id, body?.values ?? {});
  }));

  app.post('/modules/:id/settings/reset', isAdmin, attempts, answer(async ({ params, body, user }) => {
    await container.get('user').checkProof(user._id, body?.proof);
    return modules.resetSettings(params.id);
  }));
}
