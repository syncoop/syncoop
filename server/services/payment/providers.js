import mollie from './mollie.js';
import paypal from './paypal.js';
import stripe from './stripe.js';

/**
 * Each provider gives: `name`, `website`, `fields` of its account, `check(credentials)`, `create(credentials, payment)` which returns { reference, url }
 * of its own page, and `getStatus(credentials, reference, id)` which returns { state, id, amount, currency, date, method, fee, refunded, reason }.
 * Nothing else knows them. No card number ever goes through this server.
 */
export const providers = { mollie, stripe, paypal };
