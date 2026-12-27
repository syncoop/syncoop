import { RuleError } from '../../services/errors.js';
import { requestOutside } from '../outside.js';
import { getSettings } from '../settings.js';

/** Any drive which understands WebDAV, such as Nextcloud, ownCloud and kDrive. */
const EXISTS = [301, 405]; // Answers to the creation of a folder which is already there
const NEXTCLOUD = '/remote.php/dav/files/';

const toParts = (folder) => String(folder ?? '').split(/[\\/]+/).map((part) => part.trim()).filter((part) => part && !/^\.+$/.test(part));
const toUrl = (url, parts, folder = false) => url.replace(/\/+$/, '') + '/' + parts.map(encodeURIComponent).join('/') + (folder && parts.length > 0 ? '/' : '');

/** `whole` is set when the next files would fail too. */
function fail(status) {
  const [code, message] = { 401: ['drive_refused', 'The drive refused the user name or the password.'], 507: ['drive_full', 'The drive is full.'] }[status] || ['drive_failed', 'The drive answered with the error ' + status + '.'];
  return Object.assign(new RuleError(code, message), { details: { status }, whole: [401, 429, 507].includes(status) || (status >= 500 && status !== 507) });
}

const call = ({ url, username, password }, method, path, options = {}) => requestOutside(toUrl(url, path, options.folder), {
  method, ...(options.body && { body: options.body }), local: getSettings('webdav').local === true,
  headers: { Authorization: 'Basic ' + Buffer.from(username + ':' + password).toString('base64'), ...options.headers }
}).catch((error) => {
  throw Object.assign(error, { whole: true });
});

/** Create the folders which are missing, one by one. `known` has the ones which were already seen. */
async function createFolders(credentials, parts, known = new Set()) {
  for (let i = 1; i <= parts.length; i++) {
    const path = parts.slice(0, i);
    const key = path.join('/');
    if (!known.has(key)) {
      const { status } = await call(credentials, 'MKCOL', path, { folder: true });
      if (!(status >= 200 && status < 300) && !EXISTS.includes(status)) {
        throw fail(status);
      }
      known.add(key);
    }
  }
}

export default {
  id: 'webdav',
  kind: 'drive',
  name: 'Nextcloud, kDrive (WebDAV)',
  website: 'https://docs.nextcloud.com/server/stable/user_manual/en/files/access_webdav.html',
  data: ['identity', 'document'],
  // The one of each customer
  domains: () => [],
  settings: [{ key: 'local', type: 'checkbox' }],
  fields: [{ key: 'url' }, { key: 'username' }, { key: 'password', secret: true }, { key: 'folder', optional: true, max: 200 }],
  checkFields(credentials) {
    const { url } = credentials;
    const valid = URL.canParse(url) && /^https?:$/.test(new URL(url).protocol) && !new URL(url).username;
    if (!valid || (url.startsWith('http:') && !getSettings('webdav').local)) {
      throw new RuleError('drive_address', 'The address must start with https://');
    }
    const { origin, pathname } = new URL(url);
    credentials.url = origin + pathname;
    credentials.folder = toParts(credentials.folder || 'Syncoop').join('/');
  },
  isTest: () => false,
  /** The address of the website of a Nextcloud is enough: the one of its files is found from it. */
  async check(credentials) {
    const find = () => call(credentials, 'PROPFIND', [], { folder: true, headers: { Depth: '0' } });
    let { status } = await find();
    if (status !== 207 && status !== 401 && !credentials.url.includes('/remote.php/')) {
      const { url } = credentials;
      credentials.url = url.replace(/\/+$/, '') + NEXTCLOUD + encodeURIComponent(credentials.username);
      ({ status } = await find());
    }
    if (status !== 207) {
      throw status === 401 ? fail(status) : Object.assign(new RuleError('drive_address', 'No drive answers at this address.'), { details: { status } });
    }
    await createFolders(credentials, toParts(credentials.folder));
  },
  open(credentials) {
    const known = new Set();
    const base = toParts(credentials.folder);
    return {
      /** The same name replaces the previous file. */
      async put(folders, name, content, type) {
        const path = [...base, ...folders];
        await createFolders(credentials, path, known);
        const { status } = await call(credentials, 'PUT', [...path, name], { body: content, headers: { 'Content-Type': type } });
        if (!(status >= 200 && status < 300)) {
          throw fail(status);
        }
      }
    };
  }
};
