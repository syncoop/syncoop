import { createHash } from 'node:crypto';
import { createHttp, refuse } from '../http.js';

/** OVHcloud, text messages: https://docs.ovhcloud.com/fr/guides/web-cloud/messaging/sms/api-sms-cookbook */
const API = 'https://eu.api.ovh.com/1.0';
const service = { id: 'ovhsms', domains: ['eu.api.ovh.com'] };
const { request } = createHttp(service);

async function read(response) {
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw refuse(answer.message || response.status);
  }
  return answer;
}

/** Each call is signed with the time of the service, as the clock of this server can be wrong. */
async function call({ application, secret, consumer }, method, path, values = undefined) {
  const url = API + path;
  const body = values ? JSON.stringify(values) : '';
  const time = await read(await request(API + '/auth/time'));
  const signature = '$1$' + createHash('sha1').update([secret, consumer, method, url, body, time].join('+')).digest('hex');
  return read(await request(url, {
    method, headers: { 'X-Ovh-Application': application, 'X-Ovh-Consumer': consumer, 'X-Ovh-Timestamp': String(time), 'X-Ovh-Signature': signature, ...(values && { 'Content-Type': 'application/json' }) }, ...(values && { body })
  }));
}

const getPath = ({ account }) => '/sms/' + encodeURIComponent(account);

export default {
  ...service,
  kind: 'sms',
  data: ['phone', 'message'],
  name: 'OVHcloud',
  website: 'https://www.ovhcloud.com/fr/sms/',
  fields: [{ key: 'application' }, { key: 'secret', secret: true }, { key: 'consumer', secret: true }, { key: 'account' }, { key: 'sender', optional: true, max: 20 }],
  isTest: () => false,
  async check(credentials) {
    await call(credentials, 'GET', getPath(credentials));
    if (credentials.sender) {
      const { status } = await call(credentials, 'GET', getPath(credentials) + '/senders/' + encodeURIComponent(credentials.sender));
      if (status !== 'enable') {
        throw refuse('sender: ' + status);
      }
    }
  },
  async send(credentials, { mobile, text }) {
    // Without a name accepted by the service, it uses a short number, to which one can answer
    const { ids = [], validReceivers = [] } = await call(credentials, 'POST', getPath(credentials) + '/jobs', {
      message: text, receivers: [mobile], charset: 'UTF-8', priority: 'high', noStopClause: true, ...(credentials.sender ? { sender: credentials.sender } : { senderForResponse: true })
    });
    if (validReceivers.length === 0) {
      throw refuse('the number is not accepted');
    }
    return { reference: String(ids[0]) };
  }
};
