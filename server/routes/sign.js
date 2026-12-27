import { sendError } from './errors.js';
import { createLimiter } from './limits.js';

/** Page of somebody who signs a document: the token of their link replaces the session. */
export default function (app, container) {
  const service = container.get('signature');
  const getToken = (req) => req.get('Signature-Token');
  const limits = {
    address: createLimiter({ minutes: 15, limit: 100, key: () => [] }),
    code: createLimiter({ minutes: 60, limit: 5, key: (req) => [String(getToken(req)).slice(0, 37)], shared: true })
  };

  const checkLink = async (req, res, next) => {
    try {
      req.link = await service.getByToken(getToken(req));
      next();
    } catch (error) {
      sendError(res, error);
    }
  };

  const route = (method, path, task, action = undefined, ...before) => app[method]('/sign' + path, limits.address, checkLink, ...before, async (req, res) => {
    try {
      const result = await task(req.link, req.body ?? {}, req.ip);
      if (Buffer.isBuffer(result)) {
        return res.contentType('application/pdf').send(result);
      }
      res.json(result);
      if (action) {
        const { condo, _id } = req.link.request;
        container.get('track').create({ condo, action, objecttype: 'signature', objectid: _id });
      }
    } catch (error) {
      sendError(res, error);
    }
  });

  route('get', '', (link) => service.prepareForLink(link));
  route('get', '/document', (link) => service.readForLink(link));
  route('post', '/code', (link) => service.sendCode(link), undefined, limits.code);
  route('post', '', (link, body, ip) => service.signWithLink(link, body, ip), 'signed');
  route('post', '/refusal', (link, body) => service.refuse(link, body), 'refused');
}
