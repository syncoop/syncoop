import { RuleError } from '../services/errors.js';
import { requestOutside } from './outside.js';
import { getSettings } from './settings.js';

/**
 * What the drives (WebDAV) and the calendars (CalDAV) have in common: a server chosen by the user, with a user name and a password. The codes of the errors start
 * with `prefix`, and `whole` tells that the next calls would fail too.
 */
export function createDav(module, prefix, name) {
  const isLocal = () => getSettings(module).local === true;
  return {
    fail(status) {
      const [code, message] = { 401: ['refused', 'refused the user name or the password.'], 507: ['full', 'is full.'] }[status] || ['failed', 'answered with the error ' + status + '.'];
      return Object.assign(new RuleError(prefix + '_' + code, 'The ' + name + ' ' + message), { details: { status }, whole: [401, 429].includes(status) || status >= 500 });
    },
    checkAddress(credentials) {
      const { url } = credentials;
      const valid = URL.canParse(url) && /^https?:$/.test(new URL(url).protocol) && !new URL(url).username;
      if (!valid || (url.startsWith('http:') && !isLocal())) {
        throw new RuleError(prefix + '_address', 'The address must start with https://');
      }
      const { origin, pathname } = new URL(url);
      credentials.url = (origin + pathname).replace(/\/+$/, '');
    },
    call: ({ username, password }, method, url, { body, headers } = {}) => requestOutside(url, {
      method, ...(body && { body }), local: isLocal(), headers: { Authorization: 'Basic ' + Buffer.from(username + ':' + password).toString('base64'), ...headers }
    }).catch((error) => {
      const known = error.code === 'drive_unreachable' ? Object.assign(new RuleError(prefix + '_unreachable', 'The ' + name + ' does not answer.'), { cause: error }) : error;
      throw Object.assign(known, { whole: true });
    })
  };
}
