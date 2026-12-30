import { sendError } from '../../errors.js';
import multer from 'multer';
import { getFecHistory, getOriginalFec, importFec } from '../../../services/fecimport.js';
import { InvalidRequestError } from '../../../services/errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const accounting = container.get('accounting');
  const privacy = container.get('balanceprivacy');
  const manager = [authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write')];
  const path = '/condominium/:condoid/accounting/fec';
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 10, fields: 1, fieldSize: 256 * 1024 } }).array('files');
  const receive = (req, res, next) => upload(req, res, error => error ? sendError(res, error) : next());
  for (const step of ['preview', 'import']) {
    app.post(path + '/' + step, ...manager, receive, async (req, res) => {
      try {
        let options;
        try {
          options = JSON.parse(req.body?.options || '{}');
        } catch {
          throw new InvalidRequestError('Invalid FEC options.');
        }
        if (!options || typeof options !== 'object') throw new InvalidRequestError('Invalid FEC options.');
        const result = await importFec(accounting, req.condo, req.user, req.files || [], options, step === 'import');
        if (result.imported) container.get('track').create({ user: req.user._id, condo: req.params.condoid, action: 'imported', objecttype: 'condominium', objectid: req.params.condoid });
        res.json(result);
      } catch (error) {
        sendError(res, error);
      }
    });
  }
  app.get(path, ...manager, async (req, res) => {
    try {
      res.json(await getFecHistory(req.condo));
    } catch (error) {
      sendError(res, error);
    }
  });
  app.get(path + '/:exerciseid/original', ...manager, async (req, res) => {
    try {
      const file = await getOriginalFec(req.condo, req.params.exerciseid);
      if (!file) return res.sendStatus(404);
      res.attachment(file.filename).type('application/octet-stream').send(Buffer.from(file.data, 'base64'));
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid/fec', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), async (req, res) => {
    try {
      if (await privacy.getReader(req)) return res.sendStatus(403);
      const file = await accounting.getEntriesFile(req.condo, req.params.exerciseid, req.query.validate === 'true');
      return file ? res.json(file) : res.sendStatus(404);
    } catch (error) {
      sendError(res, error);
    }
  });

  /** Before any change made by the user. */
  const checkChange = (req, res, next) => accounting.checkManualChange(req.condo, { exerciseid: req.params.exerciseid, entryid: req.params.entryid }).then(() => next(), (error) => sendError(res, error));

  const track = function (req, entry, action, previous = undefined) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'accountingentry',
      objectid: entry,
      ...(previous && { previous })
    });
  }

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid/entries', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAllEntriesOnExercise(req.params.condoid, req.params.exerciseid).then(async (entries) => {
      const reader = await privacy.getReader(req);
      res.json(reader ? entries.map((entry) => reader.getEntry(entry)) : entries);
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/accounting/exercise/:exerciseid/entry', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), checkChange, (req, res) => {
    accounting.createManualEntry(req.condo, req.params.exerciseid, req.body ?? {}).then((entry) => {
      res.json(entry);
      track(req, entry._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/accounting/entry/:entryid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), checkChange, (req, res) => {
    let previous;
    accounting.getEntryById(req.params.condoid, req.params.entryid).then((entry) => {
      previous = entry;
      return accounting.updateEntry(req.params.condoid, req.params.entryid, req.body ?? {});
    }).then((entry) => {
      res.json(entry);
      track(req, req.params.entryid, 'updated', previous);
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/accounting/entry/:entryid/state', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), checkChange, (req, res) => {
    accounting.updateEntryState(req.params.condoid, req.params.entryid, req.body.state).then((state) => {
      res.json(state);
      track(req, req.params.entryid, ['confirmed', 'canceled'].includes(req.body.state) ? req.body.state : 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/accounting/entry/:entryid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getEntryById(req.params.condoid, req.params.entryid, req.query.withRefs).then(async (entry) => {
      if (entry == null) return res.sendStatus(404);
      const reader = await privacy.getReader(req);
      res.json(reader ? reader.getEntry(entry) : entry);
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/accounting/entry/:entryid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), checkChange, (req, res) => {
    let previous;
    accounting.getEntryById(req.params.condoid, req.params.entryid).then((entry) => {
      previous = entry;
      return accounting.removeEntry(req.params.condoid, req.params.entryid);
    }).then((removal) => {
      res.json(removal);
      track(req, req.params.entryid, removal.reversed ? 'reversed' : 'deleted', previous);
    }).catch((error) => sendError(res, error));
  });
}
