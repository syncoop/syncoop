import { prepareBic } from './services/bic.js';

const tokenSecret = process.env.TOKEN_SECRET;
if (!tokenSecret) {
  throw new Error('The TOKEN_SECRET environment variable is required, see .env.example.');
}

/** SMTP server used to send the emails, optional. */
export function getSmtpSettings(env) {
  if (!env.SMTP_HOST) {
    return undefined;
  }
  const port = Number(env.SMTP_PORT) || 587;
  const settings = { host: env.SMTP_HOST, port, secure: port === 465 };
  if (env.SMTP_USER) {
    settings.auth = { user: env.SMTP_USER, pass: env.SMTP_PASSWORD };
    // Never send the password on a connection which is not encrypted
    settings.requireTLS = true;
  }
  return settings;
}

// Optional starting points for draft resolutions. Zero is a valid explicit threshold.
const threshold = (value, fallback) => /^\d{1,12}([.,]\d{1,2})?$/.test(value || '') ? Number(value.replace(',', '.')) : fallback;

const isOn = (value) => value === 'true';
const getNumber = (value, missing = 0) => (value ? Number(value) : missing);

const PLAN_MAIL = {
  mysendingbox: ({ PLAN_MAIL_KEY: key }) => ({ key, test: String(key).startsWith('test_') }),
  maileva: (env) => ({ username: env.PLAN_MAIL_USERNAME, password: env.PLAN_MAIL_PASSWORD, client: env.PLAN_MAIL_CLIENT, secret: env.PLAN_MAIL_SECRET, test: isOn(env.PLAN_MAIL_TEST) })
};

/** Registered letters sent with the account of the operator: some for each person in the price, and other ones sold apart. */
function getPlanLetters(env) {
  const provider = env.PLAN_MAIL_PROVIDER;
  if (!provider) {
    return undefined;
  }
  const credentials = Object.hasOwn(PLAN_MAIL, provider) && PLAN_MAIL[provider](env);
  if (!credentials || Object.values(credentials).some((value) => value === undefined || value === '')) {
    throw new Error('PLAN_MAIL_PROVIDER is `mysendingbox` or `maileva`, with all the details of the account, see .env.example.');
  }
  const letters = { provider, credentials, person: getNumber(env.PLAN_LETTERS_PERSON, 1.5), price: getNumber(env.PLAN_LETTER_PRICE), pages: getNumber(env.PLAN_LETTER_PAGES, 10) };
  if (!(letters.person >= 0) || !(letters.price >= 0) || !(Number.isInteger(letters.pages) && letters.pages > 0)) {
    throw new Error('PLAN_LETTERS_PERSON, PLAN_LETTER_PRICE and PLAN_LETTER_PAGES must be numbers, see .env.example.');
  }
  return letters;
}

const PLAN_SIGN = {
  yousign: ({ PLAN_SIGN_KEY: key }) => ({ key }),
  docage: ({ PLAN_SIGN_USERNAME: username, PLAN_SIGN_KEY: key }) => ({ username, key }),
  docusign: ({ PLAN_SIGN_CLIENT: client, PLAN_SIGN_USERNAME: user, PLAN_SIGN_KEY: pem }) => ({ client, user, pem: pem?.replaceAll('\\n', '\n') })
};

/** Electronic signatures sent with the account of the operator: a number of documents for each condominium or SCI. */
function getPlanSignatures(env) {
  if (!env.PLAN_SIGN_PROVIDER) {
    return undefined;
  }
  const credentials = Object.hasOwn(PLAN_SIGN, env.PLAN_SIGN_PROVIDER) && PLAN_SIGN[env.PLAN_SIGN_PROVIDER](env);
  if (!credentials || Object.values(credentials).some((value) => !value)) {
    throw new Error('PLAN_SIGN_PROVIDER is `yousign`, `docage` or `docusign`, with all the details of the account, see .env.example.');
  }
  const signatures = { provider: env.PLAN_SIGN_PROVIDER, credentials: { ...credentials, test: isOn(env.PLAN_SIGN_TEST) }, count: getNumber(env.PLAN_SIGNATURES, 5), people: getNumber(env.PLAN_SIGNATURE_PEOPLE, 10) };
  if (![signatures.count, signatures.people].every((value) => Number.isInteger(value) && value > 0)) {
    throw new Error('PLAN_SIGNATURES and PLAN_SIGNATURE_PEOPLE must be numbers, see .env.example.');
  }
  return signatures;
}

