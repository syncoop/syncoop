import ar24 from './ar24.js';
import maileva from './maileva.js';
import mysendingbox from './mysendingbox.js';

/**
 * Each provider gives: `name`, `methods` (electronic, registered or simple), `fields` of its account, `check(credentials)`,
 * `send(credentials, letter)` which returns { reference, number, price, events, proofs, waiting }, `getStatus(credentials, reference)` which
 * returns the same without reference, and `getProof(credentials, proof, reference)` which returns a PDF. Nothing else knows them.
 */
export const providers = { ar24, mysendingbox, maileva };
