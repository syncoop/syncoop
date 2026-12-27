import { RuleError } from '../../services/errors.js';
import { createDav } from '../dav.js';

/** Any drive which understands WebDAV, such as Nextcloud, ownCloud and kDrive. */
const EXISTS = [301, 405]; // Answers to the creation of a folder which is already there
const NEXTCLOUD = '/remote.php/dav/files/';

const toParts = (folder) => String(folder ?? '').split(/[\\/]+/).map((part) => part.trim()).filter((part) => part && !/^\.+$/.test(part));
const toUrl = (url, parts, folder = false) => url.replace(/\/+$/, '') + '/' + parts.map(encodeURIComponent).join('/') + (folder && parts.length > 0 ? '/' : '');

const { fail, checkAddress, call: request } = createDav('webdav', 'drive', 'drive');
const call = (credentials, method, path, { folder, ...options } = {}) => request(credentials, method, toUrl(credentials.url, path, folder), options);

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
    checkAddress(credentials);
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
