import multer from 'multer';
import { sendError } from '../errors.js';

/** Letters: the same for a condominium and an SCI. Only for the managers and the accountants, as they contain the addresses. */
export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const mail = container.get('mail');
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1000 } }).single('file');
  const receive = (req, res, next) => upload(req, res, (error) => (error ? sendError(res, error) : next()));
  const checkReader = (req, res, next) => (req.permissions.includes('write') || req.permissions.includes('audit') ? next() : res.sendStatus(401));

  const route = (method, path, task, action = undefined, ...before) => {
    app[method]('/condominium/:condoid/mail' + path, authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, method === 'get' ? 'read' : 'write'), checkReader, ...before, async (req, res) => {
      try {
        const result = await task(req.condo, { ...req.params, body: req.body ?? {}, file: req.file });
        if (result === null || result === undefined || result.matched === 0) {
          return res.sendStatus(404);
        }
        if (Buffer.isBuffer(result)) {
          return res.contentType('application/pdf').send(result);
        }
        res.json(result);
        if (action) {
          container.get('track').create({ user: req.user._id, condo: req.params.condoid, action, objecttype: 'mailing', objectid: req.params.mailingid || result.batch || req.params.condoid });
        }
      } catch (error) {
        sendError(res, error);
      }
    });
  };

  route('get', '', (condo) => mail.getAll(condo));
  route('get', '/document/:docid', (condo, { docid }) => mail.getOptions(condo, docid));
  route('post', '', (condo, { body }) => mail.create(condo, body), 'created');
  route('put', '/choice', (condo, { body }) => mail.saveChoice(condo, body), 'choice');
  route('get', '/:mailingid/letter', (condo, { mailingid }) => mail.readFile(condo, mailingid));
  route('get', '/:mailingid/proof/:fileid', (condo, { mailingid, fileid }) => mail.readFile(condo, mailingid, fileid));
  route('post', '/:mailingid/proof', (condo, { mailingid, file }) => (file ? mail.uploadProof(condo, mailingid, file.buffer) : null), 'proof', receive);
  route('put', '/:mailingid/state', (condo, { mailingid, body }) => mail.recordEvent(condo, mailingid, body), 'updated');
  route('put', '/:mailingid/cancel', (condo, { mailingid }) => mail.cancel(condo, mailingid), 'canceled');
  route('put', '/:mailingid/retry', (condo, { mailingid, body }) => mail.retry(condo, mailingid, body), 'retried');
  route('put', '/:mailingid/refresh', (condo, { mailingid }) => mail.refresh(condo, mailingid));
}
