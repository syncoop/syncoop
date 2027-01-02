import { ensure } from '../services/agencyRules.js';
import { importBook } from '../services/addressBooks.js';
import { captcha } from './captcha.js';
import { externalRoutes } from './externalApi.js';
import { resoRoutes } from './reso.js';
import { readFileSync } from 'node:fs';
import { cursor } from '../services/MessageService.js';
import { specialist } from '../services/portfolio.js';
import { officeMessages } from '../db/messages.js';
import { siteFeed, siteMap, inbound, siteInbox, receiveContact, editSite, publicSite, siteSettings } from '../services/agencySite.js';
import { inviteTeam, joinTeam, pendingTeam } from '../services/officeTeam.js';
import { socialLogin } from '../services/agencyOAuth.js';
import { applications, applicationFile, intake, dossierWebhook } from '../services/agencyApplications.js';
import { bankReview, bankMatch, bankImport } from '../services/agencyBank.js';
import { socialSettings } from '../services/agencySocial.js';
import { createLimiter } from './limits.js';
import { subscribed } from '../services/subscriptions.js';
import { RuleError } from '../services/errors.js';
import { receiveFile } from './condominium/route.js';
import { contract } from '../services/syndic/contract.js';
import { officeContext, office, officeNavigation, officeSummary, assign, batch, previewMandates, search, saveRecord, history, incident, issue, propose, attachment, report } from '../services/office.js';
import { sendError } from './errors.js';
import { keyRegister, followVisit, sendCrmContact, commercialAction, tradeReport, splitBill, configureNotices, receiveLead, leadKey, socialPublication, destinationAction, shareFeed, sharedFeed, exportListings, publicVisit, configureVisits, configureRoutines, changeProvider, signedMandate, automateMonth, changeAgency, exportTransfers, issueAgencyFee, invite, leaseDraft, listingAction, mandateDraft, monthlyFees, monthlyRentals, portal, preview, statement, unmatchedRents, workspace } from '../services/agency.js';
import { agencyProviders } from '../services/agencyProviders.js';
import { Connectors } from '../services/connectors.js';

