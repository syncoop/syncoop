import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';

const CODE = 'the-code';

/** What Google and Microsoft share: the application, the code of a user, then tokens which end. */
function createTokens(scope, rotates) {
  const tokens = { access: 0, refresh: 1, revoked: false, scope, challenge: undefined, client: 'app', renewals: 0 };
  tokens.isValid = (options) => options.headers.Authorization === 'Bearer access-' + tokens.access;
  tokens.answer = (options) => {
    const form = Object.fromEntries(new URLSearchParams(options.body));
    if (form.client_id !== tokens.client || form.client_secret !== 'app-secret') return { status: 401, body: { error: 'invalid_client' } };
    if (form.grant_type === 'authorization_code') {
      const valid = form.code === CODE && createHash('sha256').update(form.code_verifier).digest('base64url') === tokens.challenge && form.redirect_uri.endsWith('/drive/callback');
      return valid ? { body: { access_token: 'access-' + ++tokens.access, refresh_token: 'refresh-' + tokens.refresh, scope: tokens.scope } } : { status: 400, body: { error: 'invalid_grant' } };
    }
    if (tokens.revoked || form.refresh_token !== 'refresh-' + tokens.refresh) return { status: 400, body: { error: 'invalid_grant' } };
    tokens.renewals++;
    return { body: { access_token: 'access-' + ++tokens.access, ...(rotates && { refresh_token: 'refresh-' + ++tokens.refresh }) } };
  };
  return tokens;
}

/** Google Drive: the items have an identifier, and their names are not unique. */
function createGoogle() {
  const items = [];
  const drive = { items, tokens: createTokens('https://www.googleapis.com/auth/drive.file', false), account: '1', refusal: undefined, sessions: new Map() };
  drive.handle = (url, options) => {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname === 'oauth2.googleapis.com') return drive.tokens.answer(options);
    if (!drive.tokens.isValid(options)) return { status: 401, body: { error: { errors: [{ reason: 'authError' }] } } };
    if (drive.refusal) return { status: 403, body: { error: { errors: [{ reason: drive.refusal }] } } };
    if (pathname.endsWith('/about')) return { body: { user: { emailAddress: 'jane@gmail.example', permissionId: drive.account } } };
    if (options.method === 'GET') {
      const query = searchParams.get('q');
      const name = /name = '((?:\\.|[^'])*)'/.exec(query)[1].replace(/\\(.)/g, '$1');
      const parent = /'([^']*)' in parents/.exec(query)?.[1];
      return { body: { files: items.filter((item) => item.name === name && (!parent || item.parent === parent) && item.folder === query.includes('mimeType =')).slice(0, 1).map(({ id }) => ({ id })) } };
    }
    if (options.method === 'PUT') {
      Object.assign(drive.sessions.get(searchParams.get('upload_id')), { content: options.body.toString() });
      return { body: { id: 'x' } };
    }
    const { name, parents = [], mimeType } = JSON.parse(options.body);
    const id = options.method === 'PATCH' ? pathname.split('/').at(-1) : 'id' + items.length;
    const item = items.find((other) => other.id === id) || { id, name, parent: parents[0], folder: !!mimeType };
    if (!items.includes(item)) items.push(item);
    if (!pathname.startsWith('/upload/')) return { body: { id } };
    drive.sessions.set(id, item);
    return { headers: { location: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=' + id } };
  };
  drive.getPath = (item) => (item.parent ? drive.getPath(items.find(({ id }) => id === item.parent)) + '/' : '') + item.name;
  drive.getFiles = () => Object.fromEntries(items.filter(({ folder }) => !folder).map((item) => [drive.getPath(item), item.content]));
  return drive;
}

