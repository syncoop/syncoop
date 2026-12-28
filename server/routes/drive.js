import { id } from '../db/connection.js';
import { sendError } from './errors.js';
import { createLimiter } from './limits.js';

/** Copies of the documents on a drive: the one of an organisation, changed by those who manage it, or the one of a user. A user also has a calendar. */
export default function (app, container) {
  const authService = container.get('authentication');
  const drives = container.get('drive');
  const levels = {
    organisation: { path: '/hoa/:hoaid/drive', checks: [(req, res, next) => container.get('hoa').checkHOAPermissions(req, res, next, 'write')], getOwner: (req) => req.hoa._id, objecttype: 'hoa' },
    calendar: { service: container.get('calendarsync'), path: '/user/calendar', checks: [], getOwner: (req) => id(req.user._id.toString()), objecttype: 'user' },
    user: { path: '/user/drive', checks: [], getOwner: (req) => id(req.user._id.toString()), objecttype: 'user' }
  };
  // The password of the calendar applications of a user
  const server = container.get('calendarserver');
  for (const [method, task, action] of [['get', 'getAccess'], ['post', 'createAccess', 'calendarconnected'], ['delete', 'removeAccess', 'calendardisconnected']]) {
    app[method]('/user/calendarserver', authService.authenticateAccessToken, async (req, res) => {
      try {
        if (!await server.isActive()) {
          return res.sendStatus(404);
        }
        res.json(await server[task](id(req.user._id.toString())));
        if (action) {
          container.get('track').create({ user: req.user._id, action, objecttype: 'user', objectid: id(req.user._id.toString()) });
        }
      } catch (error) {
        sendError(res, error);
      }
    });
  }

  // Each one opens a connection to an address chosen by the user
  const requests = createLimiter({ minutes: 15, limit: 20, key: (req) => ['drive', req.user._id], shared: true });

  for (const method of ['get', 'post']) {
    app[method]('/user/vault', authService.authenticateAccessToken, ...(method === 'post' ? [requests] : []), async (req, res) => {
      try {
        const owner = id(req.user._id.toString());
        res.json(await container.get('vault').view({ owner }, method === 'post' ? req.body : undefined, owner));
      } catch (error) {
        sendError(res, error);
      }
    });
  }

  for (const [level, { service = drives, path, checks, getOwner, objecttype }] of Object.entries(levels)) {
    const route = (method, end, task, action = undefined) => app[method](path + end, authService.authenticateAccessToken, ...checks, ...(['post', 'put'].includes(method) ? [requests] : []), async (req, res) => {
      try {
        const owner = getOwner(req);
        const result = await task(owner, req.params.provider, req.body ?? {}, req.user._id);
        if (!result || result.deleted === 0) {
          return res.sendStatus(404);
        }
        res.json(result);
        if (action) {
          container.get('track').create({ user: req.user._id, action, objecttype, objectid: owner });
        }
      } catch (error) {
        sendError(res, error);
      }
    });
    route('get', '', (owner) => service.getAll(owner));
    route('delete', '/:provider', (owner, provider) => service.remove(owner, provider), level === 'calendar' ? 'calendardisconnected' : 'drivedisconnected');
    route('post', '/:provider/copy', (owner, provider) => service.copyNow(owner, provider));
    if (level === 'calendar') {
      route('put', '/:provider', (owner, provider, body) => service.save(owner, provider, body), 'calendarconnected');
      continue;
    }
    route('put', '/:provider', (owner, provider, body) => drives.save(owner, level, provider, body), 'driveconnected');
    // The access given on the page of the service: its address, then what it answered
    route('post', '/:provider/connection', (owner, provider, body, user) => drives.connect(owner, level, provider, user, body));
    route('put', '/:provider/connection', (owner, provider, body, user) => drives.finish(owner, level, provider, user, body), 'driveconnected');
  }
}