/** Paid plans of the service, optional: nothing exists without a price, neither the one of the organisations without its own price. The operator is the seller, so all its details are required. */
export function getPlan(env) {
  const price = Number(env.PLAN_PRICE);
  if (!env.PLAN_PRICE) {
    return undefined;
  }
  const providers = {
    ...(env.PLAN_STRIPE_KEY && { stripe: { key: env.PLAN_STRIPE_KEY, sepa: isOn(env.PLAN_STRIPE_SEPA) } }),
    ...(env.PLAN_MOLLIE_KEY && { mollie: { key: env.PLAN_MOLLIE_KEY } }),
    ...(env.PLAN_PAYPAL_CLIENT && env.PLAN_PAYPAL_SECRET && { paypal: { client: env.PLAN_PAYPAL_CLIENT, secret: env.PLAN_PAYPAL_SECRET, test: isOn(env.PLAN_PAYPAL_TEST) } })
  };
  const seller = { name: env.PLAN_SELLER_NAME, address: env.PLAN_SELLER_ADDRESS, siren: env.PLAN_SELLER_SIREN, vat: env.PLAN_SELLER_VAT, note: env.PLAN_SELLER_NOTE };
  const plan = { autoRenew: env.PLAN_AUTO_RENEW === 'true', name: env.PLAN_NAME || 'Premium', description: env.PLAN_DESCRIPTION, terms: env.PLAN_TERMS_URL, price, vat: Number(env.PLAN_VAT || 20), months: Number(env.PLAN_MONTHS || 12), iban: env.PLAN_IBAN?.replace(/\s/g, ''), bic: prepareBic(env.PLAN_BIC), seller, providers };
  plan.person = getNumber(env.PLAN_PRICE_PERSON);
  plan.letters = getPlanLetters(env);
  plan.signatures = getPlanSignatures(env);
  plan.pro = env.PLAN_PRO_PRICE ? { name: env.PLAN_PRO_NAME || 'Pro', price: Number(env.PLAN_PRO_PRICE), entity: getNumber(env.PLAN_PRO_PRICE_ENTITY), person: getNumber(env.PLAN_PRO_PRICE_PERSON, plan.person) } : undefined;
  const unitPrice = (key, fallback = 0) => {
    const value = env[key] || String(fallback);
    if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > 1e6) throw new Error('Invalid ' + key);
    return Number(value);
  };
  const trialDays = key => {
    const days = getNumber(env[key]);
    if (!Number.isInteger(days) || days < 0 || days > 3650) throw new Error('Invalid ' + key);
    return days;
  };
  const premiumDays = trialDays('PLAN_TRIAL_DAYS');
  if (premiumDays) plan.trialDays = premiumDays;
  if (plan.pro) {
    const extras = {};
    for (const key of ['lot', 'rental', 'collaborator', 'syndic', 'management', 'letting']) {
      const name = 'PLAN_PRO_PRICE_' + key.toUpperCase();
      if (env.PLAN_FREE_UNITS && ['lot', 'rental'].includes(key)) continue;
      const value = unitPrice(name);
      if (value) extras[key] = value;
    }
    if (Object.keys(extras).length) plan.pro.extras = extras;
    const days = trialDays('PLAN_PRO_TRIAL_DAYS');
    if (days) plan.pro.trialDays = days;
  }
  if (!(plan.person >= 0) || (plan.pro && !(plan.pro.price > 0 && plan.pro.entity >= 0 && plan.pro.person >= 0))) {
    throw new Error('PLAN_PRICE_PERSON, PLAN_PRO_PRICE, PLAN_PRO_PRICE_ENTITY and PLAN_PRO_PRICE_PERSON must be numbers, see .env.example.');
  }
  // An explicit free allowance switches the whole installation to portfolio pricing.
  if (env.PLAN_FREE_UNITS) {
    const integer = (key, fallback) => {
      const value = getNumber(env[key], fallback);
      if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid ' + key);
      return value;
    };
    const unit = unitPrice('PLAN_PRICE_UNIT', 6);
    plan.freeUnits = integer('PLAN_FREE_UNITS', 5);
    plan.includeAnnexes = env.PLAN_INCLUDE_ANNEXES !== 'false';
    plan.units = { included: integer('PLAN_INCLUDED_UNITS', 15), lot: unit, rental: unit };
    plan.person = 0;
    if (plan.pro) {
      plan.pro.entity = plan.pro.person = 0;
      plan.pro.units = { included: integer('PLAN_PRO_INCLUDED_UNITS', 50), lot: unitPrice('PLAN_PRO_PRICE_LOT', 2.4), rental: unitPrice('PLAN_PRO_PRICE_RENTAL', 9.6) };
    }
    // A fixed pool per subscription avoids unlimited credits through unbilled contacts or empty structures.
    if (plan.letters) plan.letters.included = integer('PLAN_INCLUDED_LETTERS', 0);
  }
  if (!plan.units && plan.letters?.person > 0 && !(plan.person > 0 && (!plan.pro || plan.pro.person > 0))) {
    throw new Error('The included letters need a price for each person: set PLAN_PRICE_PERSON, or PLAN_LETTERS_PERSON=0, see .env.example.');
  }
  // An organisation gets some for each condominium or SCI
  if (!plan.units && plan.signatures && plan.pro && !(plan.pro.entity > 0)) {
    throw new Error('The included signatures need a price for each condominium: set PLAN_PRO_PRICE_ENTITY, see .env.example.');
  }
  if (!(price > 0) || !(plan.vat >= 0) || !(Number.isInteger(plan.months) && plan.months > 0)) {
    throw new Error('PLAN_PRICE, PLAN_VAT and PLAN_MONTHS must be numbers, see .env.example.');
  }
  if (!seller.name || !seller.address || !seller.siren || (plan.vat > 0 && !seller.vat)) {
    throw new Error('PLAN_SELLER_NAME, PLAN_SELLER_ADDRESS, PLAN_SELLER_SIREN and PLAN_SELLER_VAT are required for the invoices of the plan, see .env.example.');
  }
  if (!plan.iban && Object.keys(providers).length === 0) {
    throw new Error('The plan cannot be paid: PLAN_IBAN or the key of a provider is required, see .env.example.');
  }
  return plan;
}

