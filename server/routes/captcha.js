import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pug from 'pug';
import { createLimiter } from './limits.js';

const purposes = ['contact', 'register', 'reset', 'viewing'];
let render;

export function captchaRoute(app, container) {
  app.get('/captcha/:purpose', createLimiter({ minutes: 15, limit: 150, key: () => [] }), async (req, res) => {
    const { purpose } = req.params;
    if (!purposes.includes(purpose)) return res.sendStatus(404);
    const nonce = randomBytes(18).toString('base64');
    res.set({
      'Cache-Control': 'no-store', 'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'self'; style-src 'unsafe-inline'; img-src data: https://www.gstatic.com; script-src 'nonce-" + nonce + "' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/; frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/; connect-src https://www.google.com/recaptcha/"
    });
    try {
      const provider = await container.get('module').getFirst('captcha');
      if (!provider) return res.type('html').send('<!doctype html><title>CAPTCHA</title>');
      render ??= pug.compileFile(fileURLToPath(new URL('./captcha.pug', import.meta.url)));
      res.type('html').send(render({ nonce, en: req.query.lang === 'en', ...await provider.challenge(purpose) }));
    } catch { res.status(503).type('html').send('<p>CAPTCHA indisponible / unavailable</p>'); }
  });
}

export function captcha(container, purpose, optional = false) {
  return async (req, res, next) => {
    const proof = req.body?.captcha;
    if (req.body) delete req.body.captcha;
    if (optional && req.user?._id) return next();
    try {
      const provider = await container.get('module').getFirst('captcha');
      if (provider && !await provider.verify(purpose, proof)) return res.status(400).json({ code: 'captcha' });
    } catch { return res.status(503).json({ code: 'captcha' }); }
    next();
  };
}
