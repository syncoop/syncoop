import { createSCI, YEAR } from '../sci.js';
import { expect } from 'chai';
import { api, createCondominium, createUser } from '../helpers.js';

describe('Document catalogue', () => {
  let home, owner;
  const post = ({ kind, ...body }, action = 'preview', token = home.admin.token) => api('POST', home.base + '/generators/' + kind + '/' + action, { body, token });
  before(async () => {
    home = await createCondominium();
    owner = await createUser();
    await api('POST', home.base + '/estate/' + home.estates[0]._id + '/owner', { token: home.admin.token, body: { type: 'user', user: { email: owner.email } } });
  });
  it('discovers active module generators and rechecks them on submit', async () => {
    const { modules } = await import('../../modules/index.js');
    const { checkModule } = await import('../../modules/contracts.js');
    let active = true;
    const entry = {
      id: 'report', category: 'energy', icon: 'mdi-flash',
      title: { en: 'Report', fr: 'Rapport' }, inputs: ['year'],
      capabilities: { preview: true, archive: true, share: false },
      available: ({ condo }) => String(condo._id) === home.base.split('/').pop(),
      generate: async (ctx, { year }) => ({ name: String(year), content: Buffer.from('%PDF-1.4') })
    };
    const provider = {
      id: 'testgenerator', name: 'Example', kind: 'email', data: [], domains: ['example.org'],
      isDefault: () => active, documentGenerators: [entry]
    };
    expect(() => checkModule({ ...provider, documentGenerators: [entry, entry] })).to.throw('documentGenerators');
    expect(() => checkModule({ ...provider, documentGenerators: [{ ...entry, inputs: ['period'] }] })).to.throw('documentGenerators');
    expect(() => checkModule({ ...provider, documentGenerators: [{ ...entry, inputs: ['script'] }] })).to.throw('documentGenerators');
    modules.push(checkModule(provider));
    try {
      const list = async () => (await api('GET', home.base + '/generators', { token: home.admin.token })).data;
      const kind = 'testgenerator:report';
      const found = (await list()).find(g => g.id === kind);
      expect(found.inputs).to.deep.equal(['year']);
      expect(found).not.to.have.property('generate');
      expect((await post({ kind })).status).to.equal(400);
      expect((await post({ kind, year: YEAR, share: true }, 'document')).status).to.equal(400);
      expect((await post({ kind, year: YEAR })).status).to.equal(200);
      expect((await post({ kind, year: YEAR, extra: true })).status).to.equal(400);
      const saved = await post({ kind, year: YEAR }, 'document');
      expect(saved.status).to.equal(200);
      expect((await api('GET', home.base + '/document/' + saved.data.document, { token: owner.token })).status).to.equal(404);
      active = false;
      expect((await post({ kind, year: YEAR }, 'document')).status).to.equal(400);
      expect((await list()).some(g => g.id === kind)).to.equal(false);
    } finally {
      modules.splice(modules.indexOf(provider), 1);
    }
  });
  it('limits generation to writers and applicable documents', async () => {
    expect((await post({ kind: 'logbook' }, 'preview', owner.token)).status).to.equal(401);
    for (const body of [{ kind: 'unknown' }, { kind: 'ledger' }, { kind: 'taxsummary', year: 2026 }, { kind: 'cashbook', exercise: home.estates[0]._id }, { kind: 'balance', exercise: home.estates[0]._id, share: true }]) {
      expect((await post(body, 'document')).status).to.equal(400);
    }
  });
  it('previews a personalised letter without creating a document', async () => {
    const token = home.admin.token;
    const url = home.base + '/letters';
    const { people } = (await api('GET', url, { token })).data;
    const body = { people: [people[0].key], subject: 'Hello', text: 'Dear {name}' };
    const list = async () => {
      const result = await api('GET', home.base + '/document', { token });
      expect(result.status).to.equal(200);
      return result.data;
    };
    const before = await list();
    expect((await api('POST', home.base + '/generators/letters/preview', { token, body })).status).to.equal(200);
    expect(await list()).to.deep.equal(before);
  });
  it('checks rent payments and keeps previews separate from issuance', async () => {
    const s = await createSCI();
    const lease = (await s.f('POST', '/lease', {
      property: s.property._id, kind: 'empty', tenants: [{ firstname: 'Tina', lastname: 'Tenant' }],
      startdate: YEAR + '-01-01', rent: 500, charges: 40, deposit: 0
    })).data;
    await s.operate('rent', 540, { lease: lease._id });
    const calls = async () => (await s.f('GET', '/lease/' + lease._id)).data.calls;
    const [paid, unpaid] = await calls();
    const options = async path => (await api('GET', s.base + '/generators/' + path, { token: s.admin.token })).data;
    expect((await options('receipt/options/lease')).map(row => row.value)).to.include(lease._id);
    expect((await options('receipt/options/period?lease=' + lease._id)).map(row => row.value)).to.deep.equal([paid._id]);
    expect(await options('revision/options/lease')).to.deep.equal([]);
    const preview = ({ kind, ...body }) => api('POST', s.base + '/generators/' + kind + '/preview', { token: s.admin.token, body });
    expect((await preview({ kind: 'receipt', lease: lease._id, period: unpaid._id })).status).to.equal(404);
    expect((await post({ kind: 'receipt', lease: lease._id, period: paid._id })).status).to.equal(400);
    const { default: container } = await import('../../container.js');
    const documents = container.get('document');
    const print = documents.printPage;
    const printed = [];
    documents.printPage = async (kind, parameters) => {
      printed.push({ kind, parameters });
      return Buffer.from('%PDF');
    };
    try {
      expect((await preview({ kind: 'receipt', lease: lease._id, period: paid._id })).status).to.equal(200);
      expect(printed[0].parameters.callid.toString()).to.equal(paid._id);
      expect((await calls())[0].receipt).to.equal(undefined);
      const exercise = (await api('GET', s.base + '/accounting/exercises', { token: s.admin.token })).data[0]._id;
      for (const kind of ['ledger', 'balance', 'statements']) {
        expect((await preview({ kind, exercise })).status).to.equal(200);
        expect((await post({ kind, exercise })).status).to.equal(404);
      }
      expect((await preview({ kind: 'taxsummary', year: YEAR })).status).to.equal(200);
      expect(printed.map(row => row.kind)).to.deep.equal(['receipt', 'ledger', 'balance', 'statements', 'taxsummary']);
    } finally {
      documents.printPage = print;
    }
  });
  for (const kind of ['logbook', 'worksplan']) {
    it('previews and archives a private ' + kind, async () => {
      expect((await post({ kind })).status).to.equal(200);
      const saved = await post({ kind }, 'document');
      expect(saved.status).to.equal(200);
      expect(saved.data.document).to.be.a('string');
      expect((await api('GET', home.base + '/document/' + saved.data.document, { token: owner.token })).status).to.equal(404);
    });
  }
});
