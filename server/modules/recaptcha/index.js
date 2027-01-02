import { createHttp } from '../http.js';
import { getSettings } from '../settings.js';
import config from '../../config.js';

const id = 'recaptcha';
const domains = ['www.google.com', 'www.gstatic.com', 'recaptcha.google.com'];
const http = createHttp({ id, domains });

export default {
  id, domains, kind: 'captcha', name: 'Google reCAPTCHA v2', data: ['captchaResponse'], isDefault: () => false,
  description: {
    fr: 'Vérifie les formulaires publics avec la case à cocher Google reCAPTCHA v2. Ajouter les domaines dédiés dans Google et ci-dessous.',
    en: 'Checks public forms with the Google reCAPTCHA v2 checkbox. Add custom domains in Google and below.'
  },
  settings: [{ key: 'sitekey' }, { key: 'secret', secret: true, boundTo: 'sitekey' }, { key: 'hosts', optional: true }],
  challenge() {
    return { sitekey: getSettings(id).sitekey };
  },
  async verify(purpose, proof) {
    if (typeof proof?.token !== 'string' || !proof.token || proof.token.length > 8192) return false;
    const { secret, hosts } = getSettings(id);
    const response = await http.request('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret, response: proof.token })
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true && !!result.hostname &&
      [new URL(config.websiteRoot).hostname, ...(hosts || '').toLowerCase().split(',').map(h => h.trim())].includes(result.hostname);
  }
};
