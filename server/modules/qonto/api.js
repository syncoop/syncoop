import { createHttp, refuse } from '../http.js';

/**
 * Qonto, a bank account which is also a registered platform for the electronic invoices: https://docs.qonto.com. The customer gives the key of their own
 * account. Both modules use this file.
 */
const API = 'https://thirdparty.qonto.com';
export const PAGE = 100;
export const PAGES = 100; // The service gives 10,000 items at most
const REFUSED = [401, 403];
export const DOMAINS = ['qonto.com', 'amazonaws.com']; // The files are at Amazon
export const FIELDS = [{ key: 'login' }, { key: 'key', secret: true }];

export function createClient(id) {
  const { request, download } = createHttp({ id, domains: DOMAINS });

  /** The errors have the `status` of the answer. */
  async function call({ login, key }, method, path, body = undefined) {
    const isForm = body instanceof FormData;
    const response = await request(API + '/v2' + path, {
      method, headers: { Authorization: login + ':' + key, Accept: 'application/json', ...(body && !isForm && { 'Content-Type': 'application/json' }) }, ...(body && { body: isForm ? body : JSON.stringify(body) })
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) {
      const reasons = [answer.errors, answer.message].flat().filter(Boolean).map((error) => (typeof error === 'string' ? error : error.detail || error.message || error.code));
      throw refuse(reasons.filter(Boolean).join(' - ') || response.status, { status: response.status });
    }
    return answer;
  }

  /** All the pages of a list. */
  async function readAll(credentials, path, query, key) {
    const list = [];
    for (let page = 1; page <= PAGES; ++page) {
      const answer = await call(credentials, 'GET', path + '?' + new URLSearchParams([...query, ['page', page], ['per_page', PAGE]]));
      list.push(...(answer[key] || []));
      if (!answer.meta?.next_page) {
        break;
      }
    }
    return list;
  }

  return { call, download, readAll, getOrganisation: async (credentials) => (await call(credentials, 'GET', '/organization')).organization };
}

export const isRefused = ({ status }) => REFUSED.includes(status);

/** The key is the one of this company, when both numbers are known. */
export function checkCompany({ legal_number: number }, siren) {
  const known = String(number ?? '').replace(/\s/g, '');
  if (siren && /^\d{9}/.test(known) && !known.startsWith(siren)) {
    throw refuse('SIREN ' + known.slice(0, 9));
  }
}
