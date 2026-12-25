import claude from './claude.js';
import local from './local.js';

/**
 * One file for each way to read an invoice. `read({ content, type }, own, settings)` returns { source, fields }, with the fields of `cleanFields`.
 * An external one also has the `name` of the service and its `company`: the managers are told where their document goes.
 */
export const readers = { local, claude };
