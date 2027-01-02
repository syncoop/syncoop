import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { resources } from '../modules/externalapi/contract.js';
import { openapi } from '../modules/externalapi/openapi.js';
import { clientCredentialsRoute } from './oauth.js';
import { createLimiter } from './limits.js';
import { access, accounts, documentation, manage, root, read } from '../services/externalApi.js';

const spec = openapi(root);

export function externalRoutes(app, route, container) {
  route('get', '/agency/externalapi', accounts, true);
  route('post', '/agency/externalapi', manage, true);
  const router = express.Router();
  app.use('/v1', router);
  const limit = count => createLimiter({ minutes: 15, limit: count, key: () => ['external'] });
  router.use((req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', Pragma: 'no-cache' });
    next();
  });
  router.get('/openapi.json', async (req, res) => (await documentation(container)).enabled ? res.json(spec) : res.sendStatus(404));
  // Isolate this instance from the development-only Swagger UI and keep scripts on the same origin.
  const assets = swaggerUi.serveFiles(spec, { swaggerOptions: { layout: 'BaseLayout', url: null, validatorUrl: null, queryConfigEnabled: false } });
  router.use('/docs', async (req, res, next) => {
    if (!(await documentation(container)).swagger) return res.sendStatus(404);
    if (req.path === '/') {
      if (!req.originalUrl.split('?')[0].endsWith('/')) return res.redirect(302, 'docs/');
      return res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Syncoop REST API v1 · Swagger UI</title><link rel="stylesheet" href="./swagger-ui.css"></head>
        <body><div id="swagger-ui"></div><script src="./swagger-ui-bundle.js"></script>
        <script src="./swagger-ui-standalone-preset.js"></script><script src="./swagger-ui-init.js"></script></body></html>`);
    }
    if (!['/swagger-ui.css', '/swagger-ui-bundle.js', '/swagger-ui-standalone-preset.js', '/swagger-ui-init.js'].includes(req.path)) return res.sendStatus(404);
    next();
  }, ...assets);
  clientCredentialsRoute(router, limit(60), 'Syncoop API', (...args) => access.exchange(container, ...args));
  router.use(limit(600));
  for (const [name, resource] of Object.entries(resources)) {
    const path = '/' + name;
    router.get(path, async (req, res) => {
      const token = /^Bearer ([a-z0-9_-]+)$/i.exec(req.headers.authorization)?.[1];
      const auth = token && await access.authorize(container, token).catch(() => null);
      if (!auth) return res.set('WWW-Authenticate', 'Bearer realm="Syncoop API"').status(401).json({ error: 'invalid_token' });
      try {
        const input = resource.input.safeParse(req.query);
        const status = !auth.scopes.includes(resource.scope) ? 403 : !input.success ? 400 : 200;
        const data = status === 200 ? await read(name, auth.ctx, input.data) : { error: status === 403 ? 'insufficient_scope' : 'invalid_request' };
        await auth.log(name, status);
        res.status(status).json(data);
      } catch {
        res.status(503).json({ error: 'service_unavailable' });
      }
    });
  }
}
