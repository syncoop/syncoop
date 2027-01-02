import { validGenerators } from './documentGenerators.js';

const TYPES = ['text', 'textarea', 'number', 'checkbox', 'url'];

/** What the services can be told, for the administrators and the privacy policy. */
export const DATA = ['captchaResponse', 'identity', 'email', 'phone', 'address', 'letter', 'document', 'message', 'smsText', 'aiInput', 'listingData', 'postText', 'socialAccount', 'photoUrl', 'payment', 'invoice', 'bank', 'condominium', 'place', 'position', 'hash', 'meter'];

/**
 * What a module of each kind gives. With `account`, a customer connects its own account: the module also describes the `fields` of this account
 * ({ key, secret, optional, live, max }), and has `check(credentials, reference)`, which fails when they are wrong. With `shares: { kind, id }`, another module has the
 * same fields for the same account: what is filled in for one is proposed for the other one.

 *
 * With `settings`, the administrators configure the module on the website: { key, type, secret, optional, value, max, pattern, boundTo, label, help }. A
 * secret is asked again when the field `boundTo` changes, and removed when the field `only` is empty. `fromServer(config)` gives the values of the server, `checkSettings(values)` fails when the
 * service refuses them, and `isDefault(config)` tells if the module is on before any choice of an administrator. The module reads them with `getSettings(id)`.
 * `isPossible(config)` is false when nothing can turn it on with the configuration of this server.
 * Only the first active module of a `single` kind is used, and the ones of a kind `usedBy` another one are off without it.
 */
