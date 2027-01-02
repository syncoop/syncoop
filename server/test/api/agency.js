import { createPDF } from '../pdf.js';
import { expect } from 'chai';
import { createSCI, YEAR } from '../sci.js';
import { api, createUser, localDay } from '../helpers.js';
import { tools } from '../../services/assistant/tools.js';
import { context } from '../setup.js';
import { ObjectId } from 'mongodb';

describe('Agency', () => {
  let c, call, post, condo, mandate;
  beforeEach(async () => {
    c = await createSCI();
    condo = c.condo._id;
    const base = '/hoa/' + c.hoa._id;
    const token = c.admin.token;
    expect((await api('POST', base + '/properties', { token, body: { name: 'Agency', profile: 'professional', siren: '732829320' } })).status).to.equal(200);
    call = (body, path = '', actor = token) => api(body ? 'POST' : 'GET', base + '/office/agency' + path, { token: actor, body });
    post = async (kind, data) => {
      const res = await call([{ kind, data }]);
      expect(res.status, JSON.stringify(res.data)).to.equal(200);
    };
    await post('settings', { brand: 'Agence', activities: ['management', 'letting'] });
    await post('contact', { condo, label: 'Client', email: 'client@example.org' });
    const contact = (await call()).data.rows[0]._id;
    await post('mandate', { condo, property: c.property._id, contact, label: 'M1', date: '2020-01-01', end: '2099-12-31', basisPoints: 700 });
    mandate = (await call()).data.rows.find(r => r.kind === 'mandate')._id;
  });

  it('Scopes REST v1 to one organisation and checks the published OpenAPI contract', async () => {
    const token = c.admin.token;
    const endpoint = '/hoa/' + c.hoa._id + '/office/agency/externalapi';
    const manage = body => api(body ? 'POST' : 'GET', endpoint, { token, body });
    const turn = active => api('PUT', '/modules/externalapi', { token, body: { active } });
    const create = { action: 'create', name: 'Partner', scopes: ['contacts:read', 'organisation:read'] };
    const { default: container } = await import('../../container.js');
    const modules = container.get('module');
    const docs = path => fetch(context.baseUrl + '/v1/docs/' + path);
    expect((await api('GET', '/v1/openapi.json')).status).to.equal(404);
    expect((await manage(create)).status).not.to.equal(200);
    expect((await turn(true)).status).to.equal(200);
    try {
      expect((await docs('')).status).to.equal(404);
      await modules.saveSettings('externalapi', { swagger: true });
      expect((await manage()).data.swagger).to.equal(true);
      expect(await (await docs('')).text()).to.include('swagger-ui-init.js');
      expect(await (await docs('swagger-ui-init.js')).text()).to.include('Syncoop Agency API');
      expect((await docs('swagger-ui-bundle.js')).status).to.equal(200);
      const client = (await manage(create)).data;
      expect(client.client_secret).to.be.a('string');
      expect(JSON.stringify((await manage()).data)).not.to.include(client.client_secret);
      const exchange = scope => fetch(context.baseUrl + '/v1/oauth/token', {
        method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(client.client_id + ':' + client.client_secret).toString('base64') },
        body: new URLSearchParams({ grant_type: 'client_credentials', scope })
      });
      expect((await exchange('entities:read')).status).to.equal(401);
      const { access_token } = await (await exchange('contacts:read')).json();
      const get = (path, key = access_token) => api('GET', '/v1/' + path, { token: key });
      expect((await get('organisation')).status).to.equal(403);
      expect((await get('contacts', token)).status).to.equal(401);
      expect((await get('contacts?limit=101')).status).to.equal(400);
      expect((await get('contacts?hoa=' + new ObjectId())).status).to.equal(400);
      await post('contact', { condo, label: 'Other', email: 'other@example.org' });
      const first = await get('contacts?limit=1');
      expect(first.status, JSON.stringify(first.data)).to.equal(200);
      expect(first.data.items[0]).to.have.all.keys('id', 'name', 'email');
      const second = await get('contacts?after=' + first.data.next);
      expect(second.data.next).to.equal(null);
      expect(second.data.items[0].id).not.to.equal(first.data.items[0].id);
      const spec = (await api('GET', '/v1/openapi.json')).data;
      const { readFile } = await import('node:fs/promises');
      const { openapi } = await import('../../modules/externalapi/openapi.js');
      const published = JSON.parse(await readFile(new URL('../../../docs/openapi-v1.json', import.meta.url), 'utf8'));
      expect(published).to.eql(openapi('/api/v1'));
      expect(spec.paths['/contacts'].get.security[0].partner).to.eql(['contacts:read']);
      const schema = spec.paths['/contacts'].get.responses[200].content['application/json'].schema;
      expect(schema.properties.items.items.required).to.eql(['id', 'name', 'email']);
      const full = (await (await exchange(create.scopes.join(' '))).json()).access_token;
      expect((await get('organisation', full)).data.id).to.equal(String(c.hoa._id));
      const another = (await manage({ ...create, scopes: ['entities:read', 'listings:read'] })).data;
      const response = await fetch(context.baseUrl + '/v1/oauth/token', { method: 'POST', body: new URLSearchParams({
        grant_type: 'client_credentials', client_id: another.client_id, client_secret: another.client_secret
      }) });
      const partner = (await response.json()).access_token;
      expect((await get('entities', partner)).data.items.map(e => e.id)).to.include(String(condo));
      expect((await get('listings', partner)).status).to.equal(400);
      expect((await get('listings?transaction=rent', partner)).data.items).to.eql([]);
      expect((await get('contacts', partner)).status).to.equal(403);
      const website = body => api('POST', '/hoa/' + c.hoa._id + '/office/site', { token, body });
      const site = { enabled: true, slug: 'api-' + condo, name: 'Agency', color: '#315840', email: 'info@example.org' };
      expect((await website({ site })).status).to.equal(200);
      await post('listing', { condo, label: 'Private', property: c.property._id, rent: 85000 });
      const record = (await call()).data.rows.find(r => r.kind === 'listing')._id;
      const advert = { title: 'T2 Paris', city: 'Paris', transaction: 'rent', price: 85000, description: 'Au calme' };
      expect((await website({ record, advert })).status).to.equal(200);
      const rental = (await get('listings?transaction=rent', partner)).data.items[0];
      expect(rental).to.include({ title: advert.title, priceCents: advert.price, transaction: 'rent' });
      expect(rental).to.have.all.keys('id', 'title', 'priceCents', 'transaction', 'city', 'url');
      expect((await get('listings?transaction=sale', partner)).data.items).to.eql([]);
      expect((await website({ record, remove: true })).status).to.equal(200);
      expect((await get('listings?transaction=rent', partner)).data.items).to.eql([]);
      expect((await get('organisation', full)).status).to.equal(200);
      await turn(false);
      expect((await docs('swagger-ui-init.js')).status).to.equal(404);
      expect((await get('contacts')).status).to.equal(401);
      await turn(true);
      expect((await manage({ action: 'revoke', client: client.client_id })).status).to.equal(200);
      expect((await get('contacts')).status).to.equal(401);
      expect((await exchange('contacts:read')).status).to.equal(401);
    } finally { await modules.resetSettings('externalapi'); await turn(false); }
  });

  it('Rejects insecure CardDAV imports and previews folded contact fields', async () => {
    const token = c.admin.token;
    const endpoint = '/hoa/' + c.hoa._id + '/office/addressbook';
    const turn = active => api('PUT', '/modules/carddav', { token, body: { active } });
    expect((await turn(true)).status).to.equal(200);
    try {
      expect((await api('GET', endpoint, { token })).data.client).to.equal(true);
      const body = { condo, username: 'name', password: 'pass', url: 'http://example.org/book' };
      expect((await api('POST', endpoint + '/import', { token, body })).status).to.equal(400);
      const { readCards } = await import('../../services/addressBooks.js');
      const card = 'BEGIN:VCARD\r\nFN:Mar\r\n ie\r\nEMAIL;TYPE=HOME:m@example.org\r\nTEL:tel:+33123456789\r\nEND:VCARD';
      expect(readCards('<multistatus><response><propstat><status>HTTP/1.1 200 OK</status><prop><address-data>' + card +
        '</address-data></prop></propstat></response></multistatus>')).to.deep.equal([['Marie', 'm@example.org', '+33123456789']]);
    } finally { await turn(false); }
  });

  it('Only reads the selected agency with its own revocable CardDAV password', async () => {
    const token = c.admin.token;
    const endpoint = '/hoa/' + c.hoa._id + '/office/addressbook';
    const turn = active => api('PUT', '/modules/carddavserver', { token, body: { active } });
    expect((await turn(true)).status).to.equal(200);
    try {
      expect((await api('GET', endpoint, { token })).data.access.address).to.match(/[/]carddav[/]$/);
      const manage = action => api('POST', endpoint, { token, body: { action } });
      const { password } = (await manage('create')).data;
      expect(password).to.be.a('string');
      const path = '/carddav/addressbooks/' + c.hoa._id + '/';
      const request = (method, url = path, body) => fetch(context.baseUrl + url, {
        method, headers: { Authorization: 'Basic ' + Buffer.from('user:' + password).toString('base64') }, body
      });
      const result = await request('REPORT', path, '<c:addressbook-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:prop><c:address-data/></d:prop><c:filter/></c:addressbook-query>');
      expect(result.status).to.equal(207);
      const { readCards } = await import('../../services/addressBooks.js');
      expect(readCards(await result.text())).to.deep.equal([['Client', 'client@example.org', '']]);
      expect((await request('PUT')).status).to.equal(403);
      expect((await request('GET', '/caldav/')).status).to.equal(401);
      expect((await request('GET', '/carddav/addressbooks/' + new ObjectId() + '/')).status).to.equal(404);
      await manage('remove');
      expect((await request('GET')).status).to.equal(401);
    } finally { await turn(false); }
  });

  it('avoids conflicting bank suggestions and rejects stale exclusion reversals', async () => {
    await post('receipt', { mandate, date: '2025-01-03', label: 'Rent', amount: 95000, charges: 0 });
    const csv = 'Date;Libelle;Montant\n03/01/2025;A;950,00\n04/01/2025;B;950,00';
    const confirm = (await call({ csv }, '/bank/import')).data.digest;
    expect((await call({ csv, confirm }, '/bank/import')).data.inserted).to.equal(2);
    const review = async () => (await call(undefined, '/bank/review/2025-01-31')).data.rows;
    const rows = await review();
    expect(rows.every(r => !r.suggestion)).to.equal(true);
    const line = rows[0].id;
    const change = data => call({ line, ...data }, '/bank/match');
    expect((await change({ action: 'exclude', reason: 'Unrelated' })).status).to.equal(200);
    const current = await review();
    expect(current.find(r => r.id !== line).suggestion).to.be.a('string');
    const version = current.find(r => r.id === line).version;
    expect((await change({ action: 'unlink', version: version - 1 })).status).to.equal(400);
    expect((await change({ action: 'unlink', version })).status).to.equal(200);
  });

  it('keeps private conversations and other organisations out of the combined inbox', async () => {
    const row = { condo: new ObjectId(condo), fromuser: new ObjectId(), created: new Date(), text: 'hello' };
    await context.db.collection('messages').insertMany([
      { ...row, subject: 'group' },
      { ...row, subject: 'mine', foruser: new ObjectId(c.hoa.owner) },
      { ...row, subject: 'private', foruser: new ObjectId() },
      { ...row, subject: 'outside', condo: new ObjectId() }
    ]);
    const result = await api('GET', '/hoa/' + c.hoa._id + '/office/messages', { token: c.admin.token });
    expect(result.status).to.equal(200);
    expect(result.data.map(m => m.subject)).to.deep.equal(['mine', 'group']);
    const grouped = await api('GET', '/hoa/' + c.hoa._id + '/office/messages?threads=true', { token: c.admin.token });
    expect(grouped.data.map(m => m.subject)).to.deep.equal(['mine', 'group']);
  });

  it('shows only enabled services and always links the private account', async () => {
    const slug = 'services-' + condo;
    const site = { enabled: true, slug, name: 'Agence', color: '#315840', email: 'contact@example.org',
      syndic: 'Notre accompagnement personnalisé', vendre: 'Estimation sur place' };
    const read = suffix => api('GET', '/agence/' + slug + suffix);
    // The usual fixture already has a rental mandate, so use a separate syndic-only organisation.
    const { hoa, admin } = await createSCI();
    const root = '/hoa/' + hoa._id;
    const send = (path, body) => api('POST', root + path, { token: admin.token, body });
    expect((await send('/properties', { name: 'Syndic', profile: 'professional', siren: '732829320' })).status).to.equal(200);
    const response = await send('/office/site', { site });
    expect(response.status, JSON.stringify(response.data)).to.equal(200);
    const contact = { name: 'Jean', email: 'jean@example.org', text: 'Renseignements' };
    const contactUrl = '/agence/' + slug + '?service=syndic';
    expect((await api('POST', contactUrl, { body: contact })).status).to.equal(204);
    expect((await api('POST', contactUrl, { body: { ...contact, user: 'spoof' } })).status).to.equal(400);
    expect(await context.db.collection('notifications').findOne({ route: root + '/office?section=inbox' })).to.exist;
    const inbox = root + '/office/site/messages';
    const received = await api('GET', inbox, { token: admin.token });
    expect(received.data[0]).to.include({ ...contact, subject: 'Syndic' });
    expect((await api('GET', inbox, { token: c.admin.token })).status).not.to.equal(200);
    expect((await send('/office/site/messages', { remove: received.data[0]._id })).data).to.deep.equal([]);
    const home = await read('');
    expect(home.data).to.include('Mon Espace').and.include('/user/dashboard').and.include('Syndic')
      .and.not.include('Acheter').and.not.include('Louer').and.not.include('Vendre').and.not.include('Gestion locative');
    expect((await read('?service=syndic')).data).to.include(site.syndic);
    expect((await read('?service=vendre')).status).to.equal(404);
    expect((await read('?type=rent')).status).to.equal(404);
    const activities = ['management', 'sales', 'letting'];
    expect((await send('/office/agency', [{ kind: 'settings', data: { brand: 'Agence', activities } }])).status).to.equal(200);
    expect((await read('')).data).to.include('Acheter').and.include('Louer').and.include('Vendre').and.include('Gestion locative').and.not.include('Syndic');
    expect((await read('?service=vendre')).data).to.include(site.vendre).and.include('mailto:');
    expect((await read('?service=syndic')).status).to.equal(404);
  });

  it('follows enquiries, converts once and confirms filtered alerts', async () => {
    const { default: container } = await import('../../container.js');
    const { sendSiteAlerts } = await import('../../services/agencySite.js');
    const mail = container.get('externalcontact');
    const original = mail.sendAgencyNotice;
    const sent = [];
    mail.sendAgencyNotice = async (email, values) => { sent.push({ email, ...values }); return true; };
    try {
      const slug = 'alerts-' + condo;
      const url = '/agence/' + slug;
      const root = '/hoa/' + c.hoa._id + '/office/site';
      const edit = (body, path = '') => api('POST', root + path, { token: c.admin.token, body });
      const contact = (body, path = '') => api('POST', url + path, { body });
      const site = { enabled: true, alerts: true, rss: true, atom: true, slug, name: 'Agency', color: '#315840', email: 'info@example.org', team: 'Alice', fees: 'Barème' };
      expect((await edit({ site })).status).to.equal(200);
      const email = 'visitor@example.org';
      expect((await contact({ name: 'Visitor', email, text: 'Projet', city: 'Paris', area: 60 }, '?service=gestion')).status).to.equal(204);
      const key = (await api('GET', root + '/messages', { token: c.admin.token })).data[0]._id;
      const change = data => edit({ key, ...data }, '/messages');
      expect((await change({ state: 'done' })).status).to.equal(200);
      expect((await change({ text: 'Réponse' })).status).to.equal(200);
      const reply = sent.pop().link.split('#reply=')[1];
      expect((await contact({ reply, text: 'Merci' })).status).to.equal(204);
      expect((await contact({ reply, text: 'Bis' })).status).to.equal(400);
      expect((await change({ condo })).status).to.equal(200);
      expect((await change({ condo })).status).to.equal(400);
      expect((await call()).data.rows.some(r => r.origin === 'Vitrine')).to.equal(true);
      expect((await contact({ alert: 'subscribe', email }, '?type=rent&city=paris&rooms=2&budget=900')).status).to.equal(204);
      const confirmation = sent.pop().link.split('#confirm=')[1];
      expect((await contact({ alert: 'confirm', key: confirmation })).status).to.equal(204);
      await post('listing', { condo, label: 'Private', property: c.property._id, rent: 85000 });
      const record = (await call()).data.rows.find(r => r.kind === 'listing')._id;
      const advert = { title: 'T2 Paris', city: 'Paris', rooms: 2, transaction: 'rent', price: 85000, description: 'Au calme' };
      expect((await edit({ record, advert })).status).to.equal(200);
      expect((await api('GET', url + '?type=rent&rooms=3')).data).not.to.include(advert.title);
      for (const format of ['rss', 'atom']) {
        const feed = url + '?feed=' + format;
        expect((await api('GET', feed)).status).to.equal(404);
        const result = await api('GET', feed + '&type=rent');
        expect(result.data).to.include(advert.title).and.to.include('?bien=').and.not.to.include('Private');
        expect(String((await api('GET', feed + '&type=sale')).data)).not.to.include(advert.title);
      }
      expect((await edit({ site: { ...site, rss: false, atom: false } })).status).to.equal(200);
      expect((await api('GET', url + '?feed=rss&type=rent')).status).to.equal(404);
      expect((await api('GET', url + '?feed=atom&type=rent')).status).to.equal(404);
      expect((await api('GET', url + '?sitemap=xml')).data).to.include('?bien=');
      await sendSiteAlerts(container);
      await sendSiteAlerts(container);
      expect(sent).to.have.length(1);
      expect((await contact({ alert: 'stop', key: sent[0].stop.split('#stop=')[1] })).status).to.equal(204);
    } finally { mail.sendAgencyNotice = original; }
  });

  it('tracks custody of a property key set and rejects stale updates', async () => {
    const path = '/keys/' + (await call()).data.rows.find(r => r.kind === 'mandate')._id;
    const move = (action, version) => call({ tag: 'K-1', action, holder: 'Lou', version }, path);
    expect((await move('receive', 0)).data[0].state).to.equal('office');
    expect((await move('lend', 0)).status).to.equal(400);
    expect((await move('lend', 1)).data[0].state).to.equal('loan');
    expect((await move('return', 2)).status).to.equal(400);
    expect((await move('recover', 2)).status).to.equal(200);
    expect((await move('return', 3)).data[0].events).to.have.length(4);
  });

  it('publishes only selected active rentals on an opt-in agency site', async () => {
    const url = '/agence/parc-' + condo;
    const site = { enabled: false, slug: url.split('/').pop(), name: 'Agence du Parc', color: '#315840', email: 'info@example.org' };
    const change = body => api('POST', '/hoa/' + c.hoa._id + '/office/site', { token: c.admin.token, body });
    const other = await createUser();
    expect((await api('POST', '/hoa/' + c.hoa._id + '/office/site', { token: other.token, body: { site } })).status).not.to.equal(200);
    const read = () => api('GET', url);
    expect((await read()).status).to.equal(404);
    expect((await change({ site })).status).to.equal(200);
    expect((await read()).status).to.equal(404);
    await post('listing', { condo, label: 'Private label', property: c.property._id, rent: 85000, note: 'Internal only' });
    const record = (await call()).data.rows.find(r => r.kind === 'listing')._id;
    const advert = { title: 'Appartement du Parc', city: 'Paris', transaction: 'rent', price: 85000, description: '<script>private()</script>' };
    expect((await change({ record, advert: { ...advert, transaction: 'sale' } })).status).to.equal(400);
    expect((await change({ record, advert: { ...advert, price: 1 } })).status).to.equal(400);
    expect((await change({ record, advert })).status).to.equal(200);
    expect((await change({ site: { ...site, enabled: true } })).status).to.equal(200);
    const result = await read();
    expect(result.status, String(result.data).slice(0, 100)).to.equal(200);
    expect(result.data).to.include(advert.title).and.include('/ mois').and.not.include('Internal only').and.not.include('Private label').and.not.include(record);
    const detail = url + result.data.match(/\?bien=[a-f0-9]+/)[0];
    expect((await api('GET', url + '?type=sale')).data).not.to.include(advert.title);
    expect((await api('GET', url + '?type=rent')).data).to.include(advert.title);
    expect((await api('GET', detail)).data).to.include('&lt;script&gt;').and.not.include('<script>');
    await post('stage', { record, previous: 'open', stage: 'closed' });
    expect((await api('GET', detail)).status).to.equal(404);
    expect((await read()).data).not.to.include(advert.title);
    await change({ disable: true });
    expect((await read()).status).to.equal(404);
  });

  it('reconciles an imported bank line only once', async () => {
    await post('receipt', { mandate, date: '2025-01-03', label: 'Rent', amount: 95000, charges: 0 });
    const upload = confirm => {
      const form = new FormData();
      form.append('file', new Blob(['Date;Libelle;Montant\n03/01/2025;Rent;950,00']), 'bank.csv');
      if (confirm) form.append('confirm', confirm);
      return call(form, '/bank/import');
    };
    const csv = 'Date;Libelle;Montant\n03/01/2025;Rent;950,00';
    const preview = await upload();
    expect((await call({ csv }, '/bank/import')).data.digest).to.equal(preview.data.digest);
    expect(preview.status, JSON.stringify(preview.data)).to.equal(200);
    expect((await upload(preview.data.digest)).data.inserted).to.equal(1);
    expect((await upload(preview.data.digest)).data.inserted).to.equal(0);
    const review = await call(undefined, '/bank/review/2025-01-31');
    expect(review.status, JSON.stringify(review.data)).to.equal(200);
    const [line] = review.data.rows;
    expect(line.suggestion).to.equal(review.data.movements[0].id);
    await post('settings', { brand: 'Agence', activities: ['management', 'letting'], bankFrom: '2025-01' });
    const close = { mandate, month: '2025-01', sequence: 1, bank: 95000 };
    expect((await call([{ kind: 'close', data: close }])).status).to.equal(400);
    const link = { action: 'link', line: line.id, entry: line.suggestion };
    expect((await call(link, '/bank/match')).status).to.equal(200);
    expect((await call(link, '/bank/match')).status).not.to.equal(200);
    await post('close', close);
    expect((await call({ action: 'unlink', line: line.id, previous: link.entry }, '/bank/match')).status).to.equal(400);
  });

  it('limits application documents to the active landlord grant', async () => {
    await post('listing', { condo, property: c.property._id, label: 'Flat', rent: 85000 });
    const listing = async () => (await call()).data.rows.find(r => r.kind === 'listing');
    const config = '/applications/' + (await listing())._id;
    expect((await call({ documents: ['Proof'], days: 15 }, config)).status).to.equal(200);
    const url = '/applications/' + (await listing()).applyUrl.split('/').pop();
    expect((await api('GET', url)).data.documents).to.deep.equal(['Proof']);
    const form = new FormData();
    form.append('file', new Blob([createPDF('Proof')]), 'proof.pdf');
    form.append('slot', '0');
    const result = await api('POST', url, { body: form, token: c.admin.token });
    expect(result.data.complete, JSON.stringify(result.data)).to.equal(true);
    const rows = (await call()).data.rows;
    const candidate = rows.find(r => r.kind === 'candidate')._id;
    const contact = rows.find(r => r.kind === 'mandate').contact;
    const token = c.associate.token;
    await api('POST', '/agency-portal', { token, body: (await call({ contact }, '/invite')).data });
    const doc = () => api('GET', '/agency-document/' + candidate + '/0', { token });
    expect((await doc()).status).to.equal(404);
    expect((await call({ share: true }, '/applications/' + candidate)).status).to.equal(200);
    expect((await doc()).status).to.equal(200);
    expect((await call({ share: false }, '/applications/' + candidate)).status).to.equal(200);
    expect((await doc()).status).to.equal(404);
  });

  it('applies global Connect settings to existing invitations and revokes synchronized access', async () => {
    const { default: container } = await import('../../container.js');
    const { useProviders } = await import('../connectors.js');
    const modules = container.get('module');
    await post('listing', { condo, property: c.property._id, label: 'House', rent: 85000 });
    const listing = async () => (await call()).data.rows.find(r => r.kind === 'listing');
    const path = '/applications/' + (await listing())._id;
    await call({ documents: ['Proof'], days: 15 }, path);
    const endpoint = '/applications/' + (await listing()).applyUrl.split('/').pop();
    const settings = { connect: true, client: 'partner', secret: 'private-test', webhook: 'example-very-long-test-credential' };
    const send = (body, token = c.admin.token) => api('POST', endpoint, { token, body });
    const profile = { id: 51, onTenantId: 7, status: 'TO_PROCESS' };
    const mock = useProviders(url => ({ body: url.endsWith('/token') ? { access_token: 'test-access' } : profile }));
    try {
      expect((await api('GET', endpoint)).data.dossier).to.equal('off');
      await modules.saveSettings('dossierfacile', settings);
      await modules.setActive('dossierfacile', true);
      const offer = (await api('GET', endpoint)).data;
      expect(offer.dossier).to.equal('connect');
      expect(JSON.stringify(offer)).not.to.include(settings.client);
      const result = await send({ connect: true });
      const url = new URL(result.data.url);
      expect(url.hostname).to.equal('sso-preprod.dossierfacile.fr');
      const proof = { state: url.searchParams.get('state'), code: 'grant' };
      expect((await send(proof, c.associate.token)).status).to.equal(400);
      expect((await send(proof)).status).to.equal(200);
      expect((await send(proof)).status).to.equal(400);
      expect(mock.calls).to.have.length(2);
      const candidate = async () => (await call()).data.rows.find(r => r.kind === 'candidate');
      const row = await candidate();
      expect(row.application.dfc.status).to.equal('TO_PROCESS');
      const doc = () => call(undefined, '/document/' + row._id + '/-1');
      expect((await doc()).status).to.equal(400);
      const dossierUrl = 'https://locataire-preprod.dossierfacile.fr/file/example';
      const notify = (body, key = settings.webhook) => api('POST', '/dossierfacile/webhook', { headers: { 'x-api-key': key }, body });
      const event = { ...profile, partnerCallBackType: 'VERIFIED_ACCOUNT', status: 'VALIDATED', dossierUrl };
      expect((await notify(event, 'bad')).status).to.equal(403);
      expect((await notify({ ...event, onTenantId: 8 })).status).to.equal(200);
      expect((await doc()).status).to.equal(400);
      expect((await notify(event)).status).to.equal(200);
      expect((await doc()).data.url).to.equal(dossierUrl);
      expect(JSON.stringify(await candidate())).not.to.include(dossierUrl);
      expect((await notify({ onTenantId: 7, partnerCallBackType: 'ACCESS_REVOKED' })).status).to.equal(200);
      await notify(event);
      expect((await doc()).status).to.equal(400);
      expect((await candidate()).application.dfc.status).to.equal('REVOKED');
    } finally {
      mock.stop();
      await modules.resetSettings('dossierfacile');
      await modules.setActive('dossierfacile', false);
    }
  });

  it('accepts a DossierFacile link only when enabled and keeps it outside workspace data', async () => {
    const { default: container } = await import('../../container.js');
    const modules = container.get('module');
    await post('listing', { condo, property: c.property._id, label: 'House', rent: 85000 });
    const listing = async () => (await call()).data.rows.find(r => r.kind === 'listing');
    const path = '/applications/' + (await listing())._id;
    const setup = { documents: ['Proof'], days: 15 };
    expect((await call({ ...setup, dossier: true }, path)).status).to.equal(400);
    try {
      await modules.setActive('dossierfacile', true);
      expect((await call(setup, path)).status).to.equal(200);
      const endpoint = '/applications/' + (await listing()).applyUrl.split('/').pop();
      const send = url => api('POST', endpoint, { token: c.admin.token, body: { url } });
      expect((await send('https://dossierfacile.logement.gouv.fr.example.org/test')).status).to.equal(400);
      const url = 'https://locataire.dossierfacile.logement.gouv.fr/fake-test-link';
      expect((await send(url)).status).to.equal(200);
      const workspace = (await call()).data;
      expect(JSON.stringify(workspace)).not.to.include(url);
      const row = workspace.rows.find(r => r.kind === 'candidate');
      expect(row.application.complete).to.equal(false);
      expect((await call(undefined, '/document/' + row._id + '/-1')).data.url).to.equal(url);
      await call({ purge: true }, '/applications/' + row._id);
      expect((await call(undefined, '/document/' + row._id + '/-1')).status).to.equal(400);
    } finally { await modules.setActive('dossierfacile', false); }
  });

  it('sends an optional notice once to the linked portal account', async () => {
    const { default: container } = await import('../../container.js');
    const { processNotices } = await import('../../services/agencyNotices.js');
    const mail = container.get('externalcontact');
    const original = mail.sendAgencyNotice;
    const sent = [];
    mail.sendAgencyNotice = async email => sent.push(email);
    try {
      const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
      await api('POST', '/agency-portal', { token: c.associate.token, body: (await call({ contact }, '/invite')).data });
      await post('settings', { brand: 'Agence', activities: ['management', 'letting'], notices: ['messages'] });
      await post('message', { contact, condo, label: 'Test', note: 'Private' });
      await processNotices(container);
      await processNotices(container);
      expect(sent).to.have.length(1);
      const token = c.associate.token;
      const profile = async () => (await api('GET', '/user/profile', { token })).data.notifications;
      expect((await profile()).agencyReports.email).to.equal(true);
      const optIn = email => api('POST', '/user/profile', { token, body: { notifications: { agencyMessages: { enabled: true, email } } } });
      expect((await optIn(false)).status).to.equal(200);
      await post('message', { contact, condo, label: 'Muted', note: 'Private' });
      await processNotices(container);
      expect(sent).to.have.length(1);
      await optIn(true);
      await post('message', { contact, condo, label: 'New', note: 'Private' });
      await processNotices(container);
      expect(sent).to.have.length(2);
    } finally { mail.sendAgencyNotice = original; }
  });

  it('binds social authorization to one organisation and consumes the code once', async () => {
    const { default: container } = await import('../../container.js');
    const { useProviders } = await import('../connectors.js');
    const modules = container.get('module');
    const mock = useProviders(url => {
      if (url.endsWith('/oauth/access_token')) return { body: { access_token: 'user-token' } };
      if (url.includes('/me/accounts')) return { body: { data: [{ id: '123', access_token: 'page-token' }] } };
      return { body: { id: '123' } };
    });
    try {
      await modules.saveSettings('facebook', { client: 'app', secret: 'private' });
      await modules.setActive('facebook', true);
      const path = '/social-login/facebook';
      const start = await call({ account: '123' }, path);
      expect(start.status, JSON.stringify(start.data)).to.equal(200);
      const state = new URL(start.data.url).searchParams.get('state');
      expect((await call({ state: '0'.repeat(64), code: 'test' }, path)).status).to.equal(400);
      const response = await call({ state, code: 'test' }, path);
      expect(response.data.saved, JSON.stringify([response.data, mock.calls.map(c => c.url)])).to.equal(true);
      expect((await call({ state, code: 'test' }, path)).status).to.equal(400);
    } finally {
      mock.stop();
      await modules.resetSettings('facebook');
      await modules.setActive('facebook', false);
    }
  });

  it('bills a managed property once and only during the mandate', async () => {
    const { default: config } = await import('../../config.js');
    const { default: container } = await import('../../container.js');
    const before = config.plan;
    try {
      config.plan = { pro: { name: 'Pro', price: 100, extras: { rental: 2, management: 15, letting: 5, syndic: 30 } }, vat: 20 };
      const quote = () => container.get('plan').getQuote({ type: 'hoa', professional: true, _id: new ObjectId(c.hoa._id) });
      expect(await quote()).to.include({ price: 122, total: 146.4 });
      await context.db.collection('agencyrecords').updateOne({ _id: new ObjectId(mandate) }, { $set: { end: '2021-01-01' } });
      expect((await quote()).price).to.equal(120);
    } finally { config.plan = before; }
  });

  it('keeps mandate date changes and rejects stale renewals and overlap', async () => {
    const change = { mandate, previous: '2099-12-31', end: '2025-12-31', label: 'Termination' };
    await post('term', change);
    expect((await call([{ kind: 'term', data: change }])).status).to.equal(400);
    const row = (await call()).data.rows.find(r => r._id === mandate);
    expect(row.amendments[0]).to.include(change);
    expect((await call(undefined, '/' + mandate + '/draft')).data).to.match(/^%PDF/);
    await post('mandate', { condo, property: row.property, contact: row.contact, date: '2026-03-01', end: '2099-12-31', label: 'M2', basisPoints: 600 });
    const renew = { mandate, previous: change.end, end: '2026-03-01', label: 'Renewal' };
    expect((await call([{ kind: 'term', data: renew }])).status).to.equal(400);
    await post('term', { ...renew, end: '2026-02-28' });
  });

  it('locks a reviewed month and rejects stale closing requests', async () => {
    const data = { mandate, date: '2024-01-01', label: 'BANK1', amount: 95000, charges: 10000 };
    await post('receipt', data);
    const close = { mandate, month: '2024-01', bank: 95000, sequence: 1 };
    expect((await call([{ kind: 'close', data: { ...close, sequence: 0 } }])).status).to.equal(400);
    await post('close', close);
    expect((await call([{ kind: 'receipt', data: { ...data, label: 'BANK2' } }])).status).to.equal(400);
    await post('receipt', { ...data, date: '2024-02-01', label: 'BANK2' });
  });

  it('prepares monthly fees including one-off services, collections and later credits', async () => {
    const fee = { mandate, date: '2024-01-02', label: 'Visite', serviceRef: 'ETAT-01', amount: 12000 };
    const attempt = data => call([{ kind: 'serviceFee', data }]);
    expect((await attempt(fee)).status).to.equal(400);
    await post('opening', { mandate, date: '2024-01-01', label: 'Opening', amount: 20000 });
    await post('serviceFee', fee);
    expect((await attempt({ ...fee, serviceRef: 'etat-01' })).status).to.equal(400);
    const { rows, movements } = (await call()).data;
    expect(rows.find(r => r._id === mandate).balance).to.include({ bank: 20000, available: 8000, fees: 12000 });
    await post('reverse', { mandate, date: '2024-02-01', original: movements[1]._id, label: 'Erreur' });
    const summary = async month => (await call(undefined, '/fees/' + month)).data[0];
    expect(await summary('2024-01')).to.include({ fees: 12000, net: null, vat: null, outstanding: 12000 });
    expect(await summary('2024-02')).to.include({ fees: -12000, outstanding: 0 });
    await post('receipt', { mandate, date: '2024-03-01', amount: 10000, charges: 0, label: 'RC1' });
    await post('collect', { mandate, date: '2024-03-02', amount: 500, label: 'CO1' });
    expect(await summary('2024-03')).to.include({ fees: 700, collected: 500, outstanding: 200 });
    expect((await call(undefined, '/fees/2024-13')).status).to.equal(400);
  });

  it('retains the cash floor and reverses the exact fee split', async () => {
    await context.db.collection('agencyrecords').updateOne({ _id: new ObjectId(mandate) }, { $set: { retention: 10000, vatRate: 2000 } });
    const date = '2024-01-01';
    await post('receipt', { mandate, date, label: 'BANK1', amount: 95000, charges: 10000 });
    const { rows, movements } = (await call()).data;
    expect(rows.find(r => r.kind === 'mandate').transferable).to.equal(79050);
    expect(movements[0]).to.include({ feeNet: 4958, feeVat: 992 });
    expect((await call(undefined, '/fees/2024-01')).data[0]).to.include({ net: 4958, vat: 992, fees: 5950 });
    expect((await call([{ kind: 'reserve', data: { mandate, amount: 89050 } }])).status).to.equal(400);
    await post('reverse', { mandate, date, original: movements[0]._id, label: 'Correction' });
    expect((await call()).data.movements[1]).to.include({ feeNet: -4958, feeVat: -992 });
  });

  it('reserves once, records only confirmed payments and exposes restricted MCP totals', async () => {
    await post('receipt', { mandate, date: '2024-01-01', amount: 95000, charges: 10000, label: 'BANK1' });
    await post('expense', { mandate, date: '2024-01-02', amount: 12000, label: 'BANK2' });
    const batch = [{ kind: 'reserve', data: { mandate, amount: 77050 } }];
    const results = await Promise.all([call(batch), call(batch)]);
    expect(results.filter(r => r.status === 200)).to.have.length(1);
    const { rows, movements } = (await call()).data;
    expect(rows.find(r => r.kind === 'mandate').balance).to.eql({ bank: 83000, pending: 77050, available: 0, fees: 5950, collected: 0, margin: 5950 });
    const reservation = movements.at(-1)._id;
    const request = { date: localDay(2), iban: 'FR1420041010050500013M02606', lines: [{ reservation, iban: 'FR7630006000011234567890189' }] };
    const xml = await call(request, '/transfers');
    expect(xml.status, xml.data).to.equal(200);
    expect(xml.data).to.include('pain.001.001.09').and.include('<CtrlSum>770.50</CtrlSum>').and.include('R' + reservation);
    expect((await call({ ...request, lines: [...request.lines, ...request.lines] }, '/transfers')).status).to.equal(400);
    expect((await call({ ...request, iban: 'FR00' }, '/transfers')).status).to.equal(400);
    await post('settle', { mandate, reservation, date: movements.at(-1).date, label: 'BANK3' });
    expect((await call(request, '/transfers')).status).to.equal(400);
    const output = await tools.find(t => t.name === 'agency_summary').run({}, { get: async path => (await api('GET', path, { token: c.admin.token })).data });
    expect(output[0].mandates[0]).to.include({ pending: 0, bank: 5950 });
    expect(JSON.stringify(output)).not.to.include('client@example.org');
    const collect = { mandate, date: movements.at(-1).date, amount: 5950, label: 'BANK4' };
    expect((await call([{ kind: 'collect', data: { ...collect, amount: 5951 } }])).status).to.equal(400);
    await post('collect', collect);
    expect((await call()).data.rows.find(r => r.kind === 'mandate').balance).to.include({ bank: 0, collected: 5950, fees: 5950 });
    const payment = (await call()).data.movements.find(e => e.kind === 'settle');
    await post('reverse', { mandate, date: payment.date, original: payment._id, label: 'Rejected' });
    expect((await call()).data.rows.find(r => r.kind === 'mandate').balance).to.include({ bank: 77050, available: 77050, pending: 0 });
    expect((await call([{ kind: 'settle', data: { mandate, date: payment.date, reservation, label: 'BANK5' } }])).status).to.equal(400);
    expect((await call(undefined, '/' + mandate + '/report')).status).to.equal(200);
  });

  it('creates one renewal reminder per mandate end date across repeated job runs', async () => {
    const { default: container } = await import('../../container.js');
    const { processAgencies } = await import('../../services/agencyAutomation.js');
    const end = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    await post('term', { mandate, previous: '2099-12-31', end, label: 'New term' });
    await post('settings', { brand: 'Agence', activities: ['management'], automation: ['renewals'] });
    await processAgencies(container);
    await processAgencies(container);
    const tasks = (await call()).data.rows.filter(r => r.kind === 'task');
    expect(tasks).to.have.length(1);
    expect(tasks[0]).to.include({ date: end, person: c.admin._id, stage: 'open' });
  });

  it('runs only opted-in routines and never reposts a closed statement', async () => {
    const run = async () => (await call({}, '/automation/2024-01')).data;
    const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    const portal = body => api(body ? 'POST' : 'GET', '/agency-portal', { token: c.associate.token, body });
    await portal((await call({ contact }, '/invite')).data);
    await post('close', { mandate, month: '2024-01', sequence: 0, bank: 0 });
    expect((await run()).reports).to.equal(0);
    await post('settings', { brand: 'Agence', activities: ['management'], automation: ['reports'] });
    expect((await run()).reports).to.equal(1);
    expect((await run()).reports).to.equal(0);
    const messages = (await portal()).data[0].rows.filter(r => r.kind === 'message');
    expect(messages).to.have.length(1);
    expect(messages[0]).to.include({ report: mandate, month: '2024-01' });
  });

  it('archives signed versions and only accepts a requested attachment once on the portal', async () => {
    const file = () => {
      const data = new FormData();
      data.append('file', new Blob([createPDF('Signed')]), 'signed.pdf');
      return data;
    };
    const signed = await call(file(), '/' + mandate + '/signed');
    expect(signed.status, JSON.stringify(signed.data)).to.equal(200);
    expect((await call(file(), '/' + mandate + '/signed')).status).to.equal(400);
    const rows = (await call()).data.rows;
    const contact = rows.find(r => r.kind === 'contact')._id;
    const portal = body => api(body ? 'POST' : 'GET', '/agency-portal', { token: c.associate.token, body });
    await portal((await call({ contact }, '/invite')).data);
    expect((await portal()).data[0].rows[0]).not.to.have.property('signed');
    await post('message', { condo, contact, label: 'Insurance', note: 'Send document', requestFile: true });
    const request = (await portal()).data[0].rows.find(r => r.requestFile);
    const upload = key => {
      const body = file();
      body.append('contact', contact);
      body.append('request', key);
      return portal(body);
    };
    expect((await upload(mandate)).status).to.equal(400);
    expect((await upload(request._id)).status).to.equal(200);
    expect((await upload(request._id)).status).to.equal(400);
    const result = (await portal()).data[0].rows.find(r => r.requestFile);
    expect(Object.keys(result.upload)).to.eql(['at']);
    expect((await call()).data.rows.find(r => r.requestFile).upload.document).to.match(/^[a-f0-9]{24}$/);
  });

  it('binds one portal contact, limits reports, receives replies and revokes access', async () => {
    const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    const portal = (body, path = '') => api(body ? 'POST' : 'GET', '/agency-portal' + path, { token: c.associate.token, body });
    const invitation = await call({ contact }, '/invite');
    expect(invitation.status).to.equal(200);
    expect((await portal(invitation.data)).status).to.equal(200);
    expect((await portal(invitation.data)).status).to.be.within(400, 499);
    expect((await portal({ contact, label: 'Subject', note: 'Question' })).status).to.equal(200);
    const card = (await portal()).data[0];
    expect(card.rows.map(r => r.kind)).to.eql(['message', 'mandate']);
    expect(card.rows[1]).not.to.have.property('actor');
    expect(card.rows[1]).to.include({ available: 0, pending: 0 });
    expect((await portal(undefined, '/' + mandate + '/2024-05')).status).to.equal(200);
    expect((await portal(undefined, '/' + mandate + '/2024-13')).status).to.equal(400);
    expect((await portal(undefined, '/' + mandate)).status).to.equal(200);
    const entities = context.db.collection('condominiums');
    await entities.updateOne({ _id: new ObjectId(condo) }, { $set: { archived: new Date() } });
    expect((await portal()).data).to.eql([]);
    await entities.updateOne({ _id: new ObjectId(condo) }, { $unset: { archived: '' } });
    await call({ contact, revoke: true }, '/invite');
    expect((await portal()).data).to.eql([]);
    expect((await portal(undefined, '/' + mandate)).status).to.be.within(400, 499);
  });

  it('serves RESO partner resources, changes and withdrawals without leaking private data', async () => {
    const { default: container } = await import('../../container.js');
    const modules = container.get('module');
    const manage = async (data, status = 200) => {
      const result = await call(data, '/reso');
      expect(result.status, JSON.stringify(result.data)).to.equal(status);
      return result.data;
    };
    const oauth = async (client, fields) => fetch(context.baseUrl + '/reso/oauth/token', {
      method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(client.client_id + ':' + client.client_secret).toString('base64') },
      body: new URLSearchParams({ grant_type: 'client_credentials', ...fields })
    });
    const create = { action: 'create', transaction: 'rent', name: 'Site' };
    await manage(create, 400);
    try {
      for (const id of ['listingexport', 'reso']) await modules.setActive(id, true);
      await post('listing', { condo, label: 'Paris', property: c.property._id, rent: 85000, note: 'Private' });
      const listing = (await call()).data.rows.find(r => r.kind === 'listing')._id;
      const path = '/listing/' + listing;
      const property = { city: 'Paris', postalCode: '75001', type: 'apartment', area: 50, rooms: 2, furnished: true,
        charges: 5000, fees: 40000, payer: 2, included: false, photos: ['https://example.org/1.jpg', 'https://example.org/2.jpg'] };
      const body = { action: 'publish', provider: 'listingexport', global: false, test: false, text: 'Public' };
      expect((await call({ ...body, property }, path)).status).to.equal(200);
      const client = await manage(create);
      const other = await manage({ ...create, name: 'Other' });
      await manage({ action: 'public', transaction: 'rent', listing, member: 'Lou Martin',
        start: '2099-01-01T10:00:00+01:00', end: '2099-01-01T11:00:00+01:00' });
      const feed = (await call(undefined, '/export/resorent/json')).data;
      expect(feed['@reso.context']).to.equal('urn:reso:metadata:2.1:resource:property');
      expect(feed.value[0].Media).to.have.length(2);
      expect(JSON.stringify(feed)).not.to.include('Private');
      expect((await oauth({ ...client, client_secret: other.client_secret })).status).to.equal(401);
      const { access_token } = await (await oauth(client)).json();
      expect((await oauth(client, { client_id: client.client_id })).status).to.equal(400);
      expect((await oauth(client, { grant_type: 'refresh_token' })).status).to.equal(400);
      const { tokenEngine, digest, secretValue } = await import('../../services/oauth/tokens.js');
      const mcp = tokenEngine('mcp');
      const partner = tokenEngine('reso');
      const grant = (await partner.read(access_token, 'access')).grant;
      expect(await mcp.read(access_token, 'access')).not.to.exist;
      const old = secretValue();
      const legacy = context.db.collection('resotokens');
      await legacy.insertOne({ _id: digest(old), client: grant, expires: new Date(Date.now() + 60000) });
      expect(String((await partner.read(old, 'access')).grant)).to.equal(String(grant));
      expect(await mcp.read(old, 'access')).not.to.exist;
      await legacy.updateOne({ _id: digest(old) }, { $set: { expires: new Date(0) } });
      expect(await partner.read(old, 'access')).not.to.exist;
      const assistant = await mcp.bearer(grant, 'read');
      await context.db.collection('oauthtokens').updateOne({ hash: digest(assistant.access_token) }, { $unset: { audience: '' } });
      expect(await mcp.read(assistant.access_token, 'access')).to.exist;
      expect(await partner.read(assistant.access_token, 'access')).not.to.exist;
      await mcp.revoke([grant]);
      expect(await partner.read(access_token, 'access')).to.exist;
      const second = (await (await oauth(other)).json()).access_token;
      const get = async (resource, status = 200, token = access_token, headers) => {
        const response = await api('GET', '/reso/' + resource, { token, headers });
        expect(response.status, resource + ' ' + JSON.stringify(response.data)).to.equal(status);
        return response.data;
      };
      expect((await get('$metadata'))).to.include('EntityEventSequence');
      expect((await get('')).value.some(r => r.name === 'Property')).to.equal(true);
      const query = "Property?$filter=City eq 'Paris' and SyncoopMonthlyRent le 850&$select=ListingKey&$count=true";
      const result = await get(query);
      expect(result.value).to.eql([{ ListingKey: listing }]);
      expect(result['@odata.count']).to.equal(1);
      const single = "Property('" + listing + "')";
      expect((await get("Property?$filter=ListingKey in ('missing','" + listing + "')")).value).to.have.length(1);
      await get("Property?$filter=ListingKey in ('missing',)", 400);
      await post('settings', { brand: 'Agence', activities: ['management', 'letting', 'sales'] });
      const sales = await manage({ ...create, transaction: 'sale' });
      const salesToken = (await (await oauth(sales)).json()).access_token;
      expect((await get('Property', 200, salesToken)).value).to.eql([]);
      await get(single, 404, salesToken);
      await manage({ action: 'revoke', client: sales.client_id });
      const foreign = await createSCI();
      const foreignPath = '/hoa/' + foreign.hoa._id;
      const token = foreign.admin.token;
      await api('POST', foreignPath + '/properties', { token, body: { name: 'Other', profile: 'professional', siren: '552100554' } });
      const agency = foreignPath + '/office/agency';
      await api('POST', agency, { token, body: [{ kind: 'settings', data: { brand: 'Other', activities: ['letting'] } }] });
      const outsider = await api('POST', agency + '/reso', { token, body: create });
      expect(outsider.status).to.equal(200);
      const outsiderToken = (await (await oauth(outsider.data)).json()).access_token;
      await get(single, 404, outsiderToken);
      expect((await get('EntityEvent', 200, outsiderToken)).value).to.eql([]);
      await manage({ action: 'revoke', client: outsider.data.client_id }, 400);
      const expanded = await get(single + '?$expand=Media,OpenHouse,ListAgent,ListOffice');
      expect(expanded.ListAgent.MemberFullName).to.equal('Lou Martin');
      expect(expanded.OpenHouse[0].OpenHouseType).to.equal('Public');
      expect(expanded.ListOffice.OfficeName).to.equal('Agency');
      expect(expanded.Media[1].Order).to.equal(2);
      expect((await get('Field?$top=1')).value).to.have.length(1);
      expect((await get('Lookup?$top=1')).value).to.have.length(1);
      const first = await get('Media?$orderby=Order desc', 200, access_token, { Prefer: 'odata.maxpagesize=1' });
      expect(first.value[0].Order).to.equal(2);
      expect((await get(first['@odata.nextLink'].split('/reso/')[1])).value[0].Order).to.equal(1);
      await get('Property?$filter=secret eq null', 400);
      await get('Property?$select=constructor', 400);
      const events = (await get('EntityEvent')).value;
      const after = 'EntityEvent?$filter=EntityEventSequence gt ' + events.at(-1).EntityEventSequence;
      expect((await get(after)).value).to.eql([]);
      await call({ ...body, property, text: 'Updated' }, path);
      expect((await get(after)).value.map(e => e.SyncoopAction)).to.eql(['update']);
      expect((await get('EntityEvent', 200, second)).value).to.eql(events);
      expect((await call({ ...body, action: 'withdraw' }, path)).status).to.equal(200);
      expect((await get(after)).value.some(e => e.ResourceName === 'Property' && e.SyncoopAction === 'delete')).to.equal(true);
      await get(single, 404);
      const report = (await call(undefined, '/reso/rent')).data;
      expect(report.access.length).to.be.greaterThan(2);
      expect(JSON.stringify(report)).not.to.include(client.client_secret);
      await manage({ action: 'revoke', client: client.client_id });
      await get('Property', 401);
      expect((await oauth(client)).status).to.equal(401);
      expect((await get('Property', 200, second)).value).to.eql([]);
      await modules.setActive('reso', false);
      await get('Property', 401, second);
      await manage({ action: 'revoke', client: other.client_id });
    } finally {
      for (const id of ['listingexport', 'reso']) await modules.setActive(id, false);
    }
  });

  it('exports only the confirmed contact to a connected CRM and skips existing emails', async () => {
    const { default: container } = await import('../../container.js');
    const { useProviders } = await import('../connectors.js');
    const modules = container.get('module');
    const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    const accounts = { hubspot: { token: 'test' }, pipedrive: { domain: 'team', token: 'test' },
      salesforce: { domain: 'team', client: 'app', secret: 'test' } };
    let found = [];
    const created = [];
    const mock = useProviders((url, opts) => {
      if (url.endsWith('/oauth2/token')) return { body: { access_token: 'access' } };
      if (url.endsWith('/contacts/search')) return { body: { results: found } };
      if (url.includes('/persons/search?')) return { body: { data: { items: found } } };
      if (url.includes('/query?q=')) return { body: { records: found } };
      created.push(JSON.parse(opts.body));
      return { body: url.endsWith('/persons') ? { data: { id: 1 } } : { id: '1' } };
    });
    try {
      for (const [provider, body] of Object.entries(accounts)) {
        found = [];
        await modules.setActive(provider, true);
        const account = '/hoa/' + c.hoa._id + '/office/agency/crmprovider/' + provider;
        const result = await api('PUT', account, { token: c.admin.token, body });
        expect(result.status, JSON.stringify(result.data)).to.equal(200);
        const path = '/crm/' + provider + '/' + contact;
        expect((await call({}, path)).status).to.equal(400);
        expect((await call({ confirm: true }, path)).data).to.eql({ created: true });
        found = [{ id: '1' }];
        expect((await call({ confirm: true }, path)).data).to.eql({ created: false });
        await modules.setActive(provider, false);
        expect((await call({ confirm: true }, path)).status).not.to.equal(200);
      }
      expect(created).to.eql([{ properties: { lastname: 'Client', email: 'client@example.org' } },
        { name: 'Client', emails: [{ value: 'client@example.org', primary: true }] },
        { LastName: 'Client', Email: 'client@example.org' }]);
    } finally {
      mock.stop();
      for (const provider of Object.keys(accounts)) await modules.setActive(provider, false);
    }
  });

  it('binds a one-time team invitation to the intended account and scoped sales role', async () => {
    const root = '/hoa/' + c.hoa._id + '/office';
    const team = body => api(body ? 'POST' : 'GET', root + '/team', { token: c.admin.token, body });
    const employee = await createUser();
    const profile = { job: 'salesperson', entities: [condo], all: false, cover: [] };
    const invite = () => team({ email: employee.email, profile });
    const join = (code, token = employee.token) => api('POST', '/team/join', { token, body: { token: code } });
    expect((await team({ email: employee.email, profile: { ...profile, all: true } })).status).to.equal(400);
    const first = await invite();
    expect(first.status, JSON.stringify(first.data)).to.equal(200);
    const [pending] = (await team()).data;
    expect(pending).not.to.have.property('digest');
    await team({ revoke: pending._id });
    expect((await join(first.data.token)).status).to.equal(400);
    const { token } = (await invite()).data;
    expect((await join(token, c.associate.token)).status).to.equal(400);
    const joined = await join(token);
    expect(joined.status, JSON.stringify(joined.data)).to.equal(200);
    expect((await join(token)).status).to.equal(400);
    expect((await team()).data).to.eql([]);
    const office = (await api('GET', root, { token: employee.token })).data;
    expect(office.agent).to.equal(true);
    expect(office.entities.map(e => e.id)).to.eql([condo]);
    expect((await call(undefined, '', employee.token)).data.rows).to.eql([]);
    expect((await call(undefined, '/fees/2025-01', employee.token)).status).to.equal(400);
    expect((await api('POST', root + '/team', { token: employee.token, body: { profile, email: c.admin.email } })).status).not.to.equal(200);
  });

  it('restricts a dated agent to delegated commercial records and blocks books and lease drafts', async () => {
    const agent = await createUser();
    const root = '/hoa/' + c.hoa._id;
    const token = c.admin.token;
    await api('POST', root + '/manager', { token, body: { email: agent.email } });
    const assign = expiry => api('PUT', root + '/office/portfolio', { token, body: { user: agent._id, job: 'agent', all: false,
      entities: [condo], cover: [], authority: 'Network 123', start: '2020-01-01', expiry } });
    expect((await assign('2099-12-31')).status).to.equal(200);
    const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    const asAgent = (body, path) => call(body, path, agent.token);
    expect((await asAgent()).data.rows).to.eql([]);
    expect((await asAgent(undefined, '/' + mandate + '/report')).status).to.equal(400);
    expect((await asAgent(undefined, '/fees/2025-01')).status).to.equal(400);
    const prospect = [{ kind: 'prospect', data: { condo, label: 'Buyer', person: agent._id, origin: 'Web', date: '2026-01-01', contact } }];
    expect((await asAgent(prospect)).status).to.equal(400);
    const cmd = { action: 'delegate', record: contact, version: 0, person: agent._id };
    expect((await asAgent(cmd, '/trade')).status).to.equal(400);
    expect((await call(cmd, '/trade')).status).to.equal(200);
    expect((await asAgent(prospect)).status).to.equal(200);
    const view = (await asAgent()).data;
    expect(view.rows).to.have.length(2);
    expect(view.properties).to.eql([]);
    const record = view.rows.find(r => r.kind === 'prospect')._id;
    expect((await asAgent({ record, action: 'submit', version: 0, note: 'Review' }, '/trade')).status).to.equal(200);
    expect((await asAgent({ record, action: 'respond', version: 1, result: 'approved', note: 'OK' }, '/trade')).status).to.equal(400);
    expect((await call({ record, action: 'respond', version: 1, result: 'approved', note: 'OK' }, '/trade')).status).to.equal(200);
    expect((await asAgent([{ kind: 'receipt', data: { mandate, date: '2026-01-01', amount: 1000, charges: 0, label: 'Test' } }])).status).to.equal(400);
    await assign('2021-01-01');
    expect((await asAgent()).data.rows).to.eql([]);
    expect((await asAgent({ record, action: 'follow', version: 2, date: '2026-04-04', note: 'Callback' }, '/trade')).status).to.equal(400);
  });

  it('restricts agent invoicing to their own share and issuer and preserves the network balance', async () => {
    const { default: container } = await import('../../container.js');
    const { admin: agent, hoa: issuer } = await createSCI();
    const token = c.admin.token;
    const root = '/hoa/' + c.hoa._id;
    const billing = container.get('einvoice');
    const original = billing.sendFee;
    await post('settings', { brand: 'Agence', activities: ['management', 'sales'] });
    await api('POST', root + '/manager', { token, body: { email: agent.email } });
    const assign = tools.find(t => t.name === 'agency_agent_portfolio');
    const date = '2025-01-01';
    const end = '2099-12-31';
    const assigned = await assign.run({ organisation: c.hoa._id, user: agent._id, authority: 'A', start: date, expiry: end, entities: [condo] },
      { put: (path, body) => api('PUT', path, { token, body }) });
    expect(assigned.status).to.equal(200);
    expect((await api('POST', '/hoa/' + issuer._id + '/properties', { token: agent.token,
      body: { profile: 'professional', name: 'Agent', siren: '552100554' } })).status).to.equal(200);
    const seller = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    await post('contact', { condo, label: 'Buyer', email: 'buyer@example.org' });
    const buyer = (await call()).data.rows.find(r => r.label === 'Buyer')._id;
    const amount = 10000000;
    await post('sale', { condo, contact: seller, label: 'Sale', amount, person: agent._id, date });
    const record = (await call()).data.rows.find(r => r.kind === 'sale')._id;
    let version = 0;
    const run = async (action, data) => {
      const result = await call({ action, record, version: version++, ...data }, '/trade');
      expect(result.status, action + JSON.stringify(result.data)).to.equal(200);
    };
    await run('contract', { property: c.property._id, number: 'S2', date, end, mandateType: 'simple' });
    await run('tariff', { rate: 600, upperRate: 300, threshold: amount });
    await run('share', { role: 'agent', beneficiary: agent._id, rate: 5000 });
    await run('share', { role: 'referrer', beneficiary: buyer, rate: 1000 });
    await run('offer', { contact: buyer, date, end, amount });
    await run('decide', { index: 0, date, result: 'accepted' });
    await run('agreement', { form: 'compromise', date, end, notary: 'N' });
    await run('finance', { date, result: 'cash' });
    await run('deed', { date, number: 'ACT' });
    const view = (await call(undefined, '', agent.token)).data;
    expect(view.issuers.map(i => i._id)).to.include(issuer._id);
    expect(view.rows[0].splits).to.have.length(1);
    const bill = data => call({ version, number: 'F1', duedate: end, issuer: issuer._id, vatRate: 2000, amount: 300000, ...data },
      '/trade/' + record + '/invoice', agent.token);
    try {
      billing.sendFee = async (org, invoice, reserve) => {
        expect(String(org._id)).to.equal(issuer._id);
        expect(invoice.amount).to.equal(2500);
        const row = { _id: new ObjectId(), number: invoice.number, total: 3000 };
        await reserve(row);
        return row;
      };
      expect((await bill({ issuer: c.hoa._id })).status).to.equal(400);
      expect((await bill({ amount: 400000 })).status).to.equal(400);
      expect((await bill()).status).to.equal(200);
      expect((await bill()).status).to.equal(400);
      const sale = (await call()).data.rows.find(r => r.kind === 'sale');
      expect(sale.splits[0].invoice.number).to.equal('F1');
      expect(sale.splits[1].invoice).to.equal(undefined);
    } finally { billing.sendFee = original; }
  });

  it('keeps sale publication separate and enforces offers, closing and splits', async () => {
    const { default: container } = await import('../../container.js');
    const modules = container.get('module');
    await modules.setActive('listingexport', true);
    try {
      await post('settings', { brand: 'Agence', activities: ['management', 'letting', 'sales'] });
      await post('contact', { condo, email: 'buyer@example.org', label: 'Buyer' });
      const rows = async () => (await call()).data.rows;
      const contacts = (await rows()).filter(r => r.kind === 'contact');
      const seller = contacts.find(r => r.label === 'Client')._id;
      const buyer = contacts.find(r => r.label === 'Buyer')._id;
      const date = '2025-01-01';
      const end = '2099-01-01';
      const amount = 20000000;
      const base = { condo, date, person: c.admin._id, label: 'Paris' };
      await post('sale', { ...base, contact: seller, amount });
      await post('prospect', { ...base, contact: buyer, origin: 'Web' });
      const sale = (await rows()).find(r => r.kind === 'sale')._id;
      const lead = (await rows()).find(r => r.kind === 'prospect')._id;
      const run = async (action, data, status = 200, record = sale) => {
        const version = (await rows()).find(r => r._id === record).version || 0;
        const response = await call({ action, record, version, ...data }, '/trade');
        expect(response.status, action + JSON.stringify(response.data)).to.equal(status);
      };
      await run('contract', { property: c.property._id, number: 'S1', date, end, mandateType: 'exclusive' });
      const home = { city: 'Paris', area: 50, rooms: 2 };
      await run('describe', home);
      await run('criteria', { ...home, intent: 'buy', amount }, 200, lead);
      expect((await rows()).find(r => r._id === lead).matches).to.eql([sale]);
      const website = body => api('POST', '/hoa/' + c.hoa._id + '/office/site', { token: c.admin.token, body });
      const slug = 'vente-' + condo;
      const readSite = async () => (await api('GET', '/agence/' + slug)).data;
      expect((await website({ site: { slug, enabled: true, name: 'Agence', color: '#315840', email: 'sale@example.org' } })).status).to.equal(200);
      const advert = { title: 'Vente Paris', transaction: 'sale', price: amount, description: 'En vente', city: 'Paris' };
      expect((await website({ record: sale, advert: { ...advert, visits: true } })).status).to.equal(400);
      expect((await website({ record: sale, advert })).status).to.equal(200);
      expect(await readSite()).to.include('Vente Paris').and.not.include('/ mois');
      await run('visit', { date, target: sale, note: 'Visited' }, 200, lead);
      const path = '/trade/' + lead + '/visit/1';
      expect((await call(undefined, path)).status).to.equal(200);
      const signature = await call({ action: 'signature' }, path);
      expect(signature.status, JSON.stringify(signature.data)).to.equal(200);
      expect((await call({ action: 'signature' }, path)).data.document).to.equal(signature.data.document);
      const report = { action: 'report', contact: seller, text: 'Retour de visite' };
      expect((await call(report, path)).status).to.equal(400);
      await context.db.collection('agencyrecords').updateOne({ _id: new ObjectId(seller) }, { $set: { reader: String(c.admin._id) } });
      expect((await call(report, path)).status).to.equal(200);
      expect((await call(report, path)).status).to.equal(400);
      await run('tariff', { rate: 500, upperRate: 300, threshold: 10000000 });
      const ad = { title: 'Sale', description: 'Flat', postalCode: '75001', amount, commission: 800000, payer: 'seller' };
      await run('publish', { ...ad, transaction: 'rent' }, 400);
      await run('publish', { ...ad, transaction: 'sale', monthlyRentCents: 50000 }, 400);
      await run('publish', { ...ad, transaction: 'sale' });
      expect((await call(undefined, '/export/salesexport/json')).data.sales[0].price.salePriceCents).to.equal(amount);
      expect((await call(undefined, '/export/listingexport/json')).data.listings).to.eql([]);
      await modules.setActive('reso', true);
      const reso = (await call({ share: true, format: 'json' }, '/export/resosale')).data.path;
      const published = (await api('GET', reso)).data.value;
      expect(published[0]).to.include({ ListingKey: sale, PropertyType: 'Residential', ListPrice: 200000 });
      expect(published[0]).not.to.have.property('SyncoopMonthlyRent');
      expect((await call(undefined, '/export/resorent/json')).data.value).to.eql([]);
      const link = (await call({ share: true }, '/export/salesexport')).data.path;
      expect((await api('GET', link)).data).to.include('<transaction>sale</transaction>');
      const readSale = async () => {
        const result = await tools.find(t => t.name === 'agency_records').run(
          { organisation: c.hoa._id, kind: 'sale', offset: 0, limit: 10 },
          { get: async path => (await api('GET', path, { token: c.admin.token })).data });
        return result.items.find(r => r._id === sale);
      };
      expect(await readSale()).to.include({ saleAvailable: true, salePublished: true, saleExpired: false });
      const setEnd = value => context.db.collection('agencyrecords').updateOne({ _id: new ObjectId(sale) }, { $set: { 'contract.end': value } });
      await setEnd('2025-01-02');
      expect(await readSite()).not.to.include('Vente Paris');
      expect(await readSale()).to.include({ saleAvailable: false, salePublished: false, saleExpired: true, saleAdvertSaved: true });
      expect((await rows()).find(r => r._id === lead).matches).to.eql([]);
      expect((await api('GET', link)).data).not.to.include(sale);
      expect((await api('GET', reso)).data.value).to.eql([]);
      await setEnd(end);
      await run('offer', { contact: buyer, date, end, amount: 19000000 });
      await run('counter', { index: 0, date, end, amount });
      await run('decide', { index: 0, date, result: 'accepted' }, 400);
      await run('decide', { index: 1, date, result: 'accepted' });
      expect(await readSite()).not.to.include('Vente Paris');
      expect(await readSale()).to.include({ saleAvailable: false, salePublished: false, saleExpired: false, saleAdvertSaved: false });
      expect((await api('GET', link)).data).not.to.include(sale);
      expect((await api('GET', reso)).data.value).to.eql([]);
      expect((await rows()).find(r => r._id === lead).matches).to.eql([]);
      await run('agreement', { form: 'promise', date, end, notary: 'N' });
      await run('condition', { date, label: 'Loan' });
      await run('finance', { date, result: 'approved' });
      await run('share', { role: 'referrer', beneficiary: seller, rate: 3000 });
      await run('share', { role: 'referrer', beneficiary: buyer, rate: 8000 }, 400);
      await run('deed', { date, number: 'ACT' }, 400);
      await run('resolve', { index: 0, result: 'met', date });
      await run('deed', { date, number: 'ACT' });
      const invoice = { date, beneficiary: seller, number: 'INV', amount: 240000 };
      await run('payment', invoice, 400);
      await run('invoice', invoice);
      await run('archive', {}, 400);
      await run('payment', { ...invoice, number: 'BANK' });
      await run('payment', { ...invoice, number: 'BANK' }, 400);
      await run('archive', {});
      expect((await call()).data.movements).to.eql([]);
    } finally { await modules.setActive('reso', false); await modules.setActive('listingexport', false); }
  });

  it('limits each manager to assigned entities, including the report route', async () => {
    const manager = await createUser();
    const token = c.admin.token;
    const root = '/hoa/' + c.hoa._id;
    await api('POST', root + '/manager', { token, body: { email: manager.email } });
    const set = entities => api('PUT', root + '/office/portfolio', { token, body: { user: manager._id, job: 'standard', all: false, entities, cover: [] } });
    await set([]);
    const task = { kind: 'task', data: { condo, label: 'Call', person: manager._id, date: '2026-02-01' } };
    expect((await call([task])).status).to.equal(400);
    expect((await call(undefined, '', manager.token)).data.rows).to.eql([]);
    expect((await call(undefined, '/' + mandate + '/report', manager.token)).status).to.equal(400);
    await set([condo]);
    expect((await call(undefined, '', manager.token)).data.rows).to.have.length(2);
    expect((await call([{ kind: 'receipt', data: { mandate, amount: 10, charges: 0, label: 'X', date: '2024-01-01' } }], '', manager.token)).status).to.equal(400);
    await post('task', { condo, label: 'Call', person: manager._id, date: '2026-02-01', time: '10:00' });
  });

  async function createLease() {
    const date = YEAR + '-01-01';
    const lease = (await c.f('POST', '/lease', { property: c.property._id, type: 'empty', startdate: date,
      tenants: [{ firstname: 'Tina', lastname: 'Tenant' }], rent: 500, charges: 50, deposit: 500 })).data._id;
    const balance = async () => (await c.f('GET', '/lease/' + lease)).data.remaining;
    return { date, lease, balance };
  }

  it('reuses the rent account to find missing monthly receipts', async () => {
    const { date, lease } = await createLease();
    const month = async () => (await call(undefined, '/month/' + condo + '/' + date.slice(0, 7))).data;
    expect((await month())[0]).to.include({ lease, mandate, remaining: 550, ready: false });
    await post('receipt', { mandate, lease, date, label: 'PAID', amount: 55000, charges: 5000 });
    expect((await month())[0]).to.include({ remaining: 0, ready: true });
  });

  it('matches an imported receipt to an existing rent without paying twice', async () => {
    const { date, lease, balance } = await createLease();
    const payment = await c.f('POST', '/operation', { category: 'rent', label: 'Rent', date, amount: 150, lease });
    const operation = payment.data._id;
    const before = await balance();
    const rents = async () => (await call(undefined, '/' + mandate + '/rents')).data;
    expect(await rents()).to.eql([{ operation, lease, date, amount: 15000 }]);
    const sheet = new FormData();
    sheet.append('condo', condo);
    sheet.append('kind', 'receipt');
    sheet.append('file', new Blob(['Mandat;Date;Référence;Montant;Charges;Bail;Opération\nM1;' + date + ';A1;150;0;' + lease + ';' + operation]), 'bank.csv');
    const [row] = (await call(sheet, '/preview')).data;
    expect(row.data).to.include({ lease, operation });
    const attempt = data => call([{ kind: 'receipt', data: { ...row.data, ...data } }]);
    expect((await attempt({ amount: 14999 })).status).to.equal(400);
    await post('receipt', row.data);
    expect(await rents()).to.eql([]);
    expect((await attempt({ label: 'A2' })).status).to.equal(400);
    expect(await balance()).to.equal(before);
    const [entry] = (await call()).data.movements;
    await post('reverse', { mandate, original: entry._id, label: 'Correction', date });
    expect(await balance()).to.equal(before);
    expect(await rents()).to.have.length(1);
  });

  it('posts and reverses a linked rent exactly once across both books', async () => {
    const { date, lease, balance } = await createLease();
    const before = await balance();
    const data = { mandate, lease, date, label: 'BANK1', amount: 12575, charges: 575 };
    const payment = { kind: 'receipt', data };
    expect((await call([{ kind: 'receipt', data: { ...data, lease: new ObjectId().toString() } }])).status).to.equal(400);
    expect((await call([payment, payment])).status).to.equal(400);
    expect(await balance()).to.equal(before);
    await post('receipt', data);
    expect((await call([payment])).status).to.equal(400);
    expect(await balance()).to.equal(before - 125.75);
    const [entry] = (await call()).data.movements;
    expect(entry.lines.fees).to.equal(-840);
    expect(entry.operation).to.match(/^[a-f0-9]{24}$/);
    for (const method of ['PUT', 'DELETE']) {
      const response = await c.f(method, '/operation/' + entry.operation, method === 'PUT' ? { amount: 100 } : undefined);
      expect(response.data.code).to.equal('operation_agency');
    }
    await post('reverse', { mandate, original: entry._id, label: 'Correction', date });
    expect(await balance()).to.equal(before);
  });

  it('uses the existing rental balance only after an explicit lease grant', async () => {
    const tenants = [{ firstname: 'Tina', lastname: 'Tenant', email: 'tenant@example.org' }];
    const lease = (await c.f('POST', '/lease', { property: c.property._id, type: 'empty', tenants, startdate: YEAR + '-01-01', rent: 500, charges: 50, deposit: 500 })).data;
    const wrong = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    expect((await call([{ kind: 'tenant', data: { condo, contact: wrong, lease: lease._id } }])).status).to.equal(400);
    await post('contact', { condo, label: 'Tenant', email: tenants[0].email });
    const contact = (await call()).data.rows.find(r => r.label === 'Tenant')._id;
    await post('tenant', { condo, contact, lease: lease._id });
    const token = c.associate.token;
    const path = '/agency-portal';
    await api('POST', path, { token, body: (await call({ contact }, '/invite')).data });
    const { rows } = (await api('GET', path, { token })).data[0];
    expect(rows).to.have.length(1);
    expect(rows[0]).to.include({ kind: 'tenant', remaining: (await c.f('GET', '/lease/' + lease._id)).data.remaining });
  });

  for (const adapter of ['greenacres', 'listingexport']) it('assembles only opted-in listings for ' + adapter, async () => {
    const { default: container } = await import('../../container.js');
    const modules = container.get('module');
    await modules.setActive('listingexport', true);
    try {
      const local = adapter === 'listingexport';
      const provider = local ? adapter : (await call({ action: 'create', name: 'Partner', account: 'agency1', adapter }, '/destinations')).data.provider;
      expect(provider).to.be.a('string');
      const share = async format => call({ share: true, format }, '/export/' + provider);

      let initial;
      if (local) {
        expect((await call()).data.channels.find(c => c.id === provider)).to.include({ shared: false, global: false });
        initial = (await share('json')).data.path;
        expect(initial).to.match(/[.]json$/);
        expect((await api('GET', initial)).data).to.eql({ version: 1, listings: [] });
        expect((await api('GET', initial.replace('.json', '.xml'))).status).to.equal(404);
      } else expect((await share('json')).status).to.equal(400);
      await post('listing', { condo, label: 'Flat & studio', property: c.property._id, rent: 85000, note: 'Private' });
      const listing = (await call()).data.rows.find(r => r.kind === 'listing')._id;
      const path = '/listing/' + listing;
      const body = { action: 'publish', provider, global: false, test: false, text: 'Public <flat>' };
      expect((await call(body, path)).status).to.equal(400);
      const property = { city: 'Paris', postalCode: '75001', type: 'apartment', area: 50, rooms: 2, furnished: true, charges: 5000, fees: 40000, payer: 2, included: false };
      property.photos = ['https://example.org/1.jpg', 'https://example.org/2.jpg'];
      const update = () => call({ ...body, property }, path);
      expect((await call({ ...body, property, transaction: 'sale' }, path)).status).to.equal(400);
      expect((await update()).status).to.equal(200);
      expect((await update()).status).to.equal(200);
      const download = () => call(undefined, '/export/' + provider);
      const xml = (await download()).data;
      expect(xml).to.include(property.photos[0]).and.include(property.photos[1]);
      expect(xml).to.include('Public &lt;flat&gt;').and.not.include('Private');
      if (local) {
        await modules.setActive('reso', true);
        expect((await call(undefined, '/export/resorent/xml')).status).to.equal(400);
        const linkReso = (await call({ share: true, format: 'json' }, '/export/resorent')).data.path;
        const entry = (await api('GET', linkReso)).data.value[0];
        expect(entry).to.include({ ListingKey: listing, PropertyType: 'Residential Lease', SyncoopMonthlyRent: 850, SyncoopMonthlyRentExcludingCharges: 800 });
        expect(entry).not.to.have.property('ListPrice');
        expect(JSON.stringify(entry)).not.to.include('Private');
        await modules.setActive('reso', false);
        expect((await api('GET', linkReso)).status).to.equal(404);
        expect((await call({ revoke: true }, '/export/resorent')).status).to.equal(200);
        const token = (await call({ enable: true }, '/leads/' + provider)).data.token;
        expect(token).to.have.length(64);
        const lead = () => api('POST', '/listing-leads', { token, body: { reference: listing, externalId: 'ref1', email: 'tenant@example.org', name: 'Tenant' } });
        expect((await lead()).status).to.equal(204);
        expect((await lead()).status).to.equal(204);
        expect((await call()).data.rows.filter(r => r.kind === 'prospect')).to.have.length(1);
        await call({ enable: false }, '/leads/' + provider);
        expect((await lead()).status).to.equal(400);
        const manage = body => call(body, '/destinations');
        const mirror = (await manage({ action: 'create', name: 'Mirror', adapter: 'generic', all: true })).data.provider;
        const second = (await manage({ action: 'create', name: 'Other', adapter: 'generic' })).data.provider;
        const link = (await call({ share: true, format: 'json' }, '/export/' + mirror)).data.path;
        expect((await api('GET', link)).data.listings).to.have.length(1);
        expect((await call(undefined, '/export/' + second + '/json')).data.listings).to.have.length(0);
        expect((await call({ ...body, provider: mirror, property }, path)).status).to.equal(400);
        expect((await manage({ action: 'pause', provider: mirror })).status).to.equal(200);
        expect((await api('GET', link)).status).to.equal(404);
        expect((await api('GET', initial)).status).to.equal(200);
        expect((await manage({ action: 'resume', provider: mirror })).status).to.equal(200);
        expect((await api('GET', link)).status).to.equal(200);
        expect((await manage({ action: 'remove', provider: mirror })).status).to.equal(200);
        expect((await api('GET', link)).status).to.equal(404);
        const json = (await api('GET', initial)).data;
        expect(json.listings).to.have.length(1);
        expect(json.listings[0]).to.include({ reference: listing, description: 'Public <flat>' });
        expect(json.listings[0].price.monthlyRentExcludingChargesCents).to.equal(80000);
        expect(JSON.stringify(json)).not.to.include('Private');
        expect((await call(undefined, '/export/' + provider + '/json')).data).to.eql(json);
        expect(xml).to.include('<monthlyRentCents>85000</monthlyRentCents>').and.include('<reference>' + listing + '</reference>');
        expect(xml.match(/<listing>/g)).to.have.length(1);
      } else {
        expect(xml).to.include('<advert_type>rentals</advert_type>').and.include('<price>850</price>').and.include('<reference>agency1_' + listing + '</reference>');
        expect(xml.match(/<advert>/g)).to.have.length(1);
      }
      expect((await share('csv')).status).to.equal(400);
      const link = (await share()).data.path;
      if (local) expect((await api('GET', initial)).status).to.equal(404);
      expect((await api('GET', link)).data).to.equal(xml);
      const next = (await share()).data.path;
      expect((await api('GET', link)).status).to.equal(404);
      expect((await api('GET', next)).status).to.equal(200);
      expect((await call({ ...body, action: 'withdraw' }, path)).status).to.equal(200);
      const empty = await api('GET', next);
      expect(empty.status).to.equal(local ? 200 : 404);
      if (local) expect(empty.data).not.to.include(listing);
      expect((await call({ revoke: true }, '/export/' + provider)).status).to.equal(200);
      expect((await api('GET', next)).status).to.equal(404);
      expect((await download()).status).to.equal(local ? 200 : 400);
    } finally { await modules.setActive('reso', false); await modules.setActive('listingexport', false); }
  });

  it('only distributes approved rentals automatically, once, and retires them on closure', async () => {
    const { default: container } = await import('../../container.js');
    const { processSocial } = await import('../../services/agencySocial.js');
    const { nextSlot } = await import('../../services/socialRules.js');
    expect(nextSlot('02:30', new Date('2026-03-29T00:55:00Z'), 'Europe/Paris').toISOString()).to.equal('2026-03-30T00:30:00.000Z');
    const { useProviders } = await import('../connectors.js');
    const mock = useProviders((url, opts) => {
      if (opts.method === 'DELETE') return { body: { success: true } };
      if (url.endsWith('status_code')) return { body: { status_code: 'FINISHED' } };
      if (url.endsWith('/photos')) return { body: { id: '990', post_id: '123_990' } };
      if (url.endsWith('posts')) return { headers: { 'x-restli-id': 'urn:li:share:234' } };
      return { body: { id: '123' } };
    });
    const networks = ['facebook', 'instagram', 'linkedin'];
    const modules = container.get('module');
    try {
      await modules.setActive('listingexport', true);
      for (const provider of networks) {
        await modules.setActive(provider, true);
        const account = await api('PUT', '/hoa/' + c.hoa._id + '/office/agency/listingfeed/' + provider,
          { token: c.admin.token, body: { account: '123', token: 'private-token', template: 'Location [[title]] · [[text]]' } });
        expect(account.status).to.equal(200);
      }
      const setup = { provider: 'facebook', transaction: 'rent', mode: 'automatic', destination: '123', visits: true, photo: true, remove: true };
      const save = values => call({ ...setup, ...values }, '/social-settings');
      expect((await save({ transaction: 'sale' })).status).to.equal(400);
      expect((await save({ destination: '321' })).status).to.equal(400);
      expect((await save({ template: 'Location [[title]] · [[text]]' })).status).to.equal(200);
      expect((await save({ provider: 'instagram', mode: 'review', remove: false })).status).to.equal(200);
      expect((await save({ provider: 'linkedin', mode: 'scheduled', time: '09:15', photo: false })).status).to.equal(200);
      await post('listing', { condo, label: 'House', property: c.property._id, rent: 85000, note: 'Private' });
      const ad = async () => (await call()).data.rows.find(r => r.kind === 'listing');
      const listing = (await ad())._id;
      await post('openSlot', { listing, person: c.admin._id, date: '2099-01-03', time: '11:00' });
      const body = { action: 'publish', provider: 'listingexport', global: false, test: false, text: 'Public',
        property: { city: 'Paris', postalCode: '75001', type: 'house', area: 50, rooms: 2, furnished: true, charges: 5000,
          fees: 40000, payer: 2, included: false, photo: 'https://example.org/picture.jpg' } };
      const publish = () => call(body, '/listing/' + listing);
      const posts = () => mock.calls.filter(c => c.method === 'POST');
      expect(posts()).to.have.length(0);
      const first = await publish();
      expect(first.status, JSON.stringify(first.data)).to.equal(200);
      expect((await publish()).status).to.equal(200);
      expect(posts()).to.have.length(1);
      expect(JSON.parse(posts()[0].body)).to.eql({ url: body.property.photo, caption: 'Location House · Public\nRéserver une visite · ' + (await ad()).bookingUrl });
      const state = async provider => (await ad()).social.find(s => s.provider === provider);
      const draft = await state('instagram');
      expect(draft.state).to.equal('review');
      expect((await state('linkedin')).state).to.equal('scheduled');
      expect((await call({ action: 'approve', provider: 'instagram', revision: draft.revision }, '/social/' + listing)).data.state).to.equal('published');
      await context.db.collection('agencysocial').updateOne({ listing: new ObjectId(listing), provider: 'linkedin' }, { $set: { due: new Date(0) } });
      await processSocial(container);
      expect((await state('linkedin')).state).to.equal('published');
      await call({ ...body, action: 'withdraw' }, '/listing/' + listing);
      await post('stage', { record: listing, previous: 'open', stage: 'closed' });
      await processSocial(container);
      expect((await state('facebook')).state).to.equal('removed');
      expect((await state('linkedin')).state).to.equal('removed');
      expect((await state('instagram')).state).to.equal('manualRemoval');
      expect(mock.calls.filter(c => c.method === 'DELETE')).to.have.length(2);
      expect((await state('facebook')).history.map(e => e.state)).to.eql(['scheduled', 'sending', 'published', 'retiring', 'removing', 'removed']);
    } finally {
      mock.stop();
      for (const provider of [...networks, 'listingexport']) await modules.setActive(provider, false);
    }
  });

  it('reviews, approves, schedules and isolates social posts, without automatic retries', async () => {
    const { default: container } = await import('../../container.js');
    const { processSocial } = await import('../../services/agencySocial.js');
    const { useProviders } = await import('../connectors.js');
    const modules = container.get('module');
    const providers = ['socialshare', 'facebook', 'instagram', 'linkedin'];
    const mock = useProviders((url, options) => {
      if (url.endsWith('status_code')) return { body: { status_code: 'FINISHED' } };
      if (options.method === 'GET') return { body: { id: '123' } };
      if (url.endsWith('/rest/posts')) return { headers: { 'x-restli-id': 'urn:li:share:234' } };
      return { body: { id: '567' } };
    });
    try {
      for (const provider of providers) await modules.setActive(provider, true);
      const connect = provider => api('PUT', '/hoa/' + c.hoa._id + '/office/agency/listingfeed/' + provider,
        { token: c.admin.token, body: { account: '123', token: 'private-token', template: '[[title]]' } });
      for (const provider of providers.slice(1)) expect((await connect(provider)).status).to.equal(200);
      await post('listing', { condo, label: 'House', property: c.property._id, rent: 85000, note: 'Internal only' });
      const { channels, rows } = (await call()).data;
      expect(channels.filter(c => c.social)).to.have.length(4);
      expect(JSON.stringify(channels)).not.to.include('private-token');
      const listing = rows.find(row => row.kind === 'listing')._id;
      const path = '/social/' + listing;
      const data = { provider: 'facebook', text: 'Public', destination: '123' };
      const posts = () => mock.calls.filter(c => c.method === 'POST');
      const review = await call({ ...data, action: 'review' }, path);
      expect(review.status, JSON.stringify(review.data)).to.equal(200);
      const approve = { action: 'approve', provider: 'facebook', revision: review.data.revision };
      expect((await call({ ...approve, text: 'Changed' }, path)).status).to.equal(400);
      expect((await call({ ...data, action: 'send' }, path)).status).to.equal(400);
      expect(posts()).to.have.length(0);
      expect((await call(approve, path)).data.state).to.equal('published');
      expect((await call(approve, path)).status).to.equal(400);
      expect(JSON.parse(posts()[0].body)).to.eql({ message: 'Public' });
      const due = new Date(Date.now() + 3600000).toISOString();
      const scheduled = { ...data, provider: 'instagram', action: 'schedule', due };
      expect((await call(scheduled, path)).status).to.equal(400);
      const photo = 'https://example.org/photo.jpg';
      const future = await call({ ...scheduled, photo }, path);
      expect(future.status, JSON.stringify(future.data)).to.equal(200);
      const cancel = { action: 'cancel', provider: 'instagram', revision: future.data.revision };
      expect((await call(cancel, path)).status).to.equal(200);
      expect((await call({ ...scheduled, photo, revision: cancel.revision }, path)).data.state).to.equal('scheduled');
      await processSocial(container);
      expect(posts()).to.have.length(1);
      const advance = () => context.db.collection('agencysocial').updateMany({ state: 'scheduled' }, { $set: { due: new Date(Date.now() - 1000) } });
      await advance();
      await Promise.all([processSocial(container), processSocial(container)]);
      expect(posts()).to.have.length(3);
      expect(JSON.parse(posts()[1].body)).to.eql({ image_url: photo, caption: 'Public' });
      expect(JSON.parse(posts()[2].body)).to.eql({ creation_id: '567' });
      const li = await call({ ...scheduled, provider: 'linkedin' }, path);
      expect(li.data.state).to.equal('scheduled');
      await connect('linkedin');
      await advance();
      await processSocial(container);
      const social = (await call()).data.rows.find(r => r._id === listing).social;
      const blocked = social.find(p => p.provider === 'linkedin');
      expect(blocked.state).to.equal('blocked');
      expect(posts()).to.have.length(3);
      await call({ action: 'cancel', provider: 'linkedin', revision: blocked.revision }, path);
      expect((await call({ ...data, provider: 'linkedin', action: 'send', revision: blocked.revision }, path)).data.state).to.equal('published');
      expect(JSON.parse(posts()[3].body).author).to.equal('urn:li:organization:123');
      expect(JSON.stringify(posts().map(c => c.body))).not.to.include('Internal only');
    } finally {
      mock.stop();
      for (const provider of providers) await modules.setActive(provider, false);
    }
  });

  it('isolates HTTPS destinations and refuses to publish a sale as a rental', async () => {
    const { default: container } = await import('../../container.js');
    const { default: module } = await import('../../modules/listingexport/index.js');
    const { listingGateway } = await import('../../modules/listingexport/listingjson.js');
    const original = module.adapters.listingjson;
    const sent = [];
    module.adapters.listingjson = listingGateway(async (url, options) => {
      sent.push({ url, ...options });
      return { status: 200 };
    });
    const modules = container.get('module');
    await modules.setActive('listingexport', true);
    try {
      const create = { action: 'create', adapter: 'listingjson', url: 'https://feed.example.org', key: 'secret-token', name: 'Custom' };
      const provider = (await call(create, '/destinations')).data.provider;
      expect(provider).to.match(/^dest/);
      expect((await call({ ...create, name: 'Duplicate' }, '/destinations')).status).to.equal(400);
      expect(JSON.stringify((await call()).data.channels)).not.to.include(create.key);
      const rental = { condo, label: 'House', property: c.property._id, rent: 85000 };
      expect((await call([{ kind: 'listing', data: { ...rental, transaction: 'sale' } }])).status).to.equal(400);
      await post('listing', rental);
      const listing = (await call()).data.rows.find(r => r.kind === 'listing');
      expect(listing.transaction).to.equal('rent');
      const path = '/listing/' + listing._id;
      const body = { action: 'publish', provider, global: false, test: false, text: 'Public' };
      const setType = transaction => context.db.collection('agencyrecords').updateOne({ _id: new ObjectId(listing._id) }, { $set: { transaction } });
      await setType('sale');
      expect((await call(body, path)).status).to.equal(400);
      await setType('rent');
      expect((await call(body, path)).status).to.equal(200);
      expect(sent.map(c => c.method)).to.eql(['GET', 'PUT']);
      expect(JSON.parse(sent[1].body).transaction).to.equal('rent');
      expect((await call({ action: 'remove', provider }, '/destinations')).status).to.equal(400);
      expect((await call({ ...body, action: 'withdraw' }, path)).status).to.equal(200);
      expect(sent.at(-1).method).to.equal('DELETE');
    } finally {
      module.adapters.listingjson = original;
      await modules.setActive('listingexport', false);
    }
  });

  it('keeps publication explicit and selects agency credentials before global settings', async () => {
    const { modules } = await import('../../modules/index.js');
    const sent = [];
    const service = { name: 'Test', fields: [{ key: 'key', secret: true }], check: async () => ({}),
      globalAccount: () => ({ key: 'global' }), isDefault: () => true };
    const feed = { ...service, kind: 'listingfeed', id: 'testfeed', publish: (credentials, payload) => sent.push({ credentials, payload }),
      withdraw: (credentials, payload) => sent.push({ credentials, payload }) };
    const ai = { ...service, kind: 'aiprovider', id: 'testai', generate(credentials, { input }) {
      const payload = JSON.parse(input);
      expect(payload).to.eql({ title: 'Flat', rentEUR: 850, text: 'Public' });
      return payload.title + ' draft';
    } };
    modules.push(feed, ai);
    try {
      await post('listing', { condo, label: 'Flat', property: c.property._id, rent: 85000, note: 'Internal only' });
      const { rows, channels } = (await call()).data;
      const key = rows.find(r => r.kind === 'listing')._id;
      const path = '/listing/' + key;
      expect(channels.find(c => c.id === feed.id)).to.include({ global: true });
      const body = { action: 'draft', provider: ai.id, text: 'Public', global: true, test: false };
      expect((await call(body, path)).data).to.eql({ draft: 'Flat draft' });
      expect(sent).to.have.length(0);
      const url = '/hoa/' + c.hoa._id + '/office/agency/listingfeed/' + feed.id;
      expect((await api('PUT', url, { token: c.admin.token, body: { key: 'local' } })).status).to.equal(200);
      const publish = { ...body, action: 'publish', provider: feed.id };
      expect((await call(publish, path)).status).to.equal(400);
      expect((await call({ ...publish, global: false }, path)).status).to.equal(200);
      expect((await call([{ kind: 'stage', data: { record: key, previous: 'open', stage: 'closed' } }])).status).to.equal(400);
      expect((await api('DELETE', url, { token: c.admin.token })).status).to.equal(400);
      expect(sent[0].credentials.key).to.equal('local');
      expect(sent[0].payload).to.eql({ transaction: 'rent', key, title: 'Flat', rent: 85000, text: 'Public' });
      expect((await call({ ...publish, global: false, action: 'withdraw' }, path)).status).to.equal(200);
      expect(sent[1].payload).to.eql({ key });
    } finally { modules.splice(modules.indexOf(feed), 2); }
  });

  it('books one anonymous visitor per public slot, protects the calendar and revokes links', async () => {
    await post('listing', { condo, label: 'Studio', property: c.property._id, rent: 85000, note: 'Private' });
    const ad = async () => (await call()).data.rows.find(r => r.kind === 'listing');
    const listing = (await ad())._id;
    const slot = { listing, person: c.admin._id, date: '2099-01-02', time: '10:00' };
    await post('openSlot', slot);
    expect((await call([{ kind: 'openSlot', data: slot }])).status).to.equal(400);
    const url = '/visits-public/' + (await ad()).bookingUrl.split('/').at(-1);
    const page = await api('GET', url);
    expect(page.status, JSON.stringify(page.data)).to.equal(200);
    expect(Object.keys(page.data.slots[0]).sort()).to.eql(['_id', 'date', 'duration', 'time']);
    expect(JSON.stringify(page.data)).not.to.include('Private');
    const book = email => api('POST', url, { body: { email, name: 'Guest', slot: page.data.slots[0]._id } });
    expect((await Promise.all([book('a@example.org'), book('b@example.org')])).map(r => r.status).sort()).to.eql([200, 400]);
    expect((await api('GET', url)).data.slots).to.eql([]);
    await post('openSlot', { ...slot, time: '15:00' });
    await post('revokeSlots', { listing });
    expect((await api('GET', url)).status).to.equal(400);
    expect((await call()).data.rows.filter(r => r.publicBooking)).to.have.length(1);
  });

  it('only links a viewing through the matching session or an emailed code', async () => {
    const { default: container } = await import('../../container.js');
    const mail = container.get('externalcontact');
    const original = mail.sendVisitCode;
    let code;
    mail.sendVisitCode = async (_, value) => { code = value; return true; };
    try {
      await post('listing', { condo, label: 'Studio', property: c.property._id, rent: 85000 });
      const ad = async () => (await call()).data.rows.find(r => r.kind === 'listing');
      const slot = { listing: (await ad())._id, person: c.admin._id, date: '2099-01-02', time: '10:00' };
      await post('openSlot', slot);
      expect((await call([{ kind: 'openSlot', data: { ...slot, time: '10:15' } }])).status).to.equal(400);
      const url = '/visits-public/' + (await ad()).bookingUrl.split('/').at(-1);
      const token = c.associate.token;
      const page = (await api('GET', url, { token })).data;
      expect(page.profile.email).to.equal(c.associate.email);
      const body = { email: page.profile.email, name: 'Guest', slot: page.slots[0]._id };
      const portal = () => api('GET', '/agency-portal', { token });
      const cancel = (cancelBooking, token) => api('POST', '/agency-portal', { token, body: { cancelBooking } });
      expect((await api('POST', url, { body, token })).status).to.equal(200);
      expect((await portal()).data[0].rows[0].stage).to.equal('scheduled');
      expect((await cancel(body.slot, c.admin.token)).status).to.equal(400);
      expect((await cancel(body.slot, token)).status).to.equal(200);
      await post('openSlot', { ...slot, time: '11:00' });
      body.slot = (await api('GET', url)).data.slots[0]._id;
      await post('settings', { brand: 'Agence', activities: ['management', 'letting'], visits: {
        verify: true, questions: ['When?'], phone: true, splitName: true, automatic: true
      } });
      Object.assign(body, { firstname: 'A', phone: '0612345678', answers: ['Now'] });
      expect((await api('POST', url, { body })).status).to.equal(400);
      const request = await api('POST', url + '/code', { body: { slot: body.slot, email: body.email } });
      expect(request.status).to.equal(200);
      body.challenge = request.data.challenge;
      body.code = code === '000000' ? '111111' : '000000';
      expect((await api('POST', url, { body })).status).to.equal(400);
      body.code = code;
      expect((await api('POST', url, { body })).status).to.equal(200);
      const visit = (await portal()).data[0].rows[0];
      expect(visit.stage).to.equal('confirmed');
      expect(visit).not.to.have.property('note');
      expect((await cancel(body.slot, token)).status).to.equal(200);
      expect((await api('POST', url, { body })).status).to.equal(400);
    } finally { mail.sendVisitCode = original; }
  });

  it('only lets the invited contact confirm or cancel a planned viewing', async () => {
    const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    await post('listing', { condo, label: 'Flat', property: c.property._id, rent: 85000 });
    const listing = (await call()).data.rows.find(r => r.kind === 'listing')._id;
    await post('viewing', { condo, contact, listing, date: '2099-01-01', time: '10:00', person: c.admin._id, label: 'Private', note: 'Internal' });
    const portal = body => api(body ? 'POST' : 'GET', '/agency-portal', { token: c.associate.token, body });
    await portal((await call({ contact }, '/invite')).data);
    const visit = (await portal()).data[0].rows.find(r => r.kind === 'viewing');
    expect(visit).not.to.have.property('note');
    const respond = stage => portal({ contact, viewing: visit._id, stage });
    expect((await respond('confirmed')).status).to.equal(200);
    expect((await respond('cancelled')).status).to.equal(200);
    expect((await respond('confirmed')).status).to.equal(400);
    expect((await call()).data.rows.find(r => r._id === visit._id).stage).to.equal('cancelled');
  });

  it('keeps sales opt-in, records stage history and rejects conflicting viewings', async () => {
    const contact = (await call()).data.rows.find(r => r.kind === 'contact')._id;
    const base = { condo, contact, date: '2026-04-04', person: c.admin._id, label: 'Visit' };
    const sale = { ...base, amount: 30000000 };
    expect((await call([{ kind: 'sale', data: sale }])).status).to.equal(400);
    await post('settings', { brand: 'Agence', activities: ['management', 'letting', 'sales'] });
    await post('sale', sale);
    const saleId = (await call()).data.rows.find(r => r.kind === 'sale')._id;
    const terms = { record: saleId, date: '2026-06-01', amount: 32000000, commission: 1500000, revision: 0 };
    await post('saleTerms', terms);
    expect((await call([{ kind: 'saleTerms', data: terms }])).status).to.equal(400);
    const revised = (await call()).data.rows.find(r => r._id === saleId);
    expect(revised.prices[0].amount).to.equal(sale.amount);
    expect(revised.commission).to.equal(1500000);
    expect((await call()).data.movements).to.eql([]);
    await post('prospect', { ...base, origin: 'Web' });
    await post('intervention', { ...base, property: c.property._id });
    await post('listing', { condo, label: 'Flat', property: c.property._id, rent: 85000 });
    const listing = (await call()).data.rows.find(r => r.kind === 'listing')._id;
    const viewing = { ...base, listing, time: '10:00' };
    await post('viewing', viewing);
    expect((await call([{ kind: 'viewing', data: viewing }])).status).to.equal(400);
    const record = (await call()).data.rows.find(r => r.kind === 'viewing')._id;
    await post('stage', { record, previous: 'scheduled', stage: 'cancelled' });
    await post('viewing', viewing);
    await post('settings', { brand: 'Agence', activities: ['management', 'letting'] });
    const { rows, stages } = (await call()).data;
    expect(rows.find(r => r._id === record).transitions[0]).to.include({ from: 'scheduled', to: 'cancelled' });
    expect(stages).not.to.have.property('sale');
    expect((await call([{ kind: 'saleTerms', data: { ...terms, revision: 1 } }])).status).to.equal(400);
    expect(rows.some(r => r.kind === 'sale')).to.equal(false);
  });

  it('previews spreadsheet contacts and tracks candidates without duplicating properties', async () => {
    const sheet = new FormData();
    sheet.append('condo', condo);
    sheet.append('file', new Blob(['Nom;Email\nAnother;a@example.org\nOther;client@example.org']), 'clients.csv');
    const preview = await call(sheet, '/preview');
    expect(preview.status, JSON.stringify(preview.data)).to.equal(200);
    expect(preview.data[1].error).to.equal('Doublon');
    await post('contact', preview.data[0].data);
    await post('listing', { condo, label: 'Flat', property: c.property._id, rent: 85000 });
    const { rows } = (await call()).data;
    const listing = rows.find(r => r.kind === 'listing')._id;
    const contact = rows.find(r => r.label === 'Another')._id;
    await post('candidate', { listing, contact, date: '2025-01-02' });
    const record = (await call()).data.rows.find(r => r.kind === 'candidate')._id;
    await post('stage', { record, previous: 'new', stage: 'visit' });
    expect((await call()).data.rows.find(r => r._id === record).stage).to.equal('visit');
    expect((await call(undefined, '/candidate/' + record)).status).to.equal(400);
    await post('stage', { record, previous: 'visit', stage: 'accepted' });
    const draft = (await call(undefined, '/candidate/' + record)).data;
    expect(draft).to.include({ condo, rent: 850, property: c.property._id });
    expect(draft.tenants[0].email).to.equal('a@example.org');
    const previewTool = tools.find(t => t.name === 'agency_lease_preview');
    expect(await previewTool.run({ organisation: c.hoa._id, candidate: record },
      { get: async path => (await api('GET', path, { token: c.admin.token })).data }))
      .to.eql({ entity: condo, rent: 85000, property: c.property._id });
  });

  it('previews receipts, supports opening balances and blocks unbalanced or stale batches', async () => {
    const sheet = new FormData();
    sheet.append('condo', condo);
    sheet.append('kind', 'receipt');
    sheet.append('file', new Blob(['Mandat;Date;Référence;Montant;Charges\nM1;2024-02-01;A1;950,05;100\nM1;2024-02-02;A2;1,005;0']), 'bank.csv');
    const preview = await call(sheet, '/preview');
    expect(preview.status, JSON.stringify(preview.data)).to.equal(200);
    expect(preview.data[0].data).to.include({ mandate, amount: 95005, charges: 10000 });
    expect(preview.data[1].error).not.to.equal('');
    await post('opening', { mandate, date: '2024-01-01', label: 'Previous account', amount: 10000 });
    await post('receipt', preview.data[0].data);
    const before = (await call()).data.movements;
    expect(before[1].lines.fees).to.equal(-5950);
    const batch = [1000, 999999].map((amount, i) => ({ kind: 'expense', data: { mandate, date: '2024-02-02', amount, label: 'B' + i } }));
    expect((await call(batch)).status).to.equal(400);
    expect((await call()).data.movements).to.eql(before);
    expect((await call(undefined, '/' + mandate + '/report/2024-02')).status).to.equal(200);
    expect((await call(undefined, '/' + mandate + '/report/2024-13')).status).to.equal(400);
    await api('DELETE', c.base, { token: c.admin.token });
    const saved = await context.db.collection('condominiums').findOne({ _id: new ObjectId(condo) });
    expect(saved.archived).to.be.instanceOf(Date);
    expect(await context.db.collection('agencyjournal').countDocuments({ condo: saved._id })).to.equal(2);
  });

  it('rejects a different user, invalid dates, double use and partial batches', async () => {
    expect((await call(undefined, '', c.associate.token)).status).to.equal(401);
    const data = { mandate, date: '2024-02-29', amount: 101, charges: 0, label: 'Bank' };
    const action = { kind: 'receipt', data };
    expect((await call([action, action])).status).to.be.within(400, 499);
    expect((await call()).data.movements).to.eql([]);
    expect((await call([{ kind: 'receipt', data: { ...data, date: '2024-02-30' } }])).status).to.be.within(400, 499);
    await post('receipt', data);
    const original = (await call()).data.movements[0]._id;
    await post('reverse', { mandate, original, label: 'Correction', date: data.date });
    expect((await call()).data.rows.find(r => r.kind === 'mandate').balance.bank).to.equal(0);
  });
});
