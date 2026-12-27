import { getCertificates } from '../services/mail/seal.js';
import { sendError } from './errors.js';
import { createLimiter } from './limits.js';

/** Page of somebody who received a letter by digital delivery: the token of their link replaces the session. */
export default function (app, container) {
  const deliveries = container.get('delivery');
  const getToken = (req) => req.get('Delivery-Token');
  const limits = {
    address: createLimiter({ minutes: 15, limit: 100, key: () => [] }),
    code: createLimiter({ minutes: 60, limit: 5, key: (req) => [String(getToken(req)).slice(0, 24)], shared: true })
  };

  const checkLink = async (req, res, next) => {
    try {
      req.mailing = await deliveries.getByToken(getToken(req));
      next();
    } catch (error) {
      sendError(res, error);
    }
  };

  const track = ({ mailing }, action) => container.get('track').create({ condo: mailing.condo, action, objecttype: 'mailing', objectid: mailing._id });
  const sendFile = (res, content) => (content ? res.contentType('application/pdf').send(content) : res.sendStatus(404));

  app.get('/delivery', limits.address, checkLink, (req, res) => res.json(deliveries.prepare(req.mailing)));

  app.post('/delivery/code', limits.address, checkLink, limits.code, (req, res) => {
    deliveries.sendCode(req.mailing).then((result) => res.json(result)).catch((error) => sendError(res, error));
  });

  app.post('/delivery/answer', limits.address, checkLink, (req, res) => {
    deliveries.answer(req.mailing, req.body ?? {}, req.ip).then((result) => {
      res.json(result);
      track(req, result.state);
    }).catch((error) => sendError(res, error));
  });

  app.get('/delivery/letter', limits.address, checkLink, (req, res) => {
    deliveries.readLetter(req.mailing).then((content) => sendFile(res, content)).catch((error) => sendError(res, error));
  });

  app.get('/delivery/proof', limits.address, checkLink, (req, res) => {
    deliveries.readProof(req.mailing).then((content) => sendFile(res, content)).catch((error) => sendError(res, error));
  });

  /** To check the seal of a proof. */
  app.get('/delivery/certificates', limits.address, (req, res) => {
    container.get('module').getFirst('timestamp').then(getCertificates).then((result) => res.json(result)).catch((error) => sendError(res, error));
  });
}
