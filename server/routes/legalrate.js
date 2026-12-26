import { sendError } from './errors.js';

/** Legal interest rates, for the administrators. */
export default function (app, container) {
  const rates = container.get('legalrate');
  const authService = container.get('authentication');

  const route = (method, path, task) => app[method]('/legalrates' + path, authService.authenticateAccessToken, authService.checkIsAdmin, (req, res) => (
    task(req).then((result) => res.json(result)).catch((error) => sendError(res, error))
  ));

  route('get', '', () => rates.getAll());
  route('post', '/search', () => rates.search());
  route('put', '/:period', ({ params, body, user }) => rates.confirm(params.period, body ?? {}, user));
}
