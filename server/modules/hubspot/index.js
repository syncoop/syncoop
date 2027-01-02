import { crm, token } from '../crm.js';

export default crm('hubspot', 'HubSpot', 'api.hubapi.com', [token],
  ({ token }) => ({ base: 'https://api.hubapi.com/crm/v3/objects/contacts', headers: { Authorization: 'Bearer ' + token } }),
  async (call, email) => (await call('/search', {
    filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: email }] }], limit: 1
  })).results,
  async (call, { label, email, phone }) => (await call('', { properties: { lastname: label, email, phone } })).id);