export const CONTRACTS = {
  // generate(credentials, { system, input, maxTokens }) returns a string.
  application: {},
  listingformat: { functions: ['convert'] },
  crmprovider: { account: true, functions: ['sendContact'] },
  agencyreply: { single: true, functions: ['address', 'receive'] },
  captcha: { single: true, functions: ['challenge', 'verify'] },
  aiprovider: { account: true, functions: ['generate'] },
  listingfeed: { account: true, functions: module => module.social ? (module.manual ? [] : ['publish']) : ['publish', 'withdraw'] },
  /**
   * `methods` (electronic, registered or simple), `send(credentials, letter)` which returns { reference, number, price, events, proofs, waiting },
   * `getStatus(credentials, reference)` which returns the same without reference, and `getProof(credentials, proof, reference)` which returns a PDF.
   */
  letters: { account: true, functions: ['send', 'getStatus', 'getProof'] },
  /**
   * `create(credentials, payment)` which returns { reference, url } of the page of the service, and `getStatus(credentials, reference, id)` which returns
   * { state, id, amount, currency, date, method, fee, refunded, reason }. No card number ever goes through this server.
   */
  payment: {
    account: true, functions: ['create', 'getStatus'],
    // The card payment of the charges and of the rents, besides the plan of the operator
    settings: [{ key: 'charges', type: 'checkbox' }],
    isDefault: (config, id) => config.chargePayments || !!config.plan?.providers[id],
    // Without a plan to pay, a provider which is turned on has no other use
    fromServer: (config, id) => ({ charges: config.chargePayments || !config.plan?.providers[id] })
  },
  /**
   * Registered platforms ("plateformes agréées"): `send(credentials, { id, xml, createPDF, reference })` which returns { reference }, `getStatus(credentials, reference)` which
   * returns { state, reason, events }, `getReceived(credentials, known)`, `getPDF(credentials, reference, isSent)`, `refuse` and `collect(credentials, reference, { amount, date, rate, complete })`,
   * where `complete` tells that nothing remains to pay. They receive the file made by `cii.js`, or the Factur-X one of `createPDF()`. When an invoice is added, then not sent, the
   * error has its `reference`, which is given back to `send` the next time.
   */
  einvoice: { account: true, functions: ['send', 'getStatus', 'getReceived', 'getPDF', 'refuse', 'collect'] },
  /** Declaration of a condominium: `download` what is known, make a declaration with it (`toUpdate`), and `update`. */
  register: { single: true, account: true, functions: ['readCertificate', 'download', 'toUpdate', 'update'] },
  /**
   * Electronic signature: `send(credentials, { id, name, file, filename, deadline, language, signers })` which returns { reference }. Each signer has { firstname, lastname, email, place },
   * where the `place` of the signature is { page, x, y, width, height } from the top left corner. `getStatus(credentials, reference)` returns { state, signers }, with the states waiting,
   * signed, refused, expired or canceled, and `getFile` the signed PDF. `getProof` is optional: the record of what happened. Its error has
   * `later` when the record is not made yet. `check` returns { test } when the account tells it.
   * `interval` is the least number of minutes between two calls of `getStatus` for the same request.
   */
  signature: { account: true, functions: ['send', 'getStatus', 'getFile', 'cancel'] },
  /** Text messages: `send(credentials, { mobile, text })`, with a number such as +33612345678, which returns { reference }. It only accepts the message, nobody knows whether it was read. */
  sms: { account: true, functions: ['send'] },
  /**
   * Drive of an organisation or of a user: `open(credentials)` returns { put(folders, name, content, type) }, which creates the folders and replaces a file with the same
   * name. Its errors have `whole` when the next files would fail too.
   *
   * Without `fields`, the user gives the access on the page of the service: `connect({ state, challenge })` returns its address, and `finish(code, verifier)` the credentials, with the
   * name of the `account` and its `target`, which is the same for the same drive. `open(credentials, renewed)` calls `renewed(refresh, credentials)` when its `refresh` is replaced, and
   * returns `keep()` too: an access which is not used for months ends.
   * `redirect` is the address of this website that the administrator gives to the service.
   */
  drive: { account: true, functions: ({ connect }) => (connect ? ['open', 'connect', 'finish'] : ['open']) },
  /**
   * Own calendar of a user: `open(credentials)` returns { put(name, content), remove(name) }, for files which have a single date each. Its errors have `whole` when the next
   * ones would fail too, and the `target` of the credentials is the same for the same calendar.
   */
  calendar: { account: true, functions: ['open'] },
  /**
   * Meters read by the service of their network, with the account of the operator. `types` are the ones of `METERS`, `history` the years which can be read, and `readNumber(text)` returns the number of a
   * delivery point, or undefined. `request({ number, holder, start, from, until })` returns { reference, state, until }, with the states waiting, active, refused or ended, and `getAccesses()` a list of them
   * with { number, proof, reason }: a proof `asked` is given with `sendProof(reference, pdf)`. `revoke(reference)` ends an access, and `getReadings(number, from, to)` returns { date, value, reset, estimated }.
   * An error has `whole` when the next calls would fail too, `uncertain` when nobody knows what was done, and the code `metering_exists` when the access is already there. A setting `company` is who signed the contract.
   *
   * A `personal` one has no contract with the operator: the holder of each meter gives their own token. It has `readNumber(text, token)`, `check({ token }, number)`, which fails when it is wrong, and
   * `getUses({ token }, number, from, to)` which returns { date, value } for each day, without `to`. The error `metering_token` ends the reading.
   *
   * With `connect(state)`, the holder agrees on the page of the service, at the address it returns: the state has 96 characters. `finish(query)`, with what the service gave to the
   * user, returns { reference, numbers, until }, and `getAccess(reference)` the same later, without number once it is over. `getUses` is the one of a `personal` module.
   */
  metering: { functions: ({ personal, connect }) => (personal ? ['readNumber', 'check', 'getUses'] : connect ? ['readNumber', 'connect', 'finish', 'getAccess', 'getUses'] : ['readNumber', 'request', 'getAccesses', 'revoke', 'getReadings', 'sendProof']) },
  /** Search in public data. */
  registersearch: { single: true, functions: ['search'] },
  /** Agreement of the user on the site of the bank (`connect`, then `open`), and reading of the accounts. */
  bank: { single: true, functions: ['getBanks', 'connect', 'open', 'close', 'getTransactions', 'getBalance'] },
  /**
   * Banks which give a key to their customer, for their own accounts: `getAccounts(credentials)` returns { account, iban, name }. The two others are the ones of `bank`, with the `credentials`
   * first. The error `bank_key` ends the reading.
   */
  bankaccount: { account: true, functions: ['getAccounts', 'getTransactions', 'getBalance'] },
  /** `read({ content, type }, own, settings)` returns { source, fields }, with the fields of `cleanFields`. The managers are told who (`company`) gets the document. */
  invoice: {
    single: true, functions: ['read'], texts: ['company'],
    // The operator pays: a limit for each condominium or SCI, and one for the whole server, each month
    settings: [{ key: 'limit', type: 'number' }, { key: 'total', type: 'number' }, { key: 'plan', type: 'checkbox' }],
    fromServer: ({ invoiceReader: { limit, total, plan } }) => ({ limit, total, plan })
  },
  /** `find(address)` returns { longitude, latitude }, or null when the building itself is not known. */
  geocoder: { single: true, functions: ['find'], usedBy: module => module.kind === 'picture' || (module.kind === 'locality' && module.scope === 'address') },
  /**
   * `find(position, seen)` returns null when there is nothing else than the `seen` links, or { credit, license, link, taken } with the `content` of a JPEG file. When the service forbids to keep it, there
   * is a `reference` instead, and `show(reference)` returns the content at each view.
   */
  picture: { functions: ['find'] }, // With `show`, a setting `limit` is the largest number of views of a month
  legalrates: { single: true, functions: ['fetchPage'] },
  /** `fetchIndexes()` returns a list of `{ type, values }`: IRL, ILC or ILAT, and the values by quarter, such as 2025-T3. */
  rentindexes: { single: true, functions: ['fetchIndexes'] },
  locality: { functions: ({ scope }) => scope ? ['evaluate'] : ['lookup'] },
  market: { functions: ({ method }) => ['index', 'building', 'yield', 'rent'].includes(method) ? ['evaluate'] : ['towns', 'sales'] },
  pdfsign: { account: true, functions: ['sign'] },
  vault: { single: true, functions: ['enrol', 'active', 'deposit', 'account'] },
  timestamp: { single: true, functions: ['stamp'] },
  email: { functions: [] },
  /** What the users connect to this server: `accepts(origin)` tells if a page of this website can use it. */
  assistant: { single: true, functions: ['accepts'] },
  /** The calendar applications of the users can read their dates, on this server. */
  addressbook: { single: true, functions: [] },
  addressbookserver: { single: true, functions: [] },
  externalapi: { single: true, functions: [] },
  calendarserver: { single: true, functions: [] }
};

