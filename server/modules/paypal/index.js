import { createHttp, refuse } from '../http.js';

const service = { id: 'paypal', domains: ['paypal.com'] };
const { request } = createHttp(service);

/** PayPal, the page of the payment is on their side: https://developer.paypal.com/docs/api/orders/v2/ */
const getApi = ({ test }) => (test ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com');
const WAITING_HOURS = 6; // Approved or not, an order does not live longer

async function getToken(credentials) {
  const response = await request(getApi(credentials) + '/v1/oauth2/token', {
    method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(credentials.client + ':' + credentials.secret).toString('base64') }, body: new URLSearchParams({ grant_type: 'client_credentials' })
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || !answer.access_token) {
    throw refuse(answer.error_description || response.status);
  }
  return answer.access_token;
}

async function call(credentials, method, path, body = undefined, headers = {}) {
  const token = await getToken(credentials);
  const response = await request(getApi(credentials) + path, {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Prefer: 'return=representation', ...headers }, ...(body && { body: JSON.stringify(body) })
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    const issue = answer.details?.[0]?.issue || answer.name;
    throw Object.assign(refuse(answer.details?.[0]?.description || answer.message || response.status), { issue, http: response.status });
  }
  return answer;
}

export function readOrder({ status, purchase_units: [unit], create_time: created }, now = Date.now()) {
  const { captures: [capture] = [], refunds = [] } = unit.payments || {};
  const common = { id: unit.custom_id || capture?.custom_id, amount: Number((capture?.amount || unit.amount).value), currency: (capture?.amount || unit.amount).currency_code };
  if (!capture) {
    const late = created && now - new Date(created) > WAITING_HOURS * 3600000;
    return { ...common, state: status === 'VOIDED' ? 'canceled' : (late ? 'expired' : 'created') };
  }
  const state = { COMPLETED: 'paid', PARTIALLY_REFUNDED: 'paid', REFUNDED: 'paid', PENDING: 'pending' }[capture.status] || 'failed';
  if (state !== 'paid') {
    return { ...common, state };
  }
  const total = (list, read) => Math.round(list.reduce((sum, item) => sum + Number(read(item)?.value || 0), 0) * 100) / 100;
  const done = refunds.filter((refund) => refund.status === 'COMPLETED');
  const fee = capture.seller_receivable_breakdown?.paypal_fee;
  return {
    ...common, state, date: new Date(capture.create_time), method: 'paypal', refunded: capture.status === 'REFUNDED' ? common.amount : total(done, ({ amount }) => amount),
    // A part of the fees can be given back with a refund
    ...(fee?.currency_code === 'EUR' && { fee: Math.max(0, Math.round((Number(fee.value) - total(done, (refund) => refund.seller_payable_breakdown?.paypal_fee)) * 100) / 100) })
  };
}

export default {
  ...service,
  kind: 'payment',
  data: ['payment'],
  name: 'PayPal',
  website: 'https://www.paypal.com/fr/business',
  fields: [{ key: 'client' }, { key: 'secret', secret: true }],
  async check(credentials) {
    await getToken(credentials);
  },
  async create(credentials, { id, amount, label, name, returnUrl, cancelUrl, language, recurring, months }) {
    const price = { currency_code: 'EUR', value: amount.toFixed(2) };
    const plan = {
      name: label.slice(0, 127),
      billing_cycles: [{ tenure_type: 'REGULAR', pricing_scheme: { price, pricing_model: 'FIXED' },
        frequency: { interval_unit: 'MONTH', interval_count: months }, total_cycles: 0, sequence: 1 }]
    };
    const order = await call(credentials, 'POST', '/v2/checkout/orders', {
      intent: 'CAPTURE', purchase_units: [{ custom_id: id, description: label.slice(0, 127), amount: { ...price, ...(recurring && { breakdown: { item_total: price } }) },
        ...(recurring && { items: [{ name: plan.name, unit_amount: price, quantity: '1', billing_plan: plan }] }) }],
      payment_source: { paypal: {
        ...(recurring && { attributes: { vault: { store_in_vault: 'ON_SUCCESS', usage_type: 'MERCHANT', usage_pattern: 'SUBSCRIPTION_PREPAID' } } }),
        experience_context: { brand_name: name.slice(0, 127), locale: language === 'fr' ? 'fr-FR' : 'en-GB', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW', return_url: returnUrl, cancel_url: cancelUrl } } }
    }, { 'PayPal-Request-Id': id });
    return { reference: order.id, url: order.links?.find(({ rel }) => rel === 'payer-action' || rel === 'approve')?.href };
  },
  async prepareRenewal(credentials, original, payment) {
    const first = await call(credentials, 'GET', '/v2/checkout/orders/' + encodeURIComponent(original.reference));
    const vault = first.payment_source?.paypal?.attributes?.vault;
    if (first.status !== 'COMPLETED' || first.purchase_units?.[0]?.custom_id !== String(original._id) ||
        vault?.status !== 'VAULTED' || !vault.id) throw refuse('Missing PayPal agreement');
    return async () => {
      const id = String(payment._id);
      const order = await call(credentials, 'POST', '/v2/checkout/orders', {
        intent: 'CAPTURE', purchase_units: [{ custom_id: id, description: payment.label.slice(0, 127),
          amount: { currency_code: 'EUR', value: payment.amount.toFixed(2) } }],
        payment_source: { paypal: { vault_id: vault.id, stored_credential: {
          payment_initiator: 'MERCHANT', payment_type: 'RECURRING', usage: 'SUBSEQUENT', usage_pattern: 'SUBSCRIPTION_PREPAID'
        } } }
      }, { 'PayPal-Request-Id': id });
      return order.id;
    };
  },
  /** The payer only approves the order: it has to be captured, even when they closed the page. */
  async getStatus(credentials, reference, id) {
    const path = '/v2/checkout/orders/' + encodeURIComponent(reference);
    try {
      const order = await call(credentials, 'GET', path);
      if (order.status !== 'APPROVED') {
        return readOrder(order);
      }
    } catch (error) {
      if (error.http === 404) {
        return { state: 'expired', id };
      }
      throw error;
    }
    try {
      await call(credentials, 'POST', path + '/capture', {}, { 'PayPal-Request-Id': 'capture-' + id });
    } catch (error) {
      if (error.http === 422 && error.issue !== 'ORDER_ALREADY_CAPTURED') {
        return { state: 'failed', id, reason: error.details.reason };
      }
      if (error.http !== 422) {
        throw error;
      }
    }
    return readOrder(await call(credentials, 'GET', path));
  }
};
