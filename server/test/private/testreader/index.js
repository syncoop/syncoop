/** Private module of the tests: another reader of invoices. */
export default ({ createHttp, refuse, getSettings }) => {
  const service = { id: 'testreader', domains: ({ url }) => [new URL(url || 'https://reader.test').hostname] };
  const { request } = createHttp(service);
  return {
    ...service,
    kind: 'invoice',
    name: 'Test reader',
    company: 'Test',
    description: { en: 'Our reader', fr: 'Notre lecteur' },
    data: ['invoice'],
    settings: [{ key: 'url', type: 'url' }, { key: 'token', secret: true, boundTo: 'url', label: { en: 'Token', fr: 'Jeton' } }],
    async checkSettings({ url, token }) {
      // The settings are not saved yet: this address is not known
      if (token === 'wrong') {
        throw refuse('unknown token for ' + url);
      }
    },
    async read(document, own, settings) {
      const response = await request(settings.url, { method: 'POST', headers: { Authorization: getSettings(service.id).token }, body: document.content });
      return { source: 'external', fields: { ...await response.json(), missing: [] } };
    }
  };
};
