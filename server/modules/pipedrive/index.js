import { crm, host, tenant, token } from '../crm.js';

export default crm('pipedrive', 'Pipedrive', 'pipedrive.com', [tenant, { ...token, boundTo: 'domain' }],
  ({ domain, token }) => ({ base: host(domain, 'pipedrive.com') + '/api/v2/persons', headers: { 'x-api-token': token } }),
  async (call, email) => (await call('/search?fields=email&exact_match=true&limit=1&term=' + encodeURIComponent(email))).data?.items,
  async (call, { label, email, phone }) => (await call('', {
    name: label, emails: [{ value: email, primary: true }], ...(phone && { phones: [{ value: phone, primary: true }] })
  })).data?.id);
