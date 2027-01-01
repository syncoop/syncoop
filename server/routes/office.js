import { subscribed } from '../services/subscriptions.js';
import { RuleError } from '../services/errors.js';
import { receiveFile } from './condominium/route.js';
import { contract } from '../services/syndic/contract.js';
import { officeContext, office, officeNavigation, officeSummary, assign, batch, previewMandates, search, saveRecord, history, incident, issue, propose, attachment, report } from '../services/office.js';
import { sendError } from './errors.js';
import { changeAgency, exportTransfers, invite, leaseDraft, listingAction, mandateDraft, monthlyFees, monthlyRentals, portal, preview, statement, unmatchedRents, workspace } from '../services/agency.js';
import { agencyProviders } from '../services/agencyProviders.js';
import { Connectors } from '../services/connectors.js';

export function officeRoutes(app, container) {
  const auth = container.get('authentication');
  const service = container.get('hoa');
  const client = async (req, res) => {
    try {
      const result = await portal(container, req.user, req.method === 'POST' ? req.body : undefined, req.params.report, req.params.month);
      res.set('Cache-Control', 'no-store');
      if (result.content) return res.type(result.type).send(result.content);
      res.json(result);
    } catch (error) {
      sendError(res, error);
    }
  };
  app.get('/agency-portal', auth.authenticateAccessToken, client);
  app.get('/agency-portal/:report', auth.authenticateAccessToken, client);
  app.get('/agency-portal/:report/:month', auth.authenticateAccessToken, client);
  app.post('/agency-portal', auth.authenticateAccessToken, client);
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
          if (!condoid && !(await subscribed(req.hoa._id, true))) {
            if (method !== 'get' && path !== '/search') throw new RuleError('plan_required', 'A Pro subscription is required.');
            ctx.write = false;
            ctx.readOnly = true;
          }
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
  route('get', '/navigation', ctx => officeNavigation(ctx));
  route('get', '/agency', ctx => workspace(ctx));
  route('get', '/agency/candidate/:key', leaseDraft);
  route('get', '/agency/summary', officeSummary);
  route('get', '/agency/:key/rents', unmatchedRents);
  route('get', '/agency/:key/draft', mandateDraft, true);
  route('get', '/agency/month/:entity/:month', monthlyRentals);
  route('get', '/agency/fees/:month', monthlyFees);
  route('post', '/agency', changeAgency);
  route('post', '/agency/transfers', exportTransfers, true);
  route('post', '/agency/listing/:key', listingAction, true);
  for (const kind of agencyProviders) {
    const accounts = new Connectors(kind, container);
    const path = '/agency/' + kind;
    route('get', path, ctx => accounts.getAll(ctx.hoa._id), true);
    route('put', path + '/:provider', (ctx, body, { provider }) => accounts.save(ctx.hoa._id, provider, body), true);
    route('delete', path + '/:provider', (ctx, body, { provider }) => accounts.remove(ctx.hoa._id, provider), true);
  }
  route('post', '/agency/invite', invite, true);
  route('post', '/agency/preview', preview, false, true);
  route('get', '/agency/:key/report', statement);
  route('get', '/agency/:key/report/:month', statement);
  route('post', '/search', search);
  route('put', '/portfolio', assign, true);
  route('post', '/record', saveRecord);
  route('post', '/batch', batch);
  route('post', '/preview', previewMandates, false, true);
  route('get', '/record/:key/contract', (ctx, body, params) => contract(ctx, params.key));
  route('post', '/record/:key/contract', (ctx, body, params) => contract(ctx, params.key, body || {}));
  route('post', '/record/:key/signed', (ctx, body, params, file) => contract(ctx, params.key, body, file), false, true);
  route('get', '/record/:key', (ctx, body, params) => history(ctx, params.key));
  route('post', '/record/:key/incident', (ctx, body, params) => incident(ctx, params.key));
  route('post', '/record/:key/agenda', (ctx, body, params) => propose(ctx, params.key, body));
  route('post', '/record/:key/files', (ctx, body, params, file) => attachment(ctx, params.key, file), false, true);
  route('get', '/record/:key/files/:file', (ctx, body, params) => attachment(ctx, params.key, null, params.file));
  route('get', '/record/:key/report', (ctx, body, params) => report(ctx, params.key));
  route('post', '/record/:key/share', (ctx, body, params) => report(ctx, params.key, body || {}));
  route('post', '/issue', issue, true);
}