/** The calendar applications send their password with each request, at the address of the website. */
export function getCaldav(root) {
  const { protocol, hostname, pathname } = new URL(root);
  return pathname === '/' && (protocol === 'https:' || ['localhost', '127.0.0.1'].includes(hostname)) ? { address: root + '/caldav/' } : undefined;
}

/** Server for the AI assistants, optional. They reach it at the address of the website, which gives access to the data: it has to be encrypted. */
export function getMcp(env, root) {
  const enabled = isOn(env.MCP);
  const { protocol, hostname, origin, pathname } = new URL(root);
  const problem = (protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(hostname) && 'MCP needs HTTPS: WEBSITE_ROOT must start with https://, see .env.example.')
    || (pathname !== '/' && 'MCP needs a website at the root of its address, see WEBSITE_ROOT.');
  if (problem && enabled) {
    throw new Error(problem);
  }
  // Without it, the address of the website does not allow it: an administrator cannot turn it on either
  return problem ? undefined : { enabled, resource: root + '/mcp', origin, origins: env.MCP_ORIGINS || undefined };
}

/** How the invoices of the suppliers are read. The local reader is free and sends nothing; another one has a cost for the operator, hence its limits. */
export function getInvoiceReader(env) {
  const reader = {
    name: env.INVOICE_READER || 'local', key: env.INVOICE_READER_KEY, model: env.INVOICE_READER_MODEL || undefined, plan: isOn(env.INVOICE_READER_PLAN),
    limit: getNumber(env.INVOICE_READER_LIMIT, 50), total: getNumber(env.INVOICE_READER_TOTAL, 1000)
  };
  if (![reader.limit, reader.total].every((value) => Number.isInteger(value) && value >= 0)) {
    throw new Error('INVOICE_READER_LIMIT and INVOICE_READER_TOTAL must be numbers, see .env.example.');
  }
  return reader;
}

