import { createHttp, refuse } from '../http.js';

const service = { id: 'stripe', domains: ['stripe.com'] };
const { request } = createHttp(service);

/** Stripe Checkout, the page of the payment is on their side: https://docs.stripe.com/api/checkout/sessions */
const API = 'https://api.stripe.com/v1';
const VERSION = '2026-09-30.endive';
const EXPAND = 'payment_intent.latest_charge.balance_transaction';
const HOUR = 3600;

/** The API expects nested form fields: a[b][0]=c. */
export function toForm(values, prefix = '', form = new URLSearchParams()) {
  for (const [key, value] of Object.entries(values)) {
    const name = prefix ? prefix + '[' + key + ']' : key;
    if (value !== null && typeof value === 'object') {
      toForm(value, name, form);
    } else if (value !== undefined) {
      form.append(name, String(value));
    }
  }
  return form;
}

async function call({ key }, method, path, values = undefined, headers = {}) {
  const query = values && toForm(values);
  const response = await request(API + path + (query && method === 'GET' ? '?' + query : ''), {
    method, headers: { Authorization: 'Bearer ' + key, 'Stripe-Version': VERSION, ...headers }, ...(query && method !== 'GET' && { body: query })
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw refuse(answer.error?.message || response.status);
  }
  return answer;
}

const toAmount = (cents) => Math.round(cents) / 100;

export function readSession(session, disputes = []) {
  const intent = typeof session.payment_intent === 'object' ? session.payment_intent : undefined;
  const charge = typeof intent?.latest_charge === 'object' ? intent.latest_charge : undefined;
  const balance = typeof charge?.balance_transaction === 'object' ? charge.balance_transaction : undefined;
  // A dispute takes the money back, then gives it again when it is won
  const moves = disputes.flatMap(({ balance_transactions: list }) => list || []);
  const lost = -moves.reduce((sum, { amount }) => sum + amount, 0);
  let state = { open: 'created', expired: 'expired' }[session.status];
  if (session.payment_status === 'paid') {
    state = 'paid';
  } else if (session.status === 'complete') {
    // Some means of payment, such as a direct debit, take days
    state = ['requires_payment_method', 'canceled'].includes(intent?.status) ? 'failed' : 'pending';
  }
  return {
    state, id: session.client_reference_id, amount: toAmount(session.amount_total), currency: String(session.currency).toUpperCase(),
    ...(state === 'paid' && {
      date: new Date((charge?.created || session.created) * 1000), method: charge?.payment_method_details?.type, refunded: toAmount((charge?.amount_refunded || 0) + Math.max(0, lost)),
      ...(balance?.currency === 'eur' && { fee: toAmount(balance.fee + moves.reduce((sum, { fee }) => sum + (fee || 0), 0)) })
    })
  };
}

export default {
  ...service,
  kind: 'payment',
  data: ['payment'],
  name: 'Stripe',
  website: 'https://stripe.com/fr',
  fields: [{ key: 'key', secret: true }],
  isTest: ({ key }) => /^(sk|rk)_test_/.test(key),
  checkFields({ key }) {
    if (!/^(sk|rk)_(test|live)_/.test(key)) {
      throw refuse('sk_... / rk_...');
    }
  },
  async check(credentials) {
    await call(credentials, 'GET', '/checkout/sessions', { limit: 1 });
  },
  async create(credentials, { id, amount, label, email, returnUrl, cancelUrl, language, recurring }) {
    const session = await call(credentials, 'POST', '/checkout/sessions', {
      mode: 'payment', ...(recurring && { customer_creation: 'always', payment_method_types: credentials.sepa ? ['card', 'sepa_debit'] : ['card'] }), client_reference_id: id, success_url: returnUrl, cancel_url: cancelUrl, locale: language, customer_email: email, expires_at: Math.floor(Date.now() / 1000) + HOUR,
      line_items: { 0: { quantity: 1, price_data: { currency: 'eur', unit_amount: Math.round(amount * 100), product_data: { name: label } } } },
      payment_intent_data: { ...(recurring && { setup_future_usage: 'off_session' }), description: label, metadata: { syncoop: id } }, metadata: { syncoop: id }
    }, { 'Idempotency-Key': id });
    return { reference: session.id, url: session.url };
  },
  async prepareRenewal(credentials, original, payment) {
    const session = await call(credentials, 'GET', '/checkout/sessions/' + encodeURIComponent(original.reference), { expand: ['payment_intent.payment_method'] });
    if (session.client_reference_id !== String(original._id) || session.payment_status !== 'paid' || !session.customer || !session.payment_intent?.payment_method) {
      throw refuse('Missing payment mandate');
    }
    const method = session.payment_intent.payment_method;
    const type = typeof method === 'string' ? 'card' : method.type;
    if (type !== 'card' && !(credentials.sepa && type === 'sepa_debit')) throw refuse('Unsupported payment method');
    const intent = await call(credentials, 'POST', '/payment_intents', {
      customer: session.customer, payment_method: method.id || method, payment_method_types: [type],
      currency: 'eur', amount: Math.round(payment.amount * 100), metadata: { syncoop: String(payment._id) }
    }, { 'Idempotency-Key': String(payment._id) });
    if (!/^pi_[a-zA-Z0-9_]+$/.test(intent.id)) throw refuse('Missing intent');
    return intent.id;
  },
  confirmRenewal(credentials, reference) {
    return call(credentials, 'POST', '/payment_intents/' + encodeURIComponent(reference) + '/confirm', { off_session: true }, { 'Idempotency-Key': 'confirm-' + reference });
  },
  async getStatus(credentials, reference) {
    if (reference.startsWith('pi_')) {
      const intent = await call(credentials, 'GET', '/payment_intents/' + encodeURIComponent(reference), { expand: ['latest_charge.balance_transaction'] });
      const paid = intent.status === 'succeeded';
      const disputes = intent.latest_charge?.disputed ? (await call(credentials, 'GET', '/disputes', { payment_intent: intent.id })).data : [];
      const status = readSession({ client_reference_id: intent.metadata?.syncoop, payment_intent: intent, amount_total: intent.amount_received, currency: intent.currency, created: intent.created, payment_status: paid ? 'paid' : 'unpaid' }, disputes);
      if (!paid) status.state = ['requires_action', 'requires_payment_method', 'canceled'].includes(intent.status) ? 'failed' : 'pending';
      return status;
    }
    const session = await call(credentials, 'GET', '/checkout/sessions/' + encodeURIComponent(reference), { expand: { 0: EXPAND } });
    const intent = session.payment_intent;
    const disputes = intent?.latest_charge?.disputed ? (await call(credentials, 'GET', '/disputes', { payment_intent: intent.id })).data : [];
    return readSession(session, disputes);
  }
};
