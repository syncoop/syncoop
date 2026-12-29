import multer from 'multer';
import { InvalidRequestError } from '../../services/errors.js';
import { sendError } from '../errors.js';

const MAX_BYTES = 5 * 1024 * 1024;

/** Lots, owners and balances of a condominium which existed before. */
export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const imports = container.get('condominiumimport');
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1, fields: 5, fieldSize: 5000 } }).single('file');
  const receive = (req, res, next) => upload(req, res, (error) => (error ? sendError(res, error) : next()));

  const route = (path, task) => app.post('/condominium/:condoid' + path, authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), receive, async (req, res) => {
    if (req.condo.type === 'sci') {
      return res.sendStatus(404);
    }
    try {
      if (!req.file) {
        throw new InvalidRequestError('A file is required.');
      }
      res.json(await task(req, req.file.buffer));
    } catch (error) {
      sendError(res, error);
    }
  });

  const parse = (value) => {
    try {
      return JSON.parse(value || '{}') ?? {};
    } catch {
      throw new InvalidRequestError('Invalid import options.');
    }
  };

  route('/import/preview', (req, file) => imports.preview(req.condo, file, { suggest: req.body?.suggest === '1', mapping: req.body?.mapping && parse(req.body.mapping) }));
  route('/import', async (req, file) => {
    const result = await imports.apply(req.condo, file, { balances: parse(req.body?.balances), mapping: req.body?.mapping && parse(req.body.mapping) });
    container.get('track').create({ user: req.user._id, condo: req.params.condoid, action: 'imported', objecttype: 'condominium', objectid: req.params.condoid });
    return result;
  });
}
