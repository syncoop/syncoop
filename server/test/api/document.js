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

  it('Keeps tags and effective dates on the original file across edits', async () => {
    const body = upload('%PDF-1.4 test');
    body.append('tags', JSON.stringify(['condominium_rules', ' Projet ', 'projet']));
    body.append('effective', '2025-01-01');
    const created = await api('POST', c.base + '/document/upload', { token, body });
    const url = c.base + '/document/' + created.data._id;
    const edit = { name: 'Updated', category: 'misc' };
    await api('PUT', url, { token, body: edit });
    const saved = (await api('GET', url, { token })).data;
    expect(saved.name).to.equal(edit.name);
    expect(saved.tags).to.deep.equal(['condominium_rules', 'projet']);
    expect(saved.effective).to.equal('2025-01-01');
    for (const invalid of [{ tags: [123] }, { effective: '2025-02-29' }]) {
      expect((await api('PUT', url, { token, body: { ...edit, ...invalid } })).status).to.equal(400);
    }
    await api('PUT', url, { token, body: { ...edit, tags: [], effective: null } });
    const cleared = (await api('GET', url, { token })).data;
    expect(cleared.tags).to.deep.equal([]);
    expect(cleared.effective).to.equal(null);
    expect((await api('GET', url + '/download', { token })).data).to.equal('%PDF-1.4 test');
  });

  it('Recognises legacy rules and keeps future versions out of the current selection', async () => {
    const { versions, references } = await import('../../../client/src/utils/documentTags.js');
    const tag = 'condominium_rules';
    const legacy = { category: tag, created: '2020-01-01T10:00:00Z' };
    const current = { tags: [tag, 'Project'], created: '2024-12-01T10:00:00Z', effective: '2025-01-01' };
    const future = { ...current, effective: '2026-01-01' };
    const files = [legacy, current, future, { ...legacy, tags: [] }];
    expect(versions(files, tag, '2024-12-31').current).to.equal(legacy);
    const result = versions(files, tag, '2025-01-01');
    expect(result.current).to.equal(current);
    expect(result.files).to.deep.equal([future, current, legacy]);
    expect(references({ isSCI: true })).to.include('articles_of_association').and.not.include(tag);
    expect(references({ isSCI: true, isOwner: true })).to.deep.equal([]);
  });

  it('Should refuse other file types', async () => {
    const res = await api('POST', c.base + '/document/upload', { token, body: upload('Some text') });
    expect(res.status).to.equal(422);
  });
});