/** Pictures of the buildings: the sources, in their order. Nothing is sent without this setting. */
export function getPictures(env) {
  const sources = String(env.PICTURES || '').split(',').map((source) => source.trim()).filter(Boolean);
  const limit = getNumber(env.PICTURES_STREETVIEW_LIMIT, 1000);
  if (!Number.isInteger(limit) || limit < 0) {
    throw new Error('PICTURES_STREETVIEW_LIMIT must be a number, see .env.example.');
  }
  if (sources.includes('streetview') && !env.PICTURES_STREETVIEW_KEY) {
    throw new Error('PICTURES_STREETVIEW_KEY is missing, see .env.example.');
  }
  return { sources, key: env.PICTURES_STREETVIEW_KEY, limit };
}

/** Days without any use before a new sign-in, and days after the sign-in whatever the use. */
export function getSession(env) {
  const session = { idle: getNumber(env.SESSION_DAYS, 7), max: getNumber(env.SESSION_MAX_DAYS, 30) };
  if (!(session.idle > 0) || !(session.max >= session.idle)) {
    throw new Error('SESSION_DAYS must be a positive number, and SESSION_MAX_DAYS not be less, see .env.example.');
  }
  return session;
}

const websiteRoot = (process.env.WEBSITE_ROOT || 'http://localhost:8080').replace(/\/+$/, '');

