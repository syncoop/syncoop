import { id } from '../db/connection.js';
import { createLimiter } from './limits.js';
import * as users from '../db/users.js';
import * as hoas from '../db/hoas.js';
import { observe, history, openSupport, closeSupport } from '../services/audit.js';

export default function auditRoutes(app, container, logger) {
  const auth = container.get('authentication');
  const admin = [auth.authenticateAccessToken, auth.checkIsAdmin];
  app.use(observe(logger));

  const attempts = createLimiter({ minutes: 15, limit: 10, shared: true, failures: true, key: req => [req.user._id] });
  app.post('/hoa/:hoaid/support', ...admin, attempts, async (req, res) => {
    const { strong, start } = req.user.session;
    if (!req.sessionId || !start) {
      return res.status(401).json({ code: 'strong_login_required' });
    }
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim();
    const stepUp = !strong || Date.now() >= (start + 300) * 1000;
    const account = stepUp && await users.getById(id(req.user._id), true);
    const method = account?.twofactor?.enabled && (account.twofactor.method || 'app');
    const challenge = async () => {
      const keys = await container.get('passkey').getAll(req.user._id);
      return res.status(401).json({ code: 'strong_login_required', method, passkey: keys.length > 0 });
    };
    if (stepUp && !req.body?.code && !req.body?.passkey) return challenge();
    if (!reason || reason.length < 5 || reason.length > 300 || /[\r\n]/.test(reason)) return res.sendStatus(400);
    const hoa = await hoas.getById(id(req.params.hoaid));
    if (!hoa) return res.sendStatus(404);
    // A browser session may predate the activation of a second factor.
    // Elevate only this grant, never the session or its original sign-in time.
    if (stepUp) {
      const { code, passkey } = req.body;
      const verified = passkey
        ? await container.get('passkey').verify(passkey, req.user._id).catch(() => false)
        : method && typeof code === 'string' && /^\d{6}$/.test(code) && await container.get('user').checkTwoFactor(account, code);
      if (!verified) return challenge();
    }
    res.set('Cache-Control', 'no-store').json(await openSupport(req, String(hoa._id), reason, stepUp));
  });

  app.delete('/hoa/support/current', ...admin, async (req, res) => {
    const grant = req.headers['x-support-grant'];
    if (!grant || !req.sessionId || !await closeSupport(req, grant)) return res.sendStatus(404);
    res.json({ closed: true });
  });

  async function list(req, res) {
    if (!req.hoa && (!req.user.session.strong || !req.sessionId)) return res.sendStatus(403);
    const filter = {};
    for (const key of ['actor', 'hoa', 'condo']) {
      if (req.query[key]) filter[key] = String(id(String(req.query[key])));
    }
    if (req.hoa) filter.hoa = String(req.hoa._id);
    if (req.query.before) filter._id = { $lt: id(String(req.query.before)) };
    if (req.query.action) filter.action = String(req.query.action);
    if (req.query.day) {
      const start = Date.parse(String(req.query.day) + 'T00:00:00Z');
      if (!Number.isFinite(start)) return res.sendStatus(400);
      filter.created = { $gte: new Date(start), $lt: new Date(start + 86400000) };
    }
    const rows = await history(filter);
    res.set('Cache-Control', 'no-store').json(rows);
  }
  app.get('/hoa/audit/events', ...admin, list);
  app.get('/hoa/:hoaid/audit/events', auth.authenticateAccessToken,
    (req, res, next) => container.get('hoa').checkHOAPermissions(req, res, next, 'write'), list);
}
