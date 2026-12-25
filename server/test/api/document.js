import { expect } from 'chai';
import { api, createCondominium } from '../helpers.js';

function upload(content) {
  const body = new FormData();
  body.append('name', 'Rules');
  body.append('category', 'condominium_rules');
  body.append('file', new Blob([content], { type: 'application/pdf' }), 'rules.pdf');
  return body;
}

describe('Document API', () => {
  let c;
  let token;
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
  });

  it('Should upload, download and remove a document', async () => {
    const created = await api('POST', c.base + '/document/upload', { token, body: upload('%PDF-1.4 test') });
    expect(created.status).to.equal(200);
    const url = c.base + '/document/' + created.data._id;
    const download = await api('GET', url + '/download', { token });
    expect(download.headers.get('content-type')).to.contain('application/pdf');
    expect(download.data).to.equal('%PDF-1.4 test');
    await api('DELETE', url, { token });
    expect((await api('GET', url, { token })).status).to.equal(404);
  });

  it('Should refuse other file types', async () => {
    const res = await api('POST', c.base + '/document/upload', { token, body: upload('Some text') });
    expect(res.status).to.equal(422);
  });
});
