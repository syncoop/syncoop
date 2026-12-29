import { receiveFile } from './condominium/route.js';
import { officeContext, office, assign, search, saveRecord, history, incident, issue, propose, attachment, report } from '../services/office.js';
import { sendError } from './errors.js';

export function officeRoutes(app, container) {
  const auth = container.get('authentication');
  const service = container.get('hoa');
  const route = (method, path, handler, owner = false, upload = false) => {
    const paths = ['/hoa/:hoaid/office' + path];
    if (!path || (path.startsWith('/record') && !path.endsWith('/agenda'))) paths.push('/hoa/:hoaid/visits/:condoid' + path);
    for (const url of paths) app[method](url, auth.authenticateAccessToken,
      (req, res, next) => service.checkHOAPermissions(req, res, next, owner ? 'write' : 'read'), ...(upload ? [receiveFile] : []), async (req, res) => {
        const { condoid } = req.params;
        if (!condoid && req.hoa.profile !== 'professional') return res.sendStatus(403);
        if (method !== 'get' && path !== '/search' && String(req.hoa.owner) !== String(req.user._id) &&
          !(req.hoa.users || []).some(u => String(u) === String(req.user._id))) return res.sendStatus(403);
        try {
          const ctx = await officeContext(container, req.hoa, req.user._id);
          if (condoid) {
            const condo = ctx.condos.find(c => String(c._id) === condoid);
            if (!condo || !ctx.types.includes('visit')) return res.sendStatus(403);
            ctx.entities = ctx.condos = [condo];
            ctx.types = ['visit'];
            ctx.scope = { condo: condo._id, kind: 'visit' };
            ctx.visitsOnly = true;
          }
          const data = await handler(ctx, req.body, req.params, req.file);
          if (data.content) return res.set('Cache-Control', 'no-store').type(data.type).send(data.content);
          res.set('Cache-Control', 'no-store').json(data);
        } catch (error) {
          sendError(res, error);
        }
      });
  };
  route('get', '', ctx => office(ctx));
  route('post', '/search', search);
  route('put', '/portfolio', assign, true);
  route('post', '/record', saveRecord);
  route('get', '/record/:key', (ctx, body, params) => history(ctx, params.key));
  route('post', '/record/:key/incident', (ctx, body, params) => incident(ctx, params.key));
  route('post', '/record/:key/agenda', (ctx, body, params) => propose(ctx, params.key, body));
  route('post', '/record/:key/files', (ctx, body, params, file) => attachment(ctx, params.key, file), false, true);
  route('get', '/record/:key/files/:file', (ctx, body, params) => attachment(ctx, params.key, null, params.file));
  route('get', '/record/:key/report', (ctx, body, params) => report(ctx, params.key));
  route('post', '/record/:key/share', (ctx, body, params) => report(ctx, params.key, body || {}));
  route('post', '/issue', issue, true);
}
