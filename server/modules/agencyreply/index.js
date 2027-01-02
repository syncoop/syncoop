import { createHash, timingSafeEqual } from 'node:crypto';
import { getSettings } from '../settings.js';

const id = 'agencyreply';
const digest = value => createHash('sha256').update(value).digest();
export default {
  id, kind: id, name: 'Inbound email · Syncoop', data: [], domains: () => [], isDefault: () => false,
  description: {
    fr: 'Rattache les réponses par e-mail aux demandes de vitrine via une passerelle entrante authentifiée. Configurer un domaine de réception dédié.',
    en: 'Links email replies to website enquiries through an authenticated inbound gateway. Configure a dedicated receiving domain.'
  },
  settings: [{ key: 'domain', pattern: /^(?:[a-z0-9-]+[.])+[a-z]{2,}$/ }, { key: 'secret', secret: true, pattern: /^[!-~]{32,128}$/ }],
  address(key) { return 'reply+' + key + '@' + getSettings(id).domain; },
  receive(auth, body) {
    const { secret } = getSettings(id);
    if (!secret || !auth || !timingSafeEqual(digest(auth), digest('Bearer ' + secret))) return;
    if (typeof body?.from !== 'string' || !body.from || typeof body.to !== 'string') return;
    const key = body.to.match(/^reply[+]([a-f0-9]{48})@/)?.[1];
    if (key && body.to === this.address(key)) return key;
  }
};
