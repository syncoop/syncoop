import { createHttp, refuse } from '../http.js';

/** Brevo, text messages: https://developers.brevo.com/docs/transactional-sms-endpoints */
const API = 'https://api.brevo.com/v3';
const service = { id: 'brevo', domains: ['api.brevo.com'] };
const { request } = createHttp(service);

async function call({ key }, method, path, body = undefined) {
  const response = await request(API + path, { method, headers: { 'api-key': key, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw refuse(answer.message || answer.code || response.status);
  }
  return answer;
}

export default {
  ...service,
  kind: 'sms',
  data: ['phone', 'message'],
  name: 'Brevo',
  website: 'https://www.brevo.com',
  fields: [{ key: 'key', secret: true }, { key: 'sender', max: 15 }],
  isTest: () => false,
  checkFields({ sender }) {
    if (!/^([A-Za-z0-9]{1,11}|\d{12,15})$/.test(sender)) {
      throw refuse('sender: 11 letters or digits at most');
    }
  },
  async check(credentials) {
    await call(credentials, 'GET', '/account');
  },
  async send(credentials, { mobile, text }) {
    const { messageId } = await call(credentials, 'POST', '/transactionalSMS/send', { sender: credentials.sender, recipient: mobile.slice(1), content: text, type: 'transactional' });
    return { reference: String(messageId) };
  }
};