/** OneDrive: a file is found by its name in the identifier of its folder. */
function createMicrosoft() {
  const folders = new Map([['root', '']]);
  const files = new Map();
  const drive = { folders, files, tokens: createTokens('https://graph.microsoft.com/Files.ReadWrite.AppFolder', true), status: undefined };
  drive.handle = (url, options) => {
    const { hostname, pathname } = new URL(url);
    if (hostname === 'login.microsoftonline.com') return drive.tokens.answer(options);
    if (!drive.tokens.isValid(options)) return { status: 401, body: { error: { code: 'InvalidAuthenticationToken' } } };
    if (drive.status) return { status: drive.status, body: { error: { code: 'refused' } } };
    if (pathname.endsWith('/special/approot')) return { body: { id: 'root', createdBy: { user: { displayName: 'Jane' } }, parentReference: { driveId: 'drive-1' } } };
    const [, parent, rest] = /\/items\/([^/:]+):?\/(.+)$/.exec(pathname);
    if (options.method === 'POST') {
      const place = folders.get(parent) + '/' + JSON.parse(options.body).name;
      if ([...folders.values()].includes(place)) return { status: 409, body: { error: { code: 'nameAlreadyExists' } } };
      folders.set('f' + folders.size, place);
      return { status: 201, body: { id: 'f' + (folders.size - 1) } };
    }
    if (options.method === 'GET') return { body: { id: [...folders].find(([, place]) => place === folders.get(parent) + '/' + decodeURIComponent(rest))[0] } };
    files.set(folders.get(parent) + '/' + decodeURIComponent(rest.replace(/:\/content$/, '')), options.body.toString());
    return { status: 201, body: { id: 'x' } };
  };
  return drive;
}

