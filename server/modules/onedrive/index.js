import { createHttp } from '../http.js';
import { APPLICATION, createAccess, fail } from '../oauth.js';

/**
 * OneDrive, with Microsoft Graph (https://learn.microsoft.com/graph/onedrive-sharepoint-appfolder). The only access is the folder of this application,
 * which Microsoft creates in "Apps", with the name given to the application.
 */
const DRIVE = 'https://graph.microsoft.com/v1.0/me/drive';
const LOGIN = 'https://login.microsoftonline.com/common/oauth2/v2.0/';
const SCOPE = 'Files.ReadWrite.AppFolder';

const service = { id: 'onedrive', domains: ['graph.microsoft.com', 'login.microsoftonline.com'] };
const http = createHttp(service);
const access = createAccess({
  id: service.id, http, authorize: LOGIN + 'authorize', token: LOGIN + 'token', scope: SCOPE, scopes: 'offline_access ' + SCOPE, parameters: { response_mode: 'query', prompt: 'select_account' }
});

async function read(response) {
  if (response.ok) {
    return response.json();
  }
  const { status } = response;
  const reason = (await response.json().catch(() => ({}))).error?.code || status;
  if (status === 401) {
    throw fail('drive_ended', reason);
  }
  if (status === 507 || reason === 'quotaLimitReached') {
    throw fail('drive_full', reason);
  }
  throw fail('drive_failed', reason, status === 429 || status >= 500);
}

const toPath = (parent, name) => DRIVE + '/items/' + encodeURIComponent(parent) + ':/' + encodeURIComponent(name);

function open(credentials, renewed) {
  const call = access.open(credentials, renewed);
  const known = new Map();

  const getFolder = async (path) => {
    const key = path.join('/');
    if (!known.has(key)) {
      if (path.length === 0) {
        known.set(key, (await read(await call('GET', DRIVE + '/special/approot'))).id);
      } else {
        const name = path.at(-1);
        const parent = await getFolder(path.slice(0, -1));
        const response = await call('POST', DRIVE + '/items/' + encodeURIComponent(parent) + '/children', { json: { name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } });
        // It is already there
        known.set(key, (await read(response.status === 409 ? await call('GET', toPath(parent, name)) : response)).id);
      }
    }
    return known.get(key);
  };

  return {
    keep: call.keep,
    /** The same name replaces the previous file. */
    async put(folders, name, content, type) {
      await read(await call('PUT', toPath(await getFolder(folders), name) + ':/content', { body: content, headers: { 'Content-Type': type } }));
    }
  };
}

export default {
  ...service,
  kind: 'drive',
  name: 'OneDrive',
  website: 'https://onedrive.live.com',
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
    const { id, createdBy, parentReference } = await read(await access.open(tokens)('GET', DRIVE + '/special/approot'));
    const { email, displayName } = createdBy?.user || {};
    return { refresh: tokens.refresh, account: email || displayName, target: parentReference?.driveId || id };
  },
  open
};
