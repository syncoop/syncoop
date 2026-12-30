import { expect } from 'chai';
import { PDFDocument } from '@cantoo/pdf-lib';
import { ObjectId } from 'mongodb';
import { context } from '../setup.js';
import { api, createCondominium, createUser } from '../helpers.js';

describe('Resident posters', () => {
  let home;
  const hall = {
    title: 'Weekly information', kind: 'hall', format: 'A4', qr: 'portal', contact: 'Desk',
    schedule: ['Waste', 'Glass', 'Recycling', 'Cleaning'].map((label, i) => ({ label, days: [i, 6] })),
    message: 'Please close the door. <img src="https://invalid.invalid">'
  };
  const call = (path, body, method = 'POST', token = home.admin.token) =>
    api(method, home.base + '/posters' + path, { token, body });
  before(async () => { home = await createCondominium(); });

  it('Previews a single printable page without archiving it', async () => {
    const docs = context.db.collection('documents');
    const scope = { condo: new ObjectId(home.condo._id) };
    const count = await docs.countDocuments(scope);
    for (const [format, width] of [['A4', 595], ['A3', 842]]) {
      const response = await fetch(context.baseUrl + home.base + '/posters/preview', {
        method: 'POST', headers: { Authorization: 'Bearer ' + home.admin.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ poster: { ...hall, format } })
      });
      expect(response.status).to.equal(200);
      expect(response.headers.get('cache-control')).to.include('no-store');
      const pdf = await PDFDocument.load(await response.arrayBuffer());
      expect(pdf.getPageCount()).to.equal(1);
      expect(pdf.getPage(0).getWidth()).to.be.closeTo(width, 2);
    }
    expect(await docs.countDocuments(scope)).to.equal(count);
  });

  it('Saves defaults only for this entity and rejects malformed inputs', async () => {
    expect((await call('/hall', hall, 'PUT')).status).to.equal(200);
    expect((await call('', undefined, 'GET')).data.hall.schedule).to.deep.equal(hall.schedule);
    const other = await createCondominium();
    expect((await api('GET', other.base + '/posters', { token: other.admin.token })).data.hall).to.equal(undefined);
    for (const changes of [{ kind: 'free' }, { format: 'A2' }, { schedule: [{ label: 'Test', days: [8] }] }, { qr: 'email', email: 'invalid' }]) {
      expect((await call('/preview', { poster: { ...hall, ...changes } })).status).to.equal(400);
    }
  });

  it('Rejects an overflowing poster rather than splitting it across sheets', async () => {
    const result = await call('/preview', { poster: { ...hall, message: 'Long line\n'.repeat(70) } });
    expect(result.data.code).to.equal('poster_length');
  });

  it('Requires management permissions and explicit sharing', async () => {
    const user = await createUser();
    await api('POST', home.base + '/estate/' + home.estates[0]._id + '/owner', { token: home.admin.token, body: { type: 'user', user: { email: user.email } } });
    expect((await call('/hall', hall, 'PUT', user.token)).status).to.equal(401);
    expect((await call('/preview', { poster: hall }, 'POST', user.token)).status).to.equal(401);
    expect((await call('/document', { poster: hall }, 'POST', user.token)).status).to.equal(401);
    const poster = { kind: 'meeting', title: 'Meeting', format: 'A4', when: 'Friday 7pm', qr: 'email', email: 'hello@example.com' };
    for (const share of [false, true]) {
      const { status, data } = await call('/document', { poster, share });
      expect(status).to.equal(200);
      const doc = await context.db.collection('documents').findOne({ _id: new ObjectId(data.document) });
      expect(doc.forusers).to.deep.equal(share ? undefined : []);
      expect(doc.filetype).to.equal('pdf');
      const read = await api('GET', home.base + '/document/' + data.document, { token: user.token });
      expect(read.status).to.equal(share ? 200 : 404);
    }
  });
});