describe('Access to Google Drive and OneDrive', () => {
  let c, owner, providers, google, microsoft, service, document;
  const hoa = (method, end = '', body = undefined, token = c.admin.token) => api(method, '/hoa/' + c.hoa._id + '/drive' + end, { token, body });
  const own = (method, end = '', body = undefined) => api(method, '/user/drive' + end, { token: owner.token, body });
  const configure = (id, client = 'app') => api('PUT', '/modules/' + id + '/settings', { token: c.admin.token, body: { proof: { password: 'long-secret-1' }, values: { client, secret: 'app-secret' } } });
  const find = async (call, id) => (await call('GET')).data.find(({ provider }) => provider === id);
  /** The user goes to the page of the service, and accepts. */
  const agree = async (call, id, body = {}) => {
    const { status, data } = await call('POST', '/' + id + '/connection', body);
    expect(status, JSON.stringify(data)).to.equal(200);
    const query = new URL(data.url).searchParams;
    (id === 'onedrive' ? microsoft : google).tokens.challenge = query.get('code_challenge');
    return query;
  };
  const connect = async (call, id, body = {}) => call('PUT', '/' + id + '/connection', { state: (await agree(call, id, body)).get('state'), code: CODE });

  before(async () => {
    c = await createCondominium();
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    const { default: container } = await import('../../container.js');
    service = container.get('drive');
    google = createGoogle();
    microsoft = createMicrosoft();
    providers = useProviders((url, options) => (url.includes('microsoft') ? microsoft : google).handle(url, options));
    const add = async (name, values = {}) => {
      const item = { _id: new ObjectId(), condo: new ObjectId(c.condo._id), name, filetype: 'pdf', created: new Date('2026-03-02T10:00:00Z'), ...values };
      const folder = path.join(process.env.UPLOAD_DIRECTORY, c.condo._id);
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, item._id + '.pdf'), 'content of ' + name);
      await context.db.collection('documents').insertOne(item);
      return item;
    };
    document = await add("Rules of l'immeuble #1");
    await add('Secret', { forusers: [] });
  });
  after(async () => {
    providers.stop();
    await context.db.collection('modules').deleteMany({});
  });

  it('Should only be offered once an administrator gave a valid application', async () => {
    expect(await find(hoa, 'googledrive')).to.equal(undefined);
    expect((await hoa('POST', '/googledrive/connection')).data.code).to.equal('module_off');
    expect((await configure('googledrive', 'unknown')).data.code).to.equal('module_refused');
    for (const id of ['googledrive', 'onedrive']) {
      expect((await configure(id)).status).to.equal(200);
      const { data } = await api('PUT', '/modules/' + id, { token: c.admin.token, body: { active: true } });
      const module = data.find((item) => item.id === id);
      expect(module.state).to.equal('on');
      expect(module.redirect).to.match(/^http.*\/drive\/callback$/);
      expect(JSON.stringify(module)).not.to.contain('app-secret');
      expect(await find(hoa, id)).to.deep.include({ connect: true, fields: [] });
    }
  });

  it('Should ask the smallest access, and only accept the answer of the same person for the same drive', async () => {
    const query = await agree(hoa, 'googledrive');
    expect(Object.fromEntries(query)).to.include({ client_id: 'app', response_type: 'code', scope: 'https://www.googleapis.com/auth/drive.file', access_type: 'offline', code_challenge_method: 'S256' });
    expect((await agree(own, 'onedrive')).get('scope')).to.equal('offline_access Files.ReadWrite.AppFolder');
    google.tokens.challenge = query.get('code_challenge');
    const state = query.get('state');
    expect(state.startsWith(c.hoa._id + '.googledrive.')).to.equal(true);
    expect((await hoa('POST', '/googledrive/connection', {}, owner.token)).status).to.equal(401);
    expect((await hoa('POST', '/webdav/connection')).status).to.equal(404);
    const middle = state.length - 20;
    const changed = state.slice(0, middle) + (state[middle] === 'A' ? 'B' : 'A') + state.slice(middle + 1);
    for (const [call, id, body] of [[own, 'googledrive', { state, code: CODE }], [hoa, 'onedrive', { state, code: CODE }], [hoa, 'googledrive', { state: changed, code: CODE }], [hoa, 'googledrive', { state }], [hoa, 'googledrive', { state, code: 'other' }]]) {
      expect((await call('PUT', '/' + id + '/connection', body)).data.code, id).to.equal('drive_state');
    }
    google.tokens.scope = 'openid';
    expect((await hoa('PUT', '/googledrive/connection', { state, code: CODE })).data.code).to.equal('drive_consent');
    google.tokens.scope = 'https://www.googleapis.com/auth/drive.file';
    expect((await find(hoa, 'googledrive')).connected).to.equal(undefined);
    const now = Date.now;
    Date.now = () => now() + 3600000;
    const late = service.finish(new ObjectId(c.hoa._id), 'organisation', 'googledrive', c.admin._id, { state, code: CODE }).then(() => 'accepted', ({ code }) => code);
    Date.now = now;
    expect(await late).to.equal('drive_state');
  });

  it('Should copy to Google Drive in its folders, and replace a signed document', async () => {
    expect((await connect(hoa, 'googledrive')).status).to.equal(200);
    const item = await find(hoa, 'googledrive');
    expect(item).to.deep.include({ account: 'jane@gmail.example', drive: { shared: true, personal: true, copied: 0, waiting: 2, failed: 0 } });
    expect(JSON.stringify(item)).not.to.match(/refresh-|access-/);
    expect((await hoa('POST', '/googledrive/copy')).data).to.include({ copied: 2, waiting: 0 });
    const name = 'Syncoop/My condominium/2026/2026-03-02 Rules of l\'immeuble #1 (' + String(document._id).slice(-6) + ').pdf';
    expect(google.getFiles()).to.include({ [name]: "content of Rules of l'immeuble #1" });
    await context.db.collection('documents').updateOne({ _id: document._id }, { $set: { signed: new Date() } });
    await writeFile(path.join(process.env.UPLOAD_DIRECTORY, c.condo._id, document._id + '.pdf'), 'signed');
    await service.runAll();
    expect(google.getFiles()).to.include({ [name]: 'signed' });
    // Two files, in three folders
    expect(google.items).to.have.length(5);
  });

  it('Should copy to OneDrive what the user chose, and keep each new token', async () => {
    expect((await own('POST', '/onedrive/connection', { shared: false, personal: false })).status).to.equal(400);
    expect((await connect(own, 'onedrive', { shared: false })).status).to.equal(200);
    expect(await find(own, 'onedrive')).to.deep.include({ account: 'Jane', drive: { shared: false, personal: true, copied: 0, waiting: 0, failed: 0 } });
    expect((await own('PUT', '/onedrive', { shared: true })).status).to.equal(200);
    expect((await own('PUT', '/googledrive', { shared: true })).status).to.equal(404);
    expect((await own('POST', '/onedrive/copy')).data).to.include({ copied: 1, waiting: 0 });
    const name = '/My condominium/2026/2026-03-02 Rules of l\'immeuble #1 (' + String(document._id).slice(-6) + ').pdf';
    expect(Object.fromEntries(microsoft.files)).to.eql({ [name]: 'signed' });
    // The first token is over: the last one was kept. The folders are already there
    for (let i = 1; i <= 2; i++) {
      await context.db.collection('documents').updateOne({ _id: document._id }, { $set: { signed: new Date(Date.now() + i * 1000) } });
      expect((await own('POST', '/onedrive/copy')).data).to.include({ copied: 1, waiting: 0 });
    }
    expect(microsoft.tokens.refresh).to.equal(4);
    expect(microsoft.folders.size).to.equal(3);
  });

  it('Should use an access from time to time without any document, as it would end', async () => {
    const { renewals } = microsoft.tokens;
    await service.runAll();
    expect(microsoft.tokens.renewals).to.equal(renewals);
    await context.db.collection('drives').updateOne({ provider: 'onedrive' }, { $set: { used: new Date(Date.now() - 31 * 86400000) } });
    await service.runAll();
    await service.runAll();
    expect(microsoft.tokens.renewals).to.equal(renewals + 1);
  });

  it('Should start again with another account, and not with the same one', async () => {
    await service.runAll();
    await connect(hoa, 'googledrive');
    expect((await find(hoa, 'googledrive')).drive).to.include({ copied: 2, waiting: 0 });
    google.account = '2';
    await connect(hoa, 'googledrive');
    expect((await find(hoa, 'googledrive')).drive).to.include({ copied: 0, waiting: 2 });
  });

  it('Should say why the copies stop, and only try again when it can help', async () => {
    const copy = async () => (await hoa('POST', '/googledrive/copy')).data.error;
    google.refusal = 'storageQuotaExceeded';
    expect(await copy()).to.equal('drive_full');
    google.refusal = 'accessNotConfigured';
    expect(await copy()).to.equal('drive_service');
    google.refusal = undefined;
    google.tokens.client = 'removed';
    expect(await copy()).to.equal('drive_service');
    google.tokens.client = 'app';
    google.tokens.revoked = true;
    expect(await copy()).to.equal('drive_ended');
    // Nothing is waiting for the other one: its error does not disappear by itself
    microsoft.tokens.revoked = true;
    await context.db.collection('drives').updateOne({ provider: 'onedrive' }, { $set: { error: 'drive_failed' } });
    expect((await own('POST', '/onedrive/copy')).data.error).to.equal('drive_ended');
    providers.calls.length = 0;
    await service.runAll();
    expect(providers.calls.filter(({ url }) => url.includes('google'))).to.eql([]);
    google.tokens.revoked = false;
    expect((await connect(hoa, 'googledrive')).status).to.equal(200);
    expect((await hoa('POST', '/googledrive/copy')).data).to.include({ copied: 2, waiting: 0 });
    expect((await hoa('DELETE', '/googledrive')).status).to.equal(200);
    expect((await find(hoa, 'googledrive')).connected).to.equal(undefined);
  });
});
