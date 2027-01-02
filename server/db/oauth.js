import db from './connection.js';

/** Applications which registered themselves. The ones with an address as identifier describe themselves there: they are not kept. */
export const clients = db.get('oauthclients');
clients.createIndex({ client: 1 }, { unique: true });

/** What a user accepted for an application: `user`, `client`, `name`, `scopes`, `version` (of the sessions of the user), `created`, `used`. */
export const grants = db.get('oauthgrants');
grants.createIndex({ user: 1 });

/** Codes, access tokens and refresh tokens. Only their hash is kept. */
export const tokens = db.get('oauthtokens');
tokens.createIndex({ hash: 1 }, { unique: true });
tokens.createIndex({ grant: 1 });
tokens.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });

// Read-only compatibility with RESO access tokens issued before unification.
export const legacyReso = db.get('resotokens');
