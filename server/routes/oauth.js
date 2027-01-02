import express from 'express';
import { mcpAuthMetadataRouter, requireBearerAuth, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/express';
import config from '../config.js';
import { sendError } from './errors.js';
import { createLimiter } from './limits.js';
import { OAuthRequestError } from '../services/OAuthService.js';

/** Access of the applications: OAuth, then the server for the assistants. None of it answers while its module is off. */
export default function (app, container) {
  const authService = container.get('authentication');
  const oauth = container.get('oauth');
  const getModule = () => container.get('module').getFirst('assistant');

  // The applications of the user, or all of them for an administrator. They can be removed while the module is off, and work again once it is on
  const isAdmin = [authService.authenticateAccessToken, authService.checkIsAdmin];
  for (const [path, item, checks, getOwner] of [['/user/applications', '/user/application', [authService.authenticateAccessToken], (req) => req.user._id], ['/applications', '/application', isAdmin, () => undefined]]) {
    app.get(path, checks, async (req, res) => {
      try {
        const enabled = !!await getModule();
        res.json({ enabled, ...(enabled && { address: config.mcp.resource }), applications: await oauth.getGrants(getOwner(req)) });
      } catch (error) {
        sendError(res, error);
      }
    });

    app.delete(item + '/:grantid', checks, async (req, res) => {
      try {
        const removal = await oauth.removeGrant(req.params.grantid, getOwner(req));
        return removal.deleted ? res.json(removal) : res.sendStatus(404);
      } catch (error) {
        sendError(res, error);
      }
    });
  }
  if (!config.mcp) {
    return;
  }

  const isPath = (path) => /^\/(oauth\/|\.well-known\/oauth-|mcp\/?$)/i.test(path);
  app.use(async (req, res, next) => {
    if (!isPath(req.path)) {
      return next();
    }
    req.assistants = await getModule();
    return req.assistants ? next() : res.sendStatus(404);
  });

  const limits = {
    register: createLimiter({ minutes: 60, limit: 60, key: () => ['register'] }),
    token: createLimiter({ minutes: 15, limit: 100, key: (req) => ['token', String(req.body?.client_id)], failures: true }),
    page: createLimiter({ minutes: 15, limit: 60, key: (req) => ['authorize', req.user._id], shared: true }),
    // Before the token is checked, then by user
    address: createLimiter({ minutes: 1, limit: 1200, key: () => ['mcp'] }),
    calls: createLimiter({ minutes: 1, limit: 240, key: (req) => ['mcp', req.auth.extra.user._id], shared: true })
  };

  // The page `/authorize` of the website: what is asked, then the answer of the user. Both give the address to go to
  for (const [path, action] of [['/oauth/request', (req) => oauth.describe(req.body?.request ?? {})], ['/oauth/answer', (req) => oauth.answer(req.user, req.body ?? {})]]) {
    app.post(path, authService.authenticateAccessToken, limits.page, async (req, res) => {
      try {
        res.json(await action(req));
      } catch (error) {
        sendError(res, error);
      }
    });
  }

  // For the applications, with the errors of OAuth
  const route = oauthRoutes(app);
  route('/oauth/register', (body) => oauth.register(body), limits.register, 201);
  route('/oauth/token', (body) => oauth.exchange(body), limits.token);
  route('/oauth/revoke', (body) => oauth.revoke(body.token), limits.token);

  const resourceServerUrl = new URL(config.mcp.resource);
  app.use(mcpAuthMetadataRouter({ oauthMetadata: oauth.getMetadata(), resourceServerUrl, resourceName: 'Syncoop', scopesSupported: ['read'] }));

  const assistant = container.get('assistant');
  const auth = requireBearerAuth({ verifier: assistant, requiredScopes: ['read'], resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resourceServerUrl), expectedResource: resourceServerUrl });
  const checkOrigin = ({ headers: { origin }, assistants }, res, next) => (assistants.accepts(origin) ? next() : res.status(403).json({ message: 'This origin is not allowed.' }));
  const handlers = [checkOrigin, limits.address, auth, limits.calls, (req, res) => {
    // This server itself, where the request arrived
    const { localAddress, localPort } = req.socket;
    req.auth.extra.base = 'http://' + (localAddress.includes(':') ? '[' + localAddress + ']' : localAddress) + ':' + localPort;
    return assistant.handle(req, res, req.body);
  }];
  app.route('/mcp').get(handlers).post(handlers).delete(handlers);
}

/** Shared protocol handling. Each endpoint selects its own allowed grant types and audience. */
function oauthRoutes(app, size = '20kb') {
  const form = express.urlencoded({ extended: false, limit: size });
  return (path, action, limit, status = 200) => app.post(path, form, limit, async (req, res) => {
    res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
    try {
      const result = await action(req.body ?? {}, req);
      res.status(status);
      return result ? res.json(result) : res.end();
    } catch (error) {
      if (error instanceof OAuthRequestError) {
        if (error.realm) res.set('WWW-Authenticate', 'Basic realm="' + error.realm + '"');
        return res.status(error.status).json({ error: error.code, error_description: error.message });
      }
      console.log(error);
      return res.status(500).json({ error: 'server_error' });
    }
  });
}

export function clientCredentialsRoute(router, limit, realm, exchange) {
  oauthRoutes(router, '4kb')('/oauth/token', async (body, req) => {
    if (!req.is('application/x-www-form-urlencoded') || body?.grant_type !== 'client_credentials') {
      throw new OAuthRequestError('unsupported_grant_type', 'Expected client credentials.');
    }
    let { client_id, client_secret, scope } = body;
    if (req.headers.authorization) {
      if (client_id !== undefined || client_secret !== undefined || !/^Basic [a-z0-9+/]+=*$/i.test(req.headers.authorization)) {
        throw new OAuthRequestError('invalid_request', 'Use one client authentication method.');
      }
      [client_id, client_secret] = Buffer.from(req.headers.authorization.slice(6), 'base64').toString().split(/:(.*)/s);
    }
    try {
      return await exchange(client_id, client_secret, scope);
    } catch {
      const error = new OAuthRequestError('invalid_client', 'Client authentication failed.', 401);
      error.realm = realm;
      throw error;
    }
  }, limit);
}
