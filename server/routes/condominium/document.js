import { createLimiter } from '../limits.js';
import { sendError } from '../errors.js';
import { id } from '../../db/connection.js';
import { MIME } from '../../services/files.js';
import { receiveFile } from './route.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const documents = container.get('document');

  const track = function (req, doc, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'document',
      objectid: doc
    });
  }

  const getReader = async function (req) {
    const permissions = req.permissions ?? await condominiums.getCondoPermissionsForUser(req.condo, req.user._id);
    return { userid: id(req.user._id.toString()), manager: permissions.includes('write') || permissions.includes('audit') };
  }

  app.get('/condominium/:condoid/document', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    // TODO: add filters support like req.query.year, req.query.category etc...
    getReader(req).then((reader) => documents.getAll(req.params.condoid, reader)).then(async (docs) => {
      res.json(docs);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/document/categories', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    documents.getCategories(req.params.condoid).then((categories) => res.json(categories)).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/document/upload', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), receiveFile, (req, res) => {
    documents.upload(req.condo, req.file?.buffer, req.body ?? {}).then((doc) => {
      res.json(doc);
      track(req, doc._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/document/readers', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    documents.getMembers(req.condo).then((list) => res.json(list)).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/document/:docid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    documents.update(req.condo, req.params.docid, req.body ?? {}).then((result) => {
      if (!result.matched) return res.sendStatus(404);
      res.json(result);
      track(req, req.params.docid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  const pdfsign = container.get('pdfsign');
  const limit = createLimiter({ minutes: 60, limit: 30, key: req => ['pdfsign', req.user._id], shared: true });
  app.get('/condominium/:condoid/document/tools', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), async (req, res) => {
    try {
      const permissions = await condominiums.getCondoPermissionsForUser(req.condo, req.user._id);
      res.json(await pdfsign.options(req.condo, permissions.includes('write')));
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/condominium/:condoid/document/:docid/pdfsign/:provider', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), limit, async (req, res) => {
    try {
      const file = await pdfsign.sign(req.condo, req.params.docid, req.params.provider, req.body?.test);
      if (!file) return res.sendStatus(404);
      res.contentType(MIME.pdf).set({ 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment', 'Cache-Control': 'no-store' }).send(file);
      track(req, req.params.docid, 'pdfsigned');
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/condominium/:condoid/document/:docid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    getReader(req).then((reader) => documents.getById(req.params.condoid, req.params.docid, reader)).then((doc) => {
      if (doc == null) return res.sendStatus(404);
      res.json(doc);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/document/:docid/download', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    getReader(req).then((reader) => documents.downloadById(req.params.condoid, req.params.docid, reader)).then((doc) => {
      if (doc == null) return res.sendStatus(404);
      res.contentType(MIME[doc.filetype]).set({ 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment' }).send(doc.content);
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/document/:docid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    documents.remove(req.params.condoid, req.params.docid).then((removal) => {
      res.json(removal);
      track(req, req.params.docid, 'deleted');
    }).catch((error) => sendError(res, error));
  });
}
