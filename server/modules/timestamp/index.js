import { createHttp } from '../http.js';
import { getSettings } from '../settings.js';

const getDomains = ({ url }) => (URL.canParse(url) ? [new URL(url).hostname] : []);
// These authorities often have no encrypted address: their answer is signed, and only a hash is sent
const { request } = createHttp({ id: 'timestamp', domains: getDomains, operator: true, plain: true });

/** Time stamping authority chosen by the operator (RFC 3161), for the proofs of the letters. */
export default {
  id: 'timestamp',
  kind: 'timestamp',
  name: 'RFC 3161',
  data: ['hash'],
  domains: getDomains,
  settings: [{ key: 'url', type: 'url' }],
  isDefault: ({ seal }) => !!seal.timestampUrl,
  fromServer: ({ seal }) => ({ url: seal.timestampUrl }),
  /** Takes and returns a message of the standard. */
  async stamp(query) {
    const response = await request(getSettings('timestamp').url, { method: 'POST', headers: { 'Content-Type': 'application/timestamp-query' }, body: query, timeout: 20000 });
    if (!response.ok) {
      throw new Error('The time stamping authority answered ' + response.status + '.');
    }
    return response.arrayBuffer();
  }
};
