import { clientCredentials } from '../oauthClient.js';
import { crm, host, tenant, refuse } from '../crm.js';

export default crm('salesforce', 'Salesforce', 'my.salesforce.com',
  [tenant, { key: 'client' }, { key: 'secret', secret: true, boundTo: 'domain' }],
  async ({ domain, client, secret }, json) => {
    const url = host(domain, 'my.salesforce.com');
    const auth = await json(url + '/services/oauth2/token', clientCredentials({ client, secret }));
    if (!auth.access_token) throw refuse('Missing access token');
    return { base: url + '/services/data/v62.0', headers: { Authorization: 'Bearer ' + auth.access_token } };
  },
  async (call, email) => {
    const literal = email.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
    return (await call('/query?q=' + encodeURIComponent("SELECT Id FROM Contact WHERE Email = '" + literal + "' LIMIT 1"))).records;
  },
  async (call, { label, email, phone }) => (await call('/sobjects/Contact', { LastName: label, Email: email, Phone: phone })).id);
