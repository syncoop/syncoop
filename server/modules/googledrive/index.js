import { createHttp } from '../http.js';
import { APPLICATION, createAccess, fail } from '../oauth.js';

/**
 * Google Drive (https://developers.google.com/workspace/drive/api). The only access is `drive.file`: the files made by this application, and nothing
 * else of the drive. The names are not unique there: the folders and the files are searched before they are created.
 */
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const ABOUT = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,permissionId)';
const FOLDER = 'application/vnd.google-apps.folder';
const ROOT = 'Syncoop';
const BUSY = ['userRateLimitExceeded', 'rateLimitExceeded', 'dailyLimitExceeded'];

const service = { id: 'googledrive', domains: ['googleapis.com'] };
const http = createHttp(service);
const access = createAccess({
  id: service.id, http, authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'https://www.googleapis.com/auth/drive.file',
  // Without `consent`, the second connection of the same account would not last
  parameters: { access_type: 'offline', prompt: 'select_account consent' }
});

async function read(response) {
  if (response.ok) {
    return response.json();
  }
  const { error } = await response.json().catch(() => ({}));
  const reason = error?.errors?.[0]?.reason || response.status;
  if (response.status === 401) {
    throw fail('drive_ended', reason);
  }
  if (reason === 'storageQuotaExceeded') {
    throw fail('drive_full', reason);
  }
  // The administrator forgot to turn on the API
  if (reason === 'accessNotConfigured') {
    throw fail('drive_service', reason);
  }
  throw fail('drive_failed', reason, BUSY.includes(reason) || response.status === 429 || response.status >= 500);
}

const quote = (text) => '\'' + text.replace(/[\\']/g, '\\$&') + '\'';

function open(credentials, renewed) {
  const call = access.open(credentials, renewed);
  const known = new Map();

  const find = async (name, parent, isFolder) => {
    const query = ['name = ' + quote(name), 'trashed = false', 'mimeType ' + (isFolder ? '=' : '!=') + ' ' + quote(FOLDER), parent && quote(parent) + ' in parents'].filter(Boolean).join(' and ');
    const { files = [] } = await read(await call('GET', FILES + '?' + new URLSearchParams({ q: query, fields: 'files(id)', orderBy: 'createdTime', pageSize: 1 })));
    return files[0]?.id;
  };
  /** The first folder can be moved by the user: it is searched everywhere. */
  const getFolder = async (path) => {
    const key = path.join('/');
    if (!known.has(key)) {
      const name = path.at(-1);
      const parent = path.length > 1 ? await getFolder(path.slice(0, -1)) : undefined;
      const id = await find(name, parent, true) || (await read(await call('POST', FILES + '?fields=id', { json: { name, mimeType: FOLDER, ...(parent && { parents: [parent] }) } }))).id;
      known.set(key, id);
    }
    return known.get(key);
  };

  return {
    keep: call.keep,
    async put(folders, name, content, type) {
      const parent = await getFolder([ROOT, ...folders]);
      const id = await find(name, parent, false);
      const headers = { 'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(content.length) };
      const session = await call(id ? 'PATCH' : 'POST', UPLOAD + (id ? '/' + encodeURIComponent(id) : '') + '?uploadType=resumable&fields=id', { json: id ? { name } : { name, parents: [parent] }, headers });
      if (!session.ok) {
        await read(session);
      }
      await read(await call('PUT', session.headers.get('location'), { body: content, headers: { 'Content-Type': type } }));
    }
  };
}

export default {
  ...service,
  kind: 'drive',
  name: 'Google Drive',
  website: 'https://drive.google.com',
  data: ['identity', 'document'],
  settings: APPLICATION,
  redirect: access.redirect,
  isDefault: () => false,
  checkSettings: access.checkSettings,
  fields: [],
  isTest: () => false,
  connect: access.connect,
  async finish(code, verifier) {
    const tokens = await access.exchange(code, verifier);
    const { user } = await read(await access.open(tokens)('GET', ABOUT));
    return { refresh: tokens.refresh, account: user?.emailAddress, target: user?.permissionId };
  },
  open
};
