import { backups, backupNow, directory, recover } from '../services/recovery.js';
import { usage, setPolicy } from '../services/subscriptions.js';
import { tickets } from '../services/tickets.js';
import { monitor, configureAlerts, retry, storage } from '../services/monitor.js';
import { record } from '../services/audit.js';

export default function operationsRoutes(app, container) {
  const auth = container.get('authentication');
  const admin = (method, path, task, sensitive = method !== 'get') => {
    app[method]('/operations' + path, auth.authenticateAccessToken, auth.checkIsAdmin, async (req, res) => {
      res.set('Cache-Control', 'no-store');
      if (sensitive && (!req.sessionId || !req.user.session.strong)) return res.sendStatus(403);
      if (method !== 'get') await record(req, 'operator.request', { job: req.params.name, snapshot: req.params.snapshot });
      res.json(await task(req));
    });
  };
  admin('get', '/monitor', () => monitor(container.get('health')));
  admin('get', '/storage', storage);
  admin('put', '/alerts', req => configureAlerts(req.body?.email));
  admin('post', '/retry/:name', req => retry(req.params.name));
  admin('get', '/backups', backups);
  admin('post', '/backups', backupNow);
  admin('get', '/backups/:snapshot', req => directory(req.params.snapshot), true);
  admin('post', '/backups/:snapshot/:hoaid/preview', req => recover(req.params.snapshot, req.params.hoaid));
  admin('post', '/backups/:snapshot/:hoaid/restore', async req => {
    const { start } = req.user.session;
    if (!start || req.body?.confirm !== req.params.hoaid || Date.now() >= (start + 300) * 1000) {
      throw Object.assign(new Error('Recent authentication and confirmation required.'), { status: 403 });
    }
    const result = await recover(req.params.snapshot, req.params.hoaid, req.body.digest, true);
    await record(req, 'backup.restored', { hoa: req.params.hoaid, snapshot: req.params.snapshot, records: result.records, files: result.files });
    return result;
  });
  admin('get', '/usage', usage);
  admin('put', '/limits/:hoaid', req => setPolicy(req.params.hoaid, req.body || {}, false));
  admin('put', '/subscription/:hoaid', req => setPolicy(req.params.hoaid, req.body || {}, true));
  for (const [method, suffix] of [['get', ''], ['get', '/:ticketid'], ['post', '/:ticketid']]) {
    admin(method, '/tickets' + suffix, req => tickets(req, container, true), true);
  }
  for (const [method, suffix] of [['get', ''], ['get', '/:ticketid'], ['post', ''], ['post', '/:ticketid']]) {
    app[method]('/support/tickets' + suffix, auth.authenticateAccessToken, async (req, res) => {
      res.set('Cache-Control', 'no-store').json(await tickets(req, container, false));
    });
  }
}
