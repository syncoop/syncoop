import { expect } from 'chai';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ObjectId } from 'mongodb';
import { expectCode } from '../books.js';
import { useProviders } from '../connectors.js';
import { api, createCondominium, createUser } from '../helpers.js';
import { createSCI } from '../sci.js';
import { context } from '../setup.js';

const ADDRESS = { street: '10 rue du Test', postalcode: '69001', city: 'Lyon', country: 'FR' };

function createImage(width = 1200, height = 600, paint = () => {}, type = 'image/jpeg') {
  const canvas = createCanvas(width, height);
  const drawing = canvas.getContext('2d');
  drawing.fillStyle = 'red';
  drawing.fillRect(0, 0, width, height);
  paint(drawing);
  return canvas.toBuffer(type);
}

describe('Pictures of the buildings', () => {
  let container, config, service, c, set, providers, answers;
  const call = (method, path = '', body = undefined, token = c.admin.token) => api(method, c.base + '/picture' + path, { token, body });
  const send = async (method, path, file, token = c.admin.token, values = {}) => {
    const form = new FormData();
    Object.entries(values).forEach(([key, value]) => form.set(key, value));
    if (file) {
      form.set('file', new Blob([file]), 'a.jpg');
    }
    const response = await fetch(context.baseUrl + path, { method, headers: { Authorization: 'Bearer ' + token }, body: form });
    return { status: response.status, data: await response.json().catch(() => undefined) };
  };
  const load = async (path = '/' + set._id, token = c.admin.token) => {
    const response = await fetch(context.baseUrl + c.base + '/picture' + path, { headers: { Authorization: 'Bearer ' + token } });
    return { status: response.status, type: response.headers.get('content-type'), cache: response.headers.get('cache-control'), content: Buffer.from(await response.arrayBuffer()) };
  };
  const getPicture = async () => (await call('GET')).data.pictures.find(({ target }) => target === set._id);
  const street = (values = {}) => ({
    id: 'p1', geometry: { coordinates: [4.8, 45.7] }, assets: { sd: { href: 'https://panoramax.openstreetmap.fr/sd.jpg' } }, providers: [{ name: 'Ada', roles: ['producer'] }], properties: { license: 'CC-BY-SA-4.0', datetime: '2025-05-04T11:39:02+00:00', 'view:azimuth': 0, ...values }
  });

  before(async () => {
    ({ default: container } = await import('../../container.js'));
    ({ default: config } = await import('../../config.js'));
    service = container.get('picture');
    c = await createCondominium();
    [set] = (await api('GET', c.base + '/estatesets', { token: c.admin.token })).data;
    await context.db.collection('estatesets').updateOne({ _id: new ObjectId(set._id) }, { $set: { address: ADDRESS } });
    providers = useProviders((url) => {
      const key = Object.keys(answers).find((part) => url.includes(part));
      if (!key) {
        throw new Error('Unexpected call: ' + url);
      }
      const answer = answers[key];
      return typeof answer === 'function' ? answer() : answer;
    });
  });
  beforeEach(async () => {
    providers.calls.length = 0;
    answers = {
      geocodage: { body: { features: [{ geometry: { coordinates: [4.8, 45.7001] }, properties: { type: 'housenumber', score: 0.9 } }] } },
      'panoramax.xyz': { body: { features: [street()] } },
      'sd.jpg': { body: createImage() },
      'wms-r': { body: createImage(800, 600) }
    };
    config.pictures = { sources: ['panoramax', 'ign'], limit: 2 };
    await context.db.collection('pictures').deleteMany({});
  });
  afterEach(() => {
    config.pictures = { sources: [], limit: 1000 };
  });
  after(() => providers.stop());

  it('Should send nothing without the setting of the operator, but still take the picture of the manager', async () => {
    config.pictures = { sources: [], limit: 0 };
    expect((await call('GET')).data).to.eql({ search: false, pictures: [] });
    await service.runHourly();
    expectCode(await call('POST', '/' + set._id + '/search'), 'module_off');
    expect(providers.calls).to.have.length(0);
    expect((await send('PUT', c.base + '/picture/' + set._id, createImage(3000, 1500))).data).to.eql({ state: 'uploaded' });
    const { type, content } = await load();
    expect(type).to.contain('image/jpeg');
    expect((await loadImage(content)).width).to.equal(1000);
    expectCode(await send('PUT', c.base + '/picture/' + set._id, Buffer.from('%PDF-1.4')), 'picture_type');
    expect((await send('PUT', c.base + '/picture/' + new ObjectId(), createImage())).status).to.equal(404);
  });

  it('Should check the setting', async () => {
    const { getPictures } = await import('../../config.js');
    const { default: PictureService } = await import('../../services/PictureService.js');
    expect(getPictures({})).to.include({ limit: 1000 }).and.deep.include({ sources: [] });
    expect(getPictures({ PICTURES: ' ign, panoramax' }).sources).to.eql(['ign', 'panoramax']);
    expect(() => getPictures({ PICTURES: 'streetview' })).to.throw('PICTURES_STREETVIEW_KEY');
    config.pictures = { sources: ['other'] };
    expect(() => new PictureService(container)).to.throw('PICTURES');
  });

  it('Should keep a picture of the street with its author, and search again only when the address changes', async () => {
    await service.runHourly();
    expect(await getPicture()).to.include({ state: 'found', credit: 'Ada / Panoramax', license: 'CC BY-SA 4.0' });
    expect((await load()).status).to.equal(200);
    // Only the address and the position are sent
    expect(providers.calls.filter(({ url }) => !url.includes('sd.jpg')).map(({ url }) => decodeURIComponent(new URL(url).search)).join()).to.not.contain(c.condo.name);
    const count = providers.calls.length;
    await service.runHourly();
    expect(providers.calls.filter(({ url }) => url.includes('10+rue+du+Test')).length).to.equal(1);
    expect(providers.calls.length).to.equal(count);
    await context.db.collection('estatesets').updateOne({ _id: new ObjectId(set._id) }, { $set: { 'address.street': '12 rue du Test' } });
    await service.runHourly();
    expect(providers.calls.length).to.be.greaterThan(count);
  });

  it('Should turn a picture of everything around towards the building', async () => {
    // The building is at the north, the middle of the picture at the south: it is at both ends
    answers['panoramax.xyz'] = { body: { features: [street({ 'view:azimuth': 180, 'pers:interior_orientation': { field_of_view: 360 } })] } };
    answers['sd.jpg'] = { body: createImage(1200, 600, (drawing) => {
      drawing.fillStyle = 'blue';
      drawing.fillRect(0, 0, 100, 600);
      drawing.fillRect(1100, 0, 100, 600);
    }) };
    await service.runHourly();
    const image = await loadImage((await load()).content);
    expect([image.width, image.height]).to.eql([800, 600]);
    const drawing = createCanvas(800, 600).getContext('2d');
    drawing.drawImage(image, 0, 0);
    const [red, , blue] = drawing.getImageData(400, 300, 1, 1).data;
    expect(blue).to.be.greaterThan(200);
    expect(red).to.be.lessThan(60);
  });

  it('Should use the next source, and never show the picture of another building', async () => {
    answers['panoramax.xyz'] = { body: { features: [street({ license: 'unknown' })] } };
    await service.runHourly();
    expect(await getPicture()).to.include({ credit: 'IGN - BD ORTHO', license: 'Licence Ouverte 2.0' });
    answers.geocodage = { body: { features: [{ geometry: { coordinates: [4.8, 45.7] }, properties: { type: 'street', score: 0.9 } }] } };
    // Nothing better: the one which is shown stays, except after a change of the address
    expect((await call('POST', '/' + set._id + '/search')).data).to.eql({ state: 'none' });
    expect((await load()).status).to.equal(200);
    await send('PUT', c.base + '/picture/' + set._id, createImage());
    expect((await call('POST', '/' + set._id + '/search')).data).to.eql({ state: 'none' });
    expect(await getPicture()).to.include({ state: 'uploaded' });
    await context.db.collection('pictures').updateOne({ target: new ObjectId(set._id) }, { $set: { state: 'found', address: 'another one' } });
    await service.runHourly();
    expect(await getPicture()).to.equal(undefined);
    expect((await load()).status).to.equal(404);
  });

  it('Should give another picture when a manager searches again', async () => {
    answers['panoramax.xyz'] = { body: { features: [street(), { ...street(), id: 'p2' }] } };
    await service.runHourly();
    const links = [(await getPicture()).link];
    for (let count = 0; count < 3; count++) {
      expect((await call('POST', '/' + set._id + '/search')).data).to.eql({ state: 'found' });
      links.push((await getPicture()).link);
    }
    expect(new Set(links.slice(0, 3)).size).to.equal(3);
    expect(links[2]).to.contain('ign.fr');
    expect(links[3]).to.equal(links[0]);
  });

  it('Should try again later when a service does not answer', async () => {
    // Finish other suites' pending buildings before simulating an outage. The job
    // stops after three consecutive failures, regardless of which building failed.
    await service.runHourly();
    await context.db.collection('pictures').deleteOne({ target: new ObjectId(set._id) });
    answers['panoramax.xyz'] = { status: 503 };
    answers['wms-r'] = { status: 503 };
    await service.runHourly();
    expect(await context.db.collection('pictures').findOne({ target: new ObjectId(set._id) })).to.include({ state: 'failed' });
    expect(await getPicture()).to.equal(undefined);
    answers['wms-r'] = { body: createImage(800, 600) };
    await service.runHourly();
    expect(await getPicture()).to.include({ state: 'found' });
    expect(await context.db.collection('pictures').findOne({ target: new ObjectId(set._id) })).not.to.have.property('failed');
  });

  it('Should search now for an administrator, also what was not found before', async () => {
    const search = (token = c.admin.token) => api('POST', '/modules/pictures/search', { token });
    const user = await createUser();
    expect((await search(user.token)).status).to.equal(401);
    const { geocodage } = answers;
    answers.geocodage = { body: { features: [] } };
    await service.runHourly();
    answers.geocodage = geocodage;
    await service.runHourly();
    expect(await getPicture()).to.equal(undefined);
    expect((await search()).data).to.eql({ started: true });
    await service.running;
    expect(await getPicture()).to.include({ state: 'found' });
    config.pictures = { sources: [] };
    expectCode(await search(), 'module_off');
  });

  it('Should not search again what a manager removed or replaced', async () => {
    await service.runHourly();
    expect((await call('DELETE', '/' + set._id)).data).to.eql({ state: 'removed' });
    const count = providers.calls.length;
    await service.runHourly();
    expect(providers.calls.length).to.equal(count);
    expect((await load()).status).to.equal(404);
    expect((await call('POST', '/' + set._id + '/search')).data).to.eql({ state: 'found' });
  });

  it('Should let the co-owners see the pictures, and only the managers change them', async () => {
    await service.runHourly();
    const owner = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    expect((await call('GET', '', undefined, owner.token)).data.pictures).to.have.length(1);
    expect((await load('/' + set._id, owner.token)).status).to.equal(200);
    for (const [method, path] of [['DELETE', ''], ['POST', '/search']]) {
      expect((await call(method, '/' + set._id + path, undefined, owner.token)).status).to.equal(401);
    }
    const { data } = await api('GET', '/condominium/list', { token: owner.token });
    expect(data[0].cover).to.include({ target: set._id, credit: 'Ada / Panoramax' });
    expect((await call('GET', '', undefined, (await createUser()).token)).status).to.equal(401);
  });

  it('Should never keep a picture of Google, and stop at the limit of the month', async () => {
    config.pictures = { sources: ['streetview'], key: 'secret', limit: 2 };
    answers = { ...answers, 'streetview/metadata': { body: { status: 'OK', pano_id: 'abc', location: { lat: 45.7, lng: 4.8 }, copyright: '© Google' } }, 'api/streetview?': { body: createImage(640, 480) } };
    await context.db.collection('quotas').deleteMany({ _id: /pictures/ });
    await service.runHourly();
    const saved = await context.db.collection('pictures').findOne({ target: new ObjectId(set._id) });
    expect(saved).to.include({ reference: 'abc@0' }).and.not.have.property('file');
    expect(await getPicture()).to.include({ credit: 'Google Maps - © Google' });
    expect(JSON.stringify(await call('GET'))).to.not.contain('secret');
    const views = await Promise.all([1, 2, 3].map(() => load()));
    expect(views.map(({ status }) => status).sort()).to.eql([200, 200, 404]);
    expect(views.find(({ status }) => status === 200).cache).to.equal('no-store');
    expect((await api('GET', '/condominium/list', { token: c.admin.token })).data.find(({ _id }) => _id === c.condo._id)).to.not.have.property('cover');
    // Without its service, it is searched with the other ones
    config.pictures = { sources: ['ign'], limit: 2 };
    await service.runHourly();
    expect(await getPicture()).to.include({ credit: 'IGN - BD ORTHO' });
  });

  it('Should work for the properties of an SCI, and forget them', async () => {
    const s = await createSCI();
    const { data: property } = await s.f('POST', '/property', { label: 'Flat', type: 'dwelling', address: ADDRESS });
    await service.runHourly();
    const { data } = await api('GET', s.base + '/picture', { token: s.admin.token });
    expect(data.pictures.map(({ target }) => target)).to.eql([property._id]);
    expect((await s.f('DELETE', '/property/' + property._id)).status).to.equal(200);
    expect(await context.db.collection('pictures').countDocuments({ target: new ObjectId(property._id) })).to.equal(0);
  });

  it('Should give a look to an organisation', async () => {
    const path = '/hoa/' + c.hoa._id;
    const get = async () => (await api('GET', path, { token: c.admin.token })).data.look;
    expect((await send('PUT', path + '/look', createImage(400, 200, () => {}, 'image/png'), c.admin.token, { colour: 'teal' })).status).to.equal(200);
    const { colour, logo } = await get();
    expect(colour).to.equal('teal');
    const image = await loadImage(Buffer.from(logo.split(',')[1], 'base64'));
    expect([image.width, image.height]).to.eql([128, 64]);
    // The properties of the organisation do not change it
    await api('POST', path + '/properties', { token: c.admin.token, body: { name: c.hoa.name, address: c.hoa.address, look: { colour: 'red' } } });
    expect((await get()).colour).to.equal('teal');
    await send('PUT', path + '/look', undefined, c.admin.token, { colour: 'red', icon: 'mdi-home', remove: 'true' });
    expect(await get()).to.eql({ colour: 'red', icon: 'mdi-home' });
    expect((await send('PUT', path + '/look', undefined, c.admin.token, { colour: 'url(x)' })).status).to.equal(400);
    expect((await send('PUT', path + '/look', undefined, (await createUser()).token, { colour: 'red' })).status).to.equal(401);
  });

  it('Should list once what somebody owns or manages', async () => {
    const list = async (token) => (await api('GET', '/condominium/list', { token })).data.map(({ _id }) => _id);
    expect(await list(c.admin.token)).to.eql([c.condo._id]);
    const owner = await createUser();
    for (const { _id } of c.estates.slice(1, 3)) {
      await api('POST', c.base + '/estate/' + _id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
    }
    expect(await list(owner.token)).to.eql([c.condo._id]);
    await context.db.collection('hoas').updateOne({ _id: new ObjectId(c.hoa._id) }, { $set: { twofactor: true } });
    try {
      expect((await api('GET', '/condominium/list', { token: c.admin.token })).data).to.eql([{ _id: c.condo._id, name: c.condo.name }]);
    } finally {
      await context.db.collection('hoas').updateOne({ _id: new ObjectId(c.hoa._id) }, { $unset: { twofactor: '' } });
    }
  });
});
