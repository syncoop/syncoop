import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';

const PASSWORD = 'app password';

/** A drive with folders and files, which answers as Nextcloud. */
async function startDrive() {
  const drive = { folders: new Set(['/remote.php/dav/files/jane']), files: new Map(), calls: [], password: PASSWORD, status: undefined };
  const server = createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk)).on('end', () => {
      const url = decodeURIComponent(req.url).replace(/\/$/, '');
      const parent = url.slice(0, url.lastIndexOf('/'));
      drive.calls.push(req.method + ' ' + url);
      const answer = () => {
        if (req.headers.authorization !== 'Basic ' + Buffer.from('jane:' + drive.password).toString('base64')) return 401;
        if (drive.status) return drive.status(req.method, url);
        if (req.method === 'PROPFIND') return drive.folders.has(url) ? 207 : 404;
        if (!drive.folders.has(parent)) return 409;
        if (req.method === 'MKCOL') {
          if (drive.folders.has(url)) return 405;
          drive.folders.add(url);
          return 201;
        }
        drive.files.set(url, Buffer.concat(chunks).toString());
        return 201;
      };
      res.writeHead(answer()).end();
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return Object.assign(drive, { url: 'http://127.0.0.1:' + server.address().port, stop: () => new Promise((resolve) => server.close(resolve)) });
}

describe('Copies on a drive', () => {
  let c, owner, drive, service;
  const account = () => ({ url: drive.url, username: 'jane', password: PASSWORD });
  const hoa = (method, end = '', body = undefined, token = c.admin.token) => api(method, '/hoa/' + c.hoa._id + '/drive' + end, { token, body });
  const own = (method, end = '', body = undefined) => api(method, '/user/drive' + end, { token: owner.token, body });
  const configure = (local) => api('PUT', '/modules/webdav/settings', { token: c.admin.token, body: { proof: { password: 'long-secret-1' }, values: { local } } });
  const add = async (name, values = {}) => {
    const document = { _id: new ObjectId(), condo: new ObjectId(c.condo._id), name, filetype: 'pdf', created: new Date('2026-03-02T10:00:00Z'), ...values };
    const folder = path.join(process.env.UPLOAD_DIRECTORY, c.condo._id);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, document._id + '.pdf'), 'content of ' + name);
    await context.db.collection('documents').insertOne(document);
    return document;
  };
  const getNames = () => [...drive.files.values()].sort();

  before(async () => {
    c = await createCondominium();
    owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    drive = await startDrive();
    const { default: container } = await import('../../container.js');
    service = container.get('drive');
    await add('Rules: 2026/A');
    await add('Call of the owner', { forusers: [new ObjectId(owner._id)] });
    await add('Secret', { forusers: [] });
  });
  after(async () => {
    await api('POST', '/modules/webdav/settings/reset', { token: c.admin.token, body: { proof: { password: 'long-secret-1' } } });
    await drive.stop();
  });

  it('Should never open an address of the network of the server', async () => {
    const { getZone, requestOutside } = await import('../../modules/outside.js');
    expect(['8.8.8.8', '2a00:1450:4007::1'].map(getZone)).to.eql(['public', 'public']);
    expect(['10.1.2.3', '172.20.0.1', '192.168.1.1', '127.0.0.1', '::1', 'fd00::1', '::ffff:127.0.0.1'].map(getZone)).not.to.include('public');
    expect(['169.254.169.254', '0.0.0.0', '::', 'fe80::1', '64:ff9b::a9fe:a9fe', '224.0.0.1', '::ffff:169.254.169.254'].map(getZone)).to.satisfy((list) => list.every((zone) => zone === 'reserved'));
    const getCode = (url, options) => requestOutside(url, options).then(() => 'answered', ({ code }) => code);
    for (const url of ['https://127.0.0.1/', 'https://[::1]/', 'https://localhost/', 'https://2130706433/', 'https://0x7f.1/', 'http://8.8.8.8/']) {
      expect(await getCode(url), url).to.equal('address_forbidden');
    }
    expect(await getCode('https://169.254.169.254/', { local: true })).to.equal('address_forbidden');
    expect((await hoa('PUT', '/webdav', account())).data.code).to.equal('drive_address');
    expect((await hoa('PUT', '/webdav', { ...account(), url: drive.url.replace('http:', 'https:') })).data.code).to.equal('address_forbidden');
    expect(drive.calls).to.eql([]);
  });

  it('Should connect the drive of an organisation, and only for those who manage it', async () => {
    expect((await configure(true)).status).to.equal(200);
    expect((await hoa('PUT', '/webdav', account(), owner.token)).status).to.equal(401);
    expect((await hoa('GET', '', undefined, owner.token)).status).to.equal(401);
    expect((await hoa('PUT', '/webdav', { ...account(), password: 'wrong' })).data.code).to.equal('drive_refused');
    const { status, data } = await hoa('PUT', '/webdav', { ...account(), folder: '../Archives/Syncoop' });
    expect(status, JSON.stringify(data)).to.equal(200);
    const [item] = (await hoa('GET')).data;
    expect(item).to.deep.include({ provider: 'webdav', drive: { shared: true, personal: true, copied: 0, waiting: 3, failed: 0 } });
    // The address of its files was found, and the password is never given
    expect(item.values).to.eql({ url: drive.url + '/remote.php/dav/files/jane', username: 'jane', folder: 'Archives/Syncoop' });
    expect(JSON.stringify(item)).not.to.contain(PASSWORD);
  });

  it('Should copy each document once, then its signed version', async () => {
    expect((await hoa('POST', '/webdav/copy')).data).to.include({ copied: 3, waiting: 0, failed: 0 });
    expect(getNames()).to.eql(['content of Call of the owner', 'content of Rules: 2026/A', 'content of Secret']);
    const [name] = [...drive.files.keys()].filter((key) => key.includes('Rules'));
    expect(name).to.match(/^\/remote\.php\/dav\/files\/jane\/Archives\/Syncoop\/My condominium\/2026\/2026-03-02 Rules 2026 A \([0-9a-f]{6}\)\.pdf$/);
    const isCopied = () => drive.calls.some((call) => call.startsWith('PUT'));
    drive.calls = [];
    await service.runAll();
    expect(isCopied()).to.equal(false);
    await context.db.collection('documents').updateOne({ name: 'Rules: 2026/A' }, { $set: { signed: new Date() } });
    await service.runAll();
    expect(drive.calls.filter((call) => call.startsWith('PUT'))).to.eql(['PUT ' + name]);
    expect(drive.files.size).to.equal(3);
  });

  it('Should only copy to a user what they can read', async () => {
    drive.files.clear();
    expect((await own('PUT', '/webdav', { ...account(), shared: false, personal: false })).status).to.equal(400);
    expect((await own('PUT', '/webdav', { ...account(), folder: 'Mine', shared: false })).status).to.equal(200);
    await own('POST', '/webdav/copy');
    expect(getNames()).to.eql(['content of Call of the owner']);
    // The password stays the same when it is empty
    expect((await own('PUT', '/webdav', { ...account(), password: '', folder: 'Mine', shared: true })).status).to.equal(200);
    expect((await own('POST', '/webdav/copy')).data).to.include({ copied: 2, waiting: 0 });
    expect(getNames()).to.eql(['content of Call of the owner', 'content of Rules: 2026/A']);
    // Who manages without owning anything gets nothing on their own drive
    expect((await service.getSource({ condo: new ObjectId(c.admin._id), level: 'user', shared: true, personal: true })).entities).to.eql([]);
  });

  it('Should stop with a refused password, tell it once, and give up a file which always fails', async () => {
    await add('Another one');
    drive.password = 'changed';
    await service.runAll();
    drive.calls = [];
    await service.runAll();
    // The same password again could lock the account
    expect(drive.calls).to.eql([]);
    expect((await hoa('GET')).data[0].drive).to.include({ error: 'drive_refused', waiting: 1 });
    const count = () => context.db.collection('notifications').countDocuments({ title: 'notif.drive', user: { $in: [new ObjectId(c.admin._id), new ObjectId(owner._id)] } });
    expect(await count()).to.equal(2);
    drive.password = PASSWORD;
    drive.status = (method, url) => (method === 'PUT' && url.includes('Another') ? 403 : 201);
    expect((await hoa('POST', '/webdav/copy')).data).to.include({ waiting: 1 });
    for (let i = 0; i < 5; i++) {
      await service.runAll();
    }
    const { drive: state } = (await hoa('GET')).data[0];
    expect(state).to.include({ waiting: 0, failed: 1, copied: 3 });
    expect(state.error).to.equal(undefined);
    drive.status = undefined;
    expect((await hoa('POST', '/webdav/copy')).data).to.include({ waiting: 0, failed: 0, copied: 4 });
  });

  it('Should copy everything again to another folder, and forget the drive', async () => {
    await hoa('PUT', '/webdav', { ...account(), folder: 'Elsewhere' });
    expect((await hoa('GET')).data[0].drive).to.include({ copied: 0, waiting: 4 });
    expect((await hoa('DELETE', '/webdav')).status).to.equal(200);
    expect((await hoa('DELETE', '/webdav')).status).to.equal(404);
    expect((await hoa('POST', '/webdav/copy')).status).to.equal(404);
    const exported = (await api('GET', '/user/export', { token: owner.token })).data;
    expect(exported.drives).to.have.length(1);
    expect((await api('POST', '/user/erase', { token: owner.token, body: { password: 'long-secret-1' } })).status).to.equal(200);
    for (const name of ['connectors', 'drives', 'drivecopies']) {
      expect(await context.db.collection(name).countDocuments({ condo: { $in: [new ObjectId(owner._id), new ObjectId(c.hoa._id)] } }), name).to.equal(0);
    }
  });
});
