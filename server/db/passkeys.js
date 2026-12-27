import db from './connection.js';

/**
 * Passkeys of the users: { user, credential, key, counter, transports, name, synced, created, used }. The key is the public one: it cannot be used to
 * sign in.
 */
export const passkeys = db.get('passkeys');
passkeys.createIndex({ credential: 1 }, { unique: true });
passkeys.createIndex({ user: 1 });

/** Random values to sign, each one used once: { _id, purpose, user, expires }. */
export const challenges = db.get('passkeychallenges');
challenges.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