export function officeRoutes(app, container) {
  const auth = container.get('authentication');
  const service = container.get('hoa');
  const optionalSession = (req, res, next) => req.headers.authorization ? auth.authenticateAccessToken(req, res, next) : next();
  const visit = sendCode => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      res.json(await publicVisit(container, req.user, req.params.token, req.method === 'POST' ? req.body || {} : undefined, sendCode));
    } catch {
      res.status(400).json({ code: 'visit_unavailable' });
    }
  };
  const limitVisits = limit => createLimiter({ minutes: 15, limit, key: () => [] });
  const contactScript = readFileSync(new URL('../services/agencyContact.js', import.meta.url), 'utf8');
  app.post('/agence/:slug', limitVisits(10), optionalSession, captcha(container, 'contact', true), async (req, res) => {
    try {
      await receiveContact(container, req.params.slug, req.query, req.user, req.body);
      res.sendStatus(204);
    } catch { res.sendStatus(400); }
  });
  app.get('/agence/:slug', limitVisits(600), async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    try {
      if (req.query.feed !== undefined) {
        const feed = await siteFeed(container, req.params.slug, req.query);
        return feed ? res.type(feed.type).send(feed.content) : res.sendStatus(404);
      }
      if (req.query.sitemap === 'xml') {
        const xml = await siteMap(container, req.params.slug);
        return xml ? res.type('application/xml').send(xml) : res.sendStatus(404);
      }
      if (req.query.form === 'script') return res.type('js').send(contactScript);
      const html = await publicSite(container, req.params.slug, req.query);
      if (!html) return res.sendStatus(404);
      res.type('html').send(html);
    } catch (error) { next(error); }
  });
  app.post('/agency-replies', limitVisits(100), async (req, res) => {
    try {
      const provider = await container.get('module').getFirst('agencyreply');
      const key = provider?.receive(req.headers.authorization, req.body);
      if (!key) return res.sendStatus(403);
      await inbound(container, key, req.body.text, null, req.body.from);
      res.sendStatus(204);
    } catch { res.sendStatus(400); }
  });
  app.post('/listing-leads', limitVisits(100), async (req, res) => {
    try {
      await receiveLead(container, req.headers.authorization, req.body);
      res.sendStatus(204);
    } catch { res.sendStatus(400); }
  });
  app.post('/dossierfacile/webhook', async (req, res) => {
    try {
      res.sendStatus(await dossierWebhook(container, req.get('x-api-key'), req.body) ? 200 : 403);
    } catch { res.sendStatus(400); }
  });
  const apply = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      res.json(await intake(container, req.user, req.params.token, req.method === 'POST' ? req.body || {} : undefined, req.file));
    } catch { res.sendStatus(400); }
  };
  app.get('/applications/:token', limitVisits(100), optionalSession, apply);
  app.post('/applications/:token', auth.authenticateAccessToken, limitVisits(30), receiveFile, apply);
  app.get('/agency-document/:key/:slot', auth.authenticateAccessToken, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const doc = await applicationFile({ container, reader: String(req.user._id) }, null, req.params);
      if (doc.url) return res.json(doc);
      res.attachment().type(doc.type).send(doc.content);
    } catch { res.sendStatus(404); }
  });
  app.get('/visits-public/:token', limitVisits(100), optionalSession, visit(false));
  const verifyViewing = captcha(container, 'viewing', true);
  // A booking with a challenge must redeem the code issued by the protected /code route.
  app.post('/visits-public/:token', limitVisits(10), optionalSession, (req, res, next) => {
    if (typeof req.body?.challenge === 'string' && /^[a-f0-9]{24}$/.test(req.body.challenge)) {
      delete req.body.captcha;
      return next();
    }
    return verifyViewing(req, res, next);
  }, visit(false));
  app.post('/visits-public/:token/code', limitVisits(10), optionalSession, verifyViewing,
    createLimiter({ minutes: 15, limit: 3, shared: true, key: req => [typeof req.body?.email === 'string' && req.body.email.trim().toLowerCase()] }),
    visit(true));
  app.get('/listing-feeds/:token', createLimiter({ minutes: 15, limit: 60, key: () => [] }), async (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    try {
      const feed = await sharedFeed(container, req.params.token);
      res.type(feed.type).send(feed.content);
    } catch {
      res.sendStatus(404);
    }
  });
  const client = async (req, res) => {
    try {
      const result = await portal(container, req.user, req.method === 'POST' ? req.body : undefined, req.params.report, req.params.month, req.file);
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
  app.post('/agency-portal', auth.authenticateAccessToken, receiveFile, client);
  app.post('/team/join', auth.authenticateAccessToken, async (req, res) => {
    try {
      res.json(await joinTeam(container, req.user._id, req.body?.token));
    } catch (error) { sendError(res, error); }
  });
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
          ctx.secured = req.user.secured;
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
          const data = await handler(ctx, req.body, req.params, req.file, req.query);
          if (data.content) return res.set('Cache-Control', 'no-store').type(data.type).send(data.content);
          res.set('Cache-Control', 'no-store').json(data);
        } catch (error) {
          sendError(res, error);
        }
      });
  };
  resoRoutes(app, route, container);
  externalRoutes(app, route, container);
  route('get', '', ctx => office(ctx));
  route('get', '/navigation', ctx => officeNavigation(ctx));
  route('get', '/agency', ctx => workspace(ctx));
  route('post', '/agency/trade', commercialAction);
  route('get', '/agency/keys/:key', (ctx, _, params) => keyRegister(ctx, null, params));
  route('post', '/agency/keys/:key', keyRegister);
  route('post', '/agency/trade/:key/visit/:index', followVisit);
  route('get', '/agency/trade/:key/visit/:index', tradeReport);
  route('post', '/agency/trade/:key/invoice', splitBill);
  route('get', '/agency/candidate/:key', leaseDraft);
  route('get', '/agency/summary', officeSummary);
  route('get', '/agency/:key/rents', unmatchedRents);
  route('post', '/agency/:key/signed', signedMandate, true, true);
  route('get', '/agency/:key/draft', mandateDraft, true);
  route('post', '/agency/applications/:key', applications, true);
  route('get', '/agency/document/:key/:slot', applicationFile, true);
  route('post', '/agency/notices', configureNotices, true);
  route('post', '/agency/bank/import', bankImport, true, true);
  route('get', '/agency/bank/review/:until', bankReview, true);
  route('post', '/agency/bank/match', bankMatch, true);
  route('post', '/agency/visits', configureVisits, true);
  route('post', '/agency/routines', configureRoutines, true);
  route('post', '/agency/automation/:month', automateMonth, true);
  route('get', '/agency/month/:entity/:month', monthlyRentals);
  route('get', '/agency/fees/:month', monthlyFees);
  route('post', '/agency/fees/:month/:mandate', issueAgencyFee, true);
  route('post', '/agency', changeAgency);
  route('post', '/addressbook/import', importBook);
  route('get', '/addressbook', async ctx => {
    const server = container.get('addressbookserver');
    if (!ctx.write || (specialist(ctx.profile) && !ctx.agent)) return {};
    return { client: !specialist(ctx.profile) && !!await container.get('module').getFirst('addressbook'),
      access: await server.isActive() ? await server.getAccess(ctx.actor, ctx.hoa._id) : undefined };
  });
  route('post', '/addressbook', async (ctx, body) => {
    const server = container.get('addressbookserver');
    ensure(ctx.write && (!specialist(ctx.profile) || ctx.agent) && await server.isActive());
    if (body.action === 'create') return server.createAccess(ctx.actor, ctx.hoa._id);
    if (body.action === 'remove') await server.removeAccess(ctx.actor, ctx.hoa._id);
    return {};
  });
  route('post', '/agency/transfers', exportTransfers, true);
  route('post', '/agency/leads/:provider', leadKey, true);
  route('post', '/agency/destinations', destinationAction, true);
  route('post', '/agency/export/:provider', shareFeed, true);
  route('get', '/agency/export/:provider', exportListings, true);
  route('get', '/agency/export/:provider/:format', exportListings, true);
  route('post', '/agency/social-login/:provider', socialLogin, true);
  route('post', '/agency/social-settings', socialSettings, true);
  route('post', '/agency/social/:key', socialPublication, true);
  route('post', '/agency/listing/:key', listingAction, true);
  route('post', '/agency/crm/:provider/:key', sendCrmContact, true);
  for (const kind of [...agencyProviders, 'crmprovider']) {
    const accounts = new Connectors(kind, container);
    const path = '/agency/' + kind;
    route('get', path, ctx => accounts.getAll(ctx.hoa._id), true);
    route('put', path + '/:provider', (ctx, body, { provider }) => changeProvider(ctx, kind, provider, () => accounts.save(ctx.hoa._id, provider, body)), true);
    route('delete', path + '/:provider', (ctx, body, { provider }) => changeProvider(ctx, kind, provider, () => accounts.remove(ctx.hoa._id, provider)), true);
  }
  route('post', '/agency/invite', invite, true);
  route('post', '/agency/preview', preview, false, true);
  route('get', '/agency/:key/report', statement);
  route('get', '/agency/:key/report/:month', statement);
  route('post', '/search', search);
  route('put', '/portfolio', assign, true);
  route('get', '/team', pendingTeam, true);
  route('post', '/site/messages', siteInbox, false, true);
  route('get', '/site/messages', (ctx, _, params, file, query) => siteInbox(ctx, null, params, file, query));
  route('get', '/messages', async (ctx, _, params, file, query) => {
    // officeContext already limits entities to the assigned portfolio. Neither
    // support grants nor specialist roles give access to the agency inbox.
    const members = [ctx.hoa.owner, ...(ctx.hoa.users || []), ...(ctx.hoa.accountants || [])];
    if (specialist(ctx.profile) || !members.some(user => String(user) === String(ctx.actor))) return [];
    const grouped = query.threads === 'true';
    const entities = query.property ? ctx.entities.filter(c => String(c._id) === query.property) : ctx.entities;
    const rows = await officeMessages(entities, ctx.actor, cursor(query), grouped, query.q, query.state);
    return grouped ? container.get('message').withNames(rows) : rows;
  });
  route('get', '/site', siteSettings, true);
  route('post', '/site', editSite, true);
  route('post', '/team', inviteTeam, true);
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
