import b2brouter from './b2brouter.js';
import superpdp from './superpdp.js';

/**
 * Registered platforms ("plateformes agréées"). Each one gives: `name`, `website`, `fields` of its account, `check(credentials, siren)`,
 * `send(credentials, { id, xml })` which returns { reference }, `getStatus(credentials, reference)` which returns { state, reason, events },
 * `getReceived(credentials, known)`, `getPDF`, `refuse` and `collect`. They all receive the same file, made by `cii.js`: nothing else knows them.
 */
export const providers = { superpdp, b2brouter };