export default {
  websiteRoot,
  // Address of the website from this server, only used to generate the documents
  pdfRoot: (process.env.PDF_ROOT || websiteRoot).replace(/\/+$/, ''),
  // Options of the browser which generates the documents, such as --no-sandbox in a container
  browserArguments: (process.env.BROWSER_ARGUMENTS || '').split(' ').filter(Boolean),
  // Number of reverse proxies in front of this server, to know the address of the visitors
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  limitAttempts: process.env.LIMIT_ATTEMPTS !== 'false',
  passwordMin: Number(process.env.PASSWORD_MIN) || 12,
  tokenSecret: tokenSecret,
  session: getSession(process.env),
  assemblyThresholds: {
    consultation: threshold(process.env.ASSEMBLY_CONSULTATION_EUR, 1000),
    concurrence: threshold(process.env.ASSEMBLY_COMPETITION_EUR, 3000)
  },
  timeZone: process.env.TIME_ZONE || 'Europe/Paris', // Of the dates written in the emails
  email: {
    enabled: true,
    from: process.env.EMAIL_FROM || 'noreply@syncoop.org',
    smtp: getSmtpSettings(process.env)
  },
  upload: {
    directory: process.env.UPLOAD_DIRECTORY || 'uploads/',
    maxbytes: 10485760, // 10MB
    categories: ['contracts','condominium_rules','sketches','immatriculation','diagnostics', 'general_assemblies', 'fundraisings', 'rentals', 'taxes', 'invoices', 'letters', 'maintenance']
  },
  // Optional: the transactions of the banks are read by a licensed provider (https://enablebanking.com), otherwise only from files
  bankSync: {
    application: process.env.BANK_SYNC_APPLICATION,
    // Private key of the application. On one line, its line breaks are written \\n
    key: process.env.BANK_SYNC_KEY?.replaceAll('\\n', '\n'),
    country: process.env.BANK_SYNC_COUNTRY || 'FR'
  },
  // Card payment of the calls for funds and of the rents, with the providers that each condominium or SCI connects. The bank transfer always works
  chargePayments: isOn(process.env.CHARGE_PAYMENTS),
  // Undefined when the service is free
  plan: getPlan(process.env),
  // Read the next legal interest rate on service-public.fr. An administrator confirms it
  legalRatesSearch: process.env.LEGAL_RATES_SEARCH !== 'false',
  // Read the indexes of the rents published by INSEE, to propose the revised rents
  rentIndexes: process.env.RENT_INDEXES !== 'false',
  personalOrganization: process.env.PERSONAL_ORGANIZATION !== 'false',
  // Undefined when the assistants cannot connect
  mcp: getMcp(process.env, websiteRoot),
  caldav: getCaldav(websiteRoot),
  modules: {
    // The administrators can turn on and configure the modules on the website
    web: process.env.MODULES_WEB !== 'false',
    // Folder of the private modules, which are not in this repository
    directory: process.env.MODULES_PATH
  },
  invoiceReader: getInvoiceReader(process.env),
  pictures: getPictures(process.env),
  // Search in the open data of the register of the condominiums, only when a manager asks for it
  registerSearch: process.env.REGISTER_SEARCH !== 'false',
  // Web services of the same register, only used by the organisations which connect their own account
  registerServices: {
    production: 'https://www.registre-coproprietes-secure.gouv.fr/api/v3/ws',
    test: 'https://for-rnc.anah.fr/api/v3/ws'
  },
  // Of the credentials kept in the database, such as the ones of the letter providers
  secretsKey: process.env.SECRETS_KEY || tokenSecret,
  // Seal of the delivery proofs. Without certificate, the server makes its own one. The time is the one of this server without authority (RFC 3161)
  seal: {
    name: process.env.SEAL_NAME || 'Syncoop',
    key: process.env.SEAL_KEY?.replaceAll('\\n', '\n'),
    certificate: process.env.SEAL_CERTIFICATE?.replaceAll('\\n', '\n'),
    timestampUrl: process.env.SEAL_TIMESTAMP_URL
  },
  // Digital delivery with proof, made by this server
  delivery: {
    enabled: process.env.DELIVERY !== 'false',
    days: 15, // To accept or refuse, from the day after the notice
    access: 365 // Days during which the recipient can read it again
  },
  // Without directory, no backup is made by the server. The latest one of each period is kept
  backup: {
    directory: process.env.BACKUP_DIRECTORY,
    keep: {
      days: Number(process.env.BACKUP_DAYS) || 7,
      weeks: Number(process.env.BACKUP_WEEKS) || 5,
      months: Number(process.env.BACKUP_MONTHS) || 12
    }
  },
  // In days. The CNIL recommends three years at most after the end of a lease for the owner who manages it directly, five for a professional
  retention: {
    audit: Math.max(1, Math.floor(Number(process.env.RETENTION_AUDIT) || 365)),
    tenantContact: Number(process.env.RETENTION_TENANT_CONTACT) || 3 * 365,
    notifications: Number(process.env.RETENTION_NOTIFICATIONS) || 365,
    mail: Math.max(Number(process.env.RETENTION_MAIL) || 5 * 365, 365), // Letters and their proofs
    unconfirmed: 30 // Accounts never confirmed
  },
  // Version of the texts which are accepted, the same as in client/src/plugins/legal.js: everybody is asked again when it changes
  legal: {
    terms: '2026-12-29',
    processing: '2026-12-29'
  },
  frontend: {
    pdf: {
      fundraising: '/pdf/condominium/:condoid/fundraising/:fundraisingid/:estateid?split=:splitindex',
      letter: '/pdf/condominium/:condoid/letter/:letterid',
      receipt: '/pdf/condominium/:condoid/receipt/:callid',
      taxsummary: '/pdf/condominium/:condoid/income/:year',
      statements: '/pdf/condominium/:condoid/accounting/exercise/:exerciseid/statements',
      cashbook: '/pdf/condominium/:condoid/accounting/exercise/:exerciseid/cashbook',
      estatesale: '/pdf/condominium/:condoid/sale/:saleid',
      ledger: '/pdf/condominium/:condoid/accounting/exercise/:exerciseid/ledger',
      balance: '/pdf/condominium/:condoid/accounting/exercise/:exerciseid/balance',
      minutes: '/pdf/condominium/:condoid/meeting/:assemblyid/minutes',
      convocation: '/pdf/condominium/:condoid/meeting/:assemblyid/convocation',
      convocationletter: '/pdf/condominium/:condoid/meeting/:assemblyid/convocation?owner=:owner',
      attendancesheet: '/pdf/condominium/:condoid/meeting/:assemblyid/attendance'
    }
  }
}
