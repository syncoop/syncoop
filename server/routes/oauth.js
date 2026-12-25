import express from 'express';
import { mcpAuthMetadataRouter, requireBearerAuth, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/express';
import config from '../config.js';
import { sendError } from './errors.js';
import { createLimiter } from './limits.js';
import { OAuthRequestError } from '../services/OAuthService.js';

/** Access of the applications: OAuth, then the server for the assistants. None of it exists when it is disabled. */
export default function (app, container) {
  const authService = container.get('authentication');
  const oauth = container.get('oauth');

  // For the page of the user, which only shows this part when it is enabled
  app.get('/user/applications', authService.authenticateAccessToken, async (req, res) => {
    try {
      res.json(config.mcp ? { enabled: true, address: config.mcp.resource, applications: await oauth.getGrants(req.user._id) } : { enabled: false, applications: [] });
    } catch (error) {
      sendError(res, error);
    }
  });
  if (!config.mcp) {
    return;
  }

  const limits = {
    register: createLimiter({ minutes: 60, limit: 60, key: () => ['register'] }),
    token: createLimiter({ minutes: 15, limit: 100, key: (req) => ['token', String(req.body?.client_id)], failures: true }),
    page: createLimiter({ minutes: 15, limit: 60, key: (req) => ['authorize', req.user._id], shared: true }),
    // Before the token is checked, then by user
    address: createLimiter({ minutes: 1, limit: 1200, key: () => ['mcp'] }),
    calls: createLimiter({ minutes: 1, limit: 240, key: (req) => ['mcp', req.auth.extra.user._id], shared: true })
  };

  app.delete('/user/application/:grantid', authService.authenticateAccessToken, async (req, res) => {
    try {
      const removal = await oauth.removeGrant(req.user._id, req.params.grantid);
      return removal.deleted ? res.json(removal) : res.sendStatus(404);
    } catch (error) {
      sendError(res, error);
    }
  });

  // The page `/authorize` of the website: what is asked, then the answer of the user. Both give the address to go to
  for (const [path, action] of [['/oauth/request', (req) => oauth.describe(req.body?.request ?? {})], ['/oauth/answer', (req) => oauth.answer(req.user._id, req.body ?? {})]]) {
    app.post(path, authService.authenticateAccessToken, limits.page, async (req, res) => {
      try {
        res.json(await action(req));
      } catch (error) {
        sendError(res, error);
      }
    });
  }

  // For the applications, with the errors of OAuth
  const form = express.urlencoded({ extended: false, limit: '20kb' });
  const route = (path, action, limit, status = 200) => app.post(path, form, limit, async (req, res) => {
    res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
    try {
      const result = await action(req.body ?? {});
      res.status(status);
      return result ? res.json(result) : res.end();
    } catch (error) {
      if (error instanceof OAuthRequestError) {
        return res.status(error.status).json({ error: error.code, error_description: error.message });
      }
      console.log(error);
      return res.status(500).json({ error: 'server_error' });
    }
  });
  route('/oauth/register', (body) => oauth.register(body), limits.register, 201);
  route('/oauth/token', (body) => oauth.exchange(body), limits.token);
  route('/oauth/revoke', (body) => oauth.revoke(body.token), limits.token);

  const resourceServerUrl = new URL(config.mcp.resource);
  app.use(mcpAuthMetadataRouter({ oauthMetadata: oauth.getMetadata(), resourceServerUrl, resourceName: 'Syncoop', scopesSupported: ['read'] }));

  const assistant = container.get('assistant');
  const auth = requireBearerAuth({ verifier: assistant, requiredScopes: ['read'], resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resourceServerUrl), expectedResource: resourceServerUrl });
  // A page of another website must not use the server from the browser of the user
  const checkOrigin = ({ headers: { origin } }, res, next) => (!origin || config.mcp.origins.includes(origin) ? next() : res.status(403).json({ message: 'This origin is not allowed.' }));
  const handlers = [checkOrigin, limits.address, auth, limits.calls, (req, res) => {
    // This server itself, where the request arrived
    const { localAddress, localPort } = req.socket;
    req.auth.extra.base = 'http://' + (localAddress.includes(':') ? '[' + localAddress + ']' : localAddress) + ':' + localPort;
    return assistant.handle(req, res, req.body);
  }];
  app.route('/mcp').get(handlers).post(handlers).delete(handlers);
}
