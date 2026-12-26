import { sendError } from '../../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const accounting = container.get('accounting');
  const privacy = container.get('balanceprivacy');

  /** Before any change made by the user. */
  const checkChange = (req, res, next) => accounting.checkManualChange(req.condo, { exerciseid: req.params.exerciseid, entryid: req.params.entryid, isExercise: true }).then(() => next(), (error) => sendError(res, error));

  const track = function (req, entry, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'accountingexercise',
      objectid: entry
    });
  }

  app.get('/condominium/:condoid/accounting/exercises', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getAllExercises(req.params.condoid).then(async (exercises) => {
      res.json(exercises);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/accounting/exercise/current', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getCurrentExercise(req.params.condoid).then(async (exercise) => {
      res.json(exercise);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    accounting.getExercise(req.params.condoid, req.params.exerciseid).then(async (exercise) => {
      res.json(exercise);
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/accounting/exercise', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), checkChange, (req, res) => {
    accounting.createExercise(req.params.condoid, req.body, req.condo.region).then((exercise) => {
      res.json(exercise);
      track(req, exercise._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  const closing = container.get('closing');
  const onlyCondominium = (req, res, next) => (req.condo.type === 'sci' ? res.sendStatus(404) : next());

  app.get('/condominium/:condoid/accounting/exercise/:exerciseid/statements', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), onlyCondominium, (req, res) => {
    closing.getStatements(req.condo, req.params.exerciseid).then(async (statements) => {
      if (!statements) return res.sendStatus(404);
      const reader = await privacy.getReader(req);
      res.json(reader ? { ...statements, situation: reader.getSituation(statements.situation, statements.exercise) } : statements);
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/accounting/exercise/:exerciseid/statements', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), onlyCondominium, (req, res) => {
    closing.generateDocument(req.condo, req.params.exerciseid).then((created) => (created ? res.json(created) : res.sendStatus(404))).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/accounting/exercise/:exerciseid/approval', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), onlyCondominium, (req, res) => {
    closing.approve(req.condo, req.params.exerciseid, req.body ?? {}).then((updated) => {
      if (!updated) return res.sendStatus(404);
      res.json(updated);
      track(req, req.params.exerciseid, 'approval');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/accounting/voted/:year', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), onlyCondominium, (req, res) => {
    Promise.resolve().then(() => closing.saveVoted(req.condo, req.params.year, req.body?.lines)).then((saved) => {
      res.json(saved);
      track(req, req.condo._id, 'votedbudget');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/accounting/exercise/:exerciseid/state', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    accounting.changeExerciseState(req.condo, req.params.exerciseid, req.body.state).then((updated) => {
      res.json(updated);
      track(req, req.params.exerciseid, 'updated');
    }).catch((error) => sendError(res, error));
  })

  app.put('/condominium/:condoid/accounting/exercise/:exerciseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), checkChange, (req, res) => {
    accounting.updateExercise(req.params.condoid, req.params.exerciseid, req.body).then((exercise) => {
      res.json(exercise);
      track(req, req.params.exerciseid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/accounting/exercise/:exerciseid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), checkChange, (req, res) => {
    accounting.removeExercise(req.params.condoid, req.params.exerciseid).then((removal) => {
      res.json(removal);
      track(req, req.params.exerciseid, 'deleted');
    }).catch((error) => sendError(res, error));
  });
}
