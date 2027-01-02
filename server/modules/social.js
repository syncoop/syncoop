import { createHttp, refuse } from './http.js';

export function network(id, name, host, limit) {
  const domains = [host];
  const http = createHttp({ id, domains });
  const base = host === 'api.linkedin.com' ? 'https://api.linkedin.com/rest/' : 'https://graph.facebook.com/v25.0/';
  const fields = [{ key: 'account' }, { key: 'token', boundTo: 'account', max: 4096, secret: true },
    { key: 'template', optional: true, max: 700 }];
  async function request({ account, token }, path, data, method = data ? 'POST' : 'GET') {
    if (!/^[0-9]{1,32}$/.test(account) || !token) throw refuse('Invalid social account');
    const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    if (id === 'linkedin') Object.assign(headers, { 'LinkedIn-Version': '202608', 'X-Restli-Protocol-Version': '2.0.0' });
    const response = await http.request(base + path, { headers, max: 512000, timeout: 20000,
      method, ...(data && { body: JSON.stringify(data) }) });
    if (!response.ok) throw refuse(response.status);
    if (method === 'DELETE' && response.status === 204) return { success: true };
    if (id === 'linkedin' && path === 'posts' && data) return { id: response.headers.get('x-restli-id') };
    const result = await response.json();
    if (result.error) throw refuse('Social request rejected');
    return result;
  }
  return {
    settings: [{ key: 'client', optional: true }, { key: 'secret', optional: true, secret: true, boundTo: 'client' }],
    id, name, domains, fields, limit, request, kind: 'listingfeed', social: true, data: ['socialAccount', 'postText'],
    isDefault: () => false, isTest: () => false,
    async check(credentials) {
      const account = credentials.account;
      const path = id === 'linkedin' ? 'organizations/' + account : (id === 'facebook' ? 'me' : account) + '?fields=id';
      if (String((await request(credentials, path)).id) !== account) throw refuse('Unexpected account');
    }
  };
}