/** Fails when a module does not respect its contract: the server does not start. */
export function checkModule(module) {
  const { id, kind, name, data, domains, fields, connect, settings = [], isDefault, isPossible, fromServer, checkSettings } = module;
  const contract = CONTRACTS[kind];
  const errors = [
    [validGenerators(module.documentGenerators), 'documentGenerators'],
    [/^[a-z][a-z0-9]*$/.test(id), 'id'],
    [!!contract, 'kind'],
    [!!name, 'name'],
    [Array.isArray(data) && data.every((item) => DATA.includes(item)), 'data'],
    [typeof domains === 'function' || (Array.isArray(domains) && domains.length > 0), 'domains'],
    ...Object.entries({ isDefault, isPossible, fromServer, checkSettings }).map(([key, value]) => [value === undefined || typeof value === 'function', key]),
    [Array.isArray(settings) && settings.every(({ key, type = 'text' }) => /^[a-z][a-zA-Z0-9]*$/.test(key) && TYPES.includes(type)), 'settings'],
    ...((typeof contract?.functions === 'function' ? contract.functions(module) : contract?.functions) || []).map((key) => [typeof module[key] === 'function', key]),
    ...(contract?.texts || []).map((key) => [typeof module[key] === 'string', key]),
    ...(contract?.account ? [[Array.isArray(fields) && (fields.length > 0 || !!connect || (kind === 'listingfeed' && typeof module.localAccount === 'function')) && fields.every(({ key }) => key), 'fields'], [typeof module.check === 'function' || !!connect, 'check']] : [])
  ].filter(([valid]) => !valid).map(([, key]) => key);
  if (errors.length > 0) {
    throw new Error('The module `' + id + '` is not valid: ' + errors.join(', ') + '. See modules/contracts.js.');
  }
  return module;
}
