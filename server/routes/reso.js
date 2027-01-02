import express from 'express';
import { createLimiter } from './limits.js';
import { authorize, issueToken, manage, partners, readCatalog, root } from '../services/reso.js';
import { metadata, resources } from '../modules/reso/schema.js';
import { parseQuery, QueryError } from '../modules/reso/query.js';

export function resoRoutes(app, route, container) {
  route('get', '/agency/reso/:transaction', partners, true);
  route('post', '/agency/reso', manage, true);
  const limit = limit => createLimiter({ minutes: 15, limit, key: () => [] });
  const router = express.Router();
  app.use('/reso', router);
  router.use((req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', Pragma: 'no-cache', 'X-Robots-Tag': 'noindex, nofollow' });
    next();
  });
  router.post('/oauth/token', limit(60), express.urlencoded({ extended: false, limit: '4kb' }), async (req, res) => {
    if (!req.is('application/x-www-form-urlencoded') || req.body?.grant_type !== 'client_credentials') {
      return res.status(400).json({ error: 'unsupported_grant_type' });
    }
    let { client_id, client_secret, scope } = req.body;
    if (req.headers.authorization) {
      if (client_id || client_secret || !/^Basic [a-z0-9+/]+=*$/i.test(req.headers.authorization)) {
        return res.status(400).json({ error: 'invalid_request' });
      }
      [client_id, client_secret] = Buffer.from(req.headers.authorization.slice(6), 'base64').toString().split(/:(.*)/s);
    }
    try {
      res.json(await issueToken(container, client_id, client_secret, scope));
    } catch {
      res.set('WWW-Authenticate', 'Basic realm="RESO"').status(401).json({ error: 'invalid_client' });
    }
  });
  router.get(['/', '/:resource'], limit(600), async (req, res) => {
    const auth = await authorize(container, /^Bearer ([a-f0-9]{64})$/i.exec(req.headers.authorization)?.[1]).catch(() => null);
    if (!auth) return res.set('WWW-Authenticate', 'Bearer realm="RESO"').status(401).json({ error: { code: 'Unauthorized', message: 'Invalid access token.' } });
    res.set('OData-Version', '4.0');
    const { resource } = req.params;
    let name = 'service';
    try {
      if (!resource) {
        await auth.log(name, 200);
        return res.json({ '@odata.context': root + '/$metadata', value: resources.map(name => ({ name, kind: 'EntitySet', url: name })) });
      }
      if (resource === '$metadata') {
        await auth.log('$metadata', 200);
        return res.type('application/xml').send(metadata);
      }
      const page = /odata.maxpagesize=(\d+)/i.exec(req.get('Prefer'));
      const query = parseQuery(resource, req.query, root, Math.max(1, Math.min(100, Number(page?.[1]) || 100)));
      name = query.name;
      const { cursor, data } = await readCatalog(auth, query);
      await auth.log(name, data ? 200 : 404);
      res.set('Syncoop-Event-Sequence', String(cursor));
      if (!data) return res.status(404).json({ error: { code: 'NotFound', message: 'Record not found.' } });
      res.json(data);
    } catch (error) {
      const bad = error instanceof QueryError;
      const status = bad ? 400 : 503;
      await auth.log(name, status);
      res.status(status).json({ error: { code: bad ? 'InvalidQuery' : 'Unavailable', message: bad ? error.message : 'Feed unavailable.' } });
    }
  });
}
