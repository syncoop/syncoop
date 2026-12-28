import { expect } from 'chai';
import { api, createCondominium, createUser } from '../helpers.js';
import { context } from '../setup.js';

describe('Cecurity document tools', () => {
  let c, token, modules, reader, original, url, signed, calls;
  const portal = 'https://vault.cecurity.com/cecurvue/';
  const account = () => '/hoa/' + c.hoa._id + '/pdfsign';
  const tools = (user = token) => api('GET', c.base + '/document/tools', { token: user });
  const sign = (user = token, test = true) => api('POST', url + '/pdfsign/cecurity', { token: user, body: { test } });
  before(async () => {
    c = await createCondominium();
    token = c.admin.token;
    reader = await createUser();
    await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token, body: { type: 'user', user: { email: reader.email } } });
    modules = (await import('../../container.js')).default.get('module');
    const body = new FormData();
    body.set('name', 'Contract');
    body.set('category', 'contracts');
    body.set('file', new Blob(['%PDF-original'], { type: 'application/pdf' }), 'contract.pdf');
    url = c.base + '/document/' + (await api('POST', c.base + '/document/upload', { token, body })).data._id;
    calls = [];
    original = globalThis.fetch;
    globalThis.fetch = async (target, options) => {
      if (String(target).startsWith(context.baseUrl)) return original(target, options);
      calls.push({ target, ...options });
      if (target.endsWith('/authenticate')) return Response.json({ token: 'sandbox-token' });
      return new Response(signed ?? '%PDF-signed');
    };
  });
  after(async () => {
    globalThis.fetch = original;
    await context.db.collection('modules').deleteOne({ _id: 'cecurity' });
  });

  it('only exposes an approved portal after activation', async () => {
    const catalogue = (await modules.getAll()).filter(item => item.id === 'cecurity');
    expect(catalogue).to.have.length(1);
    expect(catalogue[0].categories).to.eql(['pdfsign', 'vault']);
    expect(catalogue[0].kind).to.equal('pdfsign');
    expect((await tools()).data).to.eql([]);
    let code;
    try {
      await modules.saveSettings('cecurity', { portal: 'https://vault.cecurity.com.example.org/' });
    } catch (error) {
      code = error.code;
    }
    expect(code).to.equal('module_field');
    await modules.saveSettings('cecurity', { portal });
    await modules.setActive('cecurity', true);
    expect((await tools()).data[0]).to.include({ portal, sign: false });
    expect(calls).to.have.length(0);
  });

  it('keeps secrets private and limits signing to managers and the selected environment', async () => {
    const saved = await api('PUT', account() + '/cecurity', { token, body: { login: 'example', password: 'secret', test: true } });
    expect(saved.status).to.equal(200);
    expect((await api('GET', account(), { token })).data[0].values).to.eql({ login: 'example' });
    expect((await tools()).data[0]).to.include({ sign: true, test: true });
    expect((await tools(reader.token)).data[0]).to.include({ sign: false });
    expect((await sign(reader.token)).status).not.to.equal(200);
    expect((await sign(token, false)).status).to.equal(404);
    expect(calls).to.have.length(1);
    expect((await sign()).data).to.equal('%PDF-signed');
    expect((await api('GET', url + '/download', { token })).data).to.equal('%PDF-original');
    expect(calls.map(call => call.target)).to.eql(['accounts/authenticate', 'accounts/authenticate', 'signing/pdf'].map(path => 'https://appsandbox.cecurity.com/services.api/services/' + path));
    expect(calls[2].headers.Authorization).to.equal('Bearer sandbox-token');
    expect(await calls[2].body.get('pdfFile').text()).to.equal('%PDF-original');
    expect(calls[2].body.get('identifier')).to.be.a('string').and.not.empty;
  });

  it('rejects invalid provider output and stops when disabled', async () => {
    signed = '<html>error</html>';
    expect((await sign()).status).not.to.equal(200);
    await modules.setActive('cecurity', false);
    const count = calls.length;
    expect((await sign()).status).not.to.equal(200);
    expect(calls).to.have.length(count);
    expect((await tools()).data).to.eql([]);
  });
});
