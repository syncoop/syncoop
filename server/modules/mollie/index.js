import { createHttp, refuse } from '../http.js';

const service = { id: 'mollie', domains: ['mollie.com'] };
const { request } = createHttp(service);

/** Mollie, the page of the payment is on their side: https://docs.mollie.com/reference/create-payment */
const API = 'https://api.mollie.com/v2';
const STATES = { open: 'created', pending: 'pending', authorized: 'pending', paid: 'paid', canceled: 'canceled', expired: 'expired', failed: 'failed' };

async function call({ key }, method, path, body = undefined, headers = {}) {
  const response = await request(API + path, { method, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...headers }, ...(body && { body: JSON.stringify(body) }) });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw refuse(answer.detail || response.status);
  }
  return answer;
}

/** Its key does not give the fees: they are only known with the transfer to the bank. */
export const readPayment = ({ status, metadata, amount, paidAt, method, amountRefunded, amountChargedBack }) => ({
  state: STATES[status], id: metadata?.syncoop, amount: Number(amount.value), currency: amount.currency,
  ...(status === 'paid' && { date: new Date(paidAt), method, refunded: Math.round((Number(amountRefunded?.value || 0) + Number(amountChargedBack?.value || 0)) * 100) / 100 })
});

export default {
  ...service,
  kind: 'payment',
  data: ['payment'],
  name: 'Mollie',
  website: 'https://www.mollie.com/fr',
  fields: [{ key: 'key', secret: true }],
  isTest: ({ key }) => key.startsWith('test_'),
  checkFields({ key }) {
    if (!/^(test|live)_/.test(key)) {
      throw refuse('test_... / live_...');
    }
  },
  async check(credentials) {
    await call(credentials, 'GET', '/methods');
  },
  async create(credentials, { id, amount, label, returnUrl, cancelUrl, language }) {
    const payment = await call(credentials, 'POST', '/payments', {
      amount: { currency: 'EUR', value: amount.toFixed(2) }, description: label, redirectUrl: returnUrl, cancelUrl, locale: language === 'fr' ? 'fr_FR' : 'en_GB', metadata: { syncoop: id }
    }, { 'Idempotency-Key': id });
    return { reference: payment.id, url: payment._links?.checkout?.href };
  },
  getStatus: async (credentials, reference) => readPayment(await call(credentials, 'GET', '/payments/' + encodeURIComponent(reference)))
};
