import { InvalidRequestError } from '../../services/errors.js';
import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const messages = container.get('message');

  const track = function (req, message, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'message',
      objectid: message
    });
  }

  app.get('/condominium/:condoid/message', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    // TODO: add filters support like req.query.year, pagination, etc...
    messages.getAll(req.params.condoid, req.user._id, req.query.withRefs, undefined, req.query.limit ? parseInt(req.query.limit) : 50, req.query.private === undefined || req.query.private === 'true', req.query.global === undefined || req.query.global === 'true').then(async (msgs) => {
      res.json(msgs);
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/message/:thread', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    // TODO: add filters support like req.query.year, pagination, etc...
    messages.getAll(req.params.condoid, req.user._id, req.query.withRefs, req.params.thread, req.query.limit ? parseInt(req.query.limit) : 50).then(async (msgs) => {
      res.json(msgs);
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/message/:userid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'participate'), (req, res) => {
    condominiums.getMember(req.condo, req.params.userid).then((member) => {
      if (!member) {
        throw new InvalidRequestError('Unknown member.');
      }
      return messages.sendMessage(req.params.condoid, req.user._id, req.body, req.params.userid);
    }).then((message) => {
      res.json(message);
      track(req, message._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/message', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'participate'), (req, res) => {
    if (!req.permissions.includes('write') && req.condo.type !== 'sci' && req.condo.ownerBroadcasts !== true) {
      return res.sendStatus(401);
    }
    messages.sendMessage(req.params.condoid, req.user._id, req.body).then((message) => {
      res.json(message);
      track(req, message._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/message/:msgid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    messages.remove(req.user._id, req.params.msgid).then((removal) => {
      res.json(removal);
      track(req, req.params.msgid, 'deleted');
    }).catch((error) => sendError(res, error));
  });
}
