import express from 'express';
import { createLimiter } from './limits.js';

const READING = ['GET', 'HEAD', 'PROPFIND', 'REPORT'];

/**
 * The calendars for the applications of the users, at the address of the website. They have their own password, and no session. It is used before the rules for the
 * browsers: OPTIONS is a question of the protocol here, and no page of another website can read the answers.
 */
export default function (app, container) {
  mount(app, container, 'caldav', 'calendarserver', 'calendar-access');
  mount(app, container, 'carddav', 'addressbookserver', 'addressbook');
}

function mount(app, container, protocol, kind, capability) {
  const server = container.get(kind);
  const base = '/' + protocol;
  const send = (task) => async (req, res) => {
    try {
      await task(req, res);
    } catch (error) {
      container.get('logger').error(error);
      res.sendStatus(500);
    }
  };
  const check = async (req, res, next) => (await server.isActive() ? next() : res.sendStatus(404));
  // The passwords are made here, and too long to be guessed
  const limit = createLimiter({ minutes: 1, limit: 600, key: () => [protocol] });

  app.all('/.well-known' + base, check, (req, res) => res.redirect(301, base + '/'));
  app.use(base, check, limit, express.text({ type: () => true, limit: '200kb' }), send(async (req, res) => {
    res.set({ DAV: '1, ' + capability, Allow: ['OPTIONS', ...READING].join(', '), 'Cache-Control': 'private, no-cache' });
    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }
    const user = await server.authenticate(req.headers.authorization);
    if (!user) {
      return res.set('WWW-Authenticate', 'Basic realm="Syncoop", charset="UTF-8"').sendStatus(401);
    }
    if (!READING.includes(req.method)) {
      // Not 401: the application would ask for the password again
      return res.sendStatus(403);
    }
    const { status, type, content = '', etag } = await server.handle(user, { method: req.method, path: base + req.path, depth: req.headers.depth, body: typeof req.body === 'string' ? req.body : '' });
    if (etag) {
      res.set('ETag', etag);
      if (req.headers['if-none-match'] === etag) {
        return res.status(304).end();
      }
    }
    // Set by hand: Express would add its own ETag to `send`
    res.status(status).set({ ...(type && { 'Content-Type': type }), 'Content-Length': Buffer.byteLength(content) });
    res.end(req.method === 'HEAD' ? undefined : content);
  }));
}
