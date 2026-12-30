import multer from 'multer';
import config from '../../config.js';
import { id } from '../../db/connection.js';
import { MIME } from '../../services/files.js';
import { sendError } from '../errors.js';

const receiver = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.upload.maxbytes, files: 1, fields: 10, fieldSize: 20000 } }).single('file');
/** One file in memory: it is checked before it is written. */
export const receiveFile = (req, res, next) => receiver(req, res, (error) => (error ? sendError(res, error) : next()));

/**
 * Create the routes of a part of a condominium or an SCI. The reader has to manage it, or to check its accounts, unless `everybody` is set.
 * With `open`, the co-owners and the associates can also change something: the task has to check what. It gets `reader`, whose `manager` is true
 * for those who see everything. The task returns what to send, or null for an unknown object.
 */
export function createRouter(app, container, base, objecttype, { entityType } = {}) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const checkType = (req, res, next) => req.condo.type === entityType ? next() : res.sendStatus(401);
  const checkReader = (req, res, next) => (req.permissions.includes('write') || req.permissions.includes('audit') ? next() : res.sendStatus(401));

  return (method, path, task, { action, everybody = false, open = false, upload } = {}) => {
    app[method]('/condominium/:condoid/' + base + path, authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, method === 'get' ? 'read' : (open ? 'participate' : 'write')), ...(entityType ? [checkType] : []), ...(everybody || open ? [] : [checkReader]), ...(upload ? [upload] : []), async (req, res) => {
      try {
        const manager = req.permissions.includes('write') || (method === 'get' && req.permissions.includes('audit'));
        const result = await task(req.condo, { ...req.params, permissions: req.permissions, body: req.body ?? {}, query: req.query, user: req.user, ip: req.ip, file: req.file, reader: { user: id(req.user._id.toString()), manager } });
        if (result === null || result === undefined || result.matched === 0 || result.deleted === 0) {
          return res.sendStatus(404);
        }
        if (result.filetype && Buffer.isBuffer(result.content)) {
          if (result.volatile) {
            res.set('Cache-Control', 'no-store');
          }
          return res.contentType(MIME[result.filetype]).set('X-Content-Type-Options', 'nosniff').send(result.content);
        }
        if (Buffer.isBuffer(result)) {
          return res.contentType(result.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : 'application/xml').send(result);
        }
        res.json(result);
        if (action) {
          container.get('track').create({ user: req.user._id, condo: req.params.condoid, action, objecttype, objectid: req.params.itemid || result._id || req.params.condoid });
        }
      } catch (error) {
        sendError(res, error);
      }
    });
  };
}
