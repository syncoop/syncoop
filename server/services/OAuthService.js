import { createHash, randomBytes, randomUUID } from 'node:crypto';
import config from '../config.js';
import { id } from '../db/connection.js';
import { clients, grants, tokens } from '../db/oauth.js';
import * as users from '../db/users.js';
import { RuleError } from './errors.js';
import { fetchClient, isLocal, isMetadataUrl, isSameRedirect, readClient } from './oauth/metadata.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const LIFETIMES = { code: MINUTE, access: 60 * MINUTE, refresh: 90 * DAY };
const CACHE_TIME = 60 * MINUTE;
const CACHE_SIZE = 200;

export const SCOPES = ['read', 'write'];

const hash = (value) => createHash('sha256').update(value).digest('hex');
const text = (value) => (typeof value === 'string' ? value : '');

/** An error of the protocol, with the codes of OAuth instead of the ones of this API. */
export class OAuthRequestError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/**
 * Authorization server (OAuth 2.1): a user lets an application act for them, without giving their password. The applications are public
 * clients with PKCE. The tokens are only for the assistants (`config.mcp.resource`), the API itself does not accept them.
 */
export default class OAuthService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.cache = new Map();
    this.fetchClient = fetchClient;
  }

  getMetadata() {
    const root = config.websiteRoot;
    return {
      issuer: root,
      authorization_endpoint: root + '/authorize',
      token_endpoint: root + '/oauth/token',
      registration_endpoint: root + '/oauth/register',
      revocation_endpoint: root + '/oauth/revoke',
      scopes_supported: SCOPES,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
      client_id_metadata_document_supported: true
    };
  }

  /* ---- Applications ---- */

  /** For the applications without public description (RFC 7591). */
  async register(values) {
    const client = readClient(randomUUID(), values);
    if (!client) {
      throw new OAuthRequestError('invalid_redirect_uri', 'The addresses of redirection must use HTTPS, or be on this computer.');
    }
    const created = new Date();
    await clients.insert({ ...client, created });
    return {
      client_id: client.client, client_id_issued_at: Math.floor(created / 1000), client_name: client.name, redirect_uris: client.redirects,
      grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none'
    };
  }

  async getClient(client) {
    if (!isMetadataUrl(client)) {
      return typeof client === 'string' ? clients.findOne({ client }) : undefined;
    }
    const known = this.cache.get(client);
    if (known?.expires > Date.now()) {
      return known.value;
    }
    const value = await this.fetchClient(client);
    if (value) {
      this.cache.delete(client);
      this.cache.set(client, { value, expires: Date.now() + CACHE_TIME });
      if (this.cache.size > CACHE_SIZE) {
        this.cache.delete(this.cache.keys().next().value);
      }
    }
    return value;
  }

  /* ---- Agreement of the user ---- */

  getLocation(redirect, state, values) {
    const url = new URL(redirect);
    for (const [key, value] of Object.entries({ ...values, ...(state && { state }), iss: config.websiteRoot })) {
      url.searchParams.set(key, value);
    }
    return url.href;
  }

  /** The user is only sent back to an address of the application: without a valid one, they see the error here. */
  async readRequest(params) {
    const client = await this.getClient(params.client_id);
    if (!client) {
      throw new RuleError('oauth_client', 'This application is unknown.');
    }
    const redirect = text(params.redirect_uri);
    if (!client.redirects.some((known) => isSameRedirect(known, redirect))) {
      throw new RuleError('oauth_redirect', 'The address of redirection is not one of the application.');
    }
    const state = text(params.state);
    const refuse = (error, error_description) => ({ location: this.getLocation(redirect, state, { error, error_description }) });
    if (params.response_type !== 'code') {
      return refuse('unsupported_response_type', 'Only the authorization code is supported.');
    }
    if (params.code_challenge_method !== 'S256' || !/^[\w-]{43}$/.test(text(params.code_challenge))) {
      return refuse('invalid_request', 'PKCE is required, with S256.');
    }
    if (params.resource && !this.isResource(params.resource)) {
      return refuse('invalid_target', 'The resource is unknown.');
    }
    const asked = text(params.scope).split(' ');
    const scopes = SCOPES.filter((scope) => scope === 'read' || asked.includes(scope));
    return { client, redirect, state, scopes, challenge: params.code_challenge };
  }

  isResource(value) {
    return URL.canParse(text(value)) && new URL(value).href.replace(/\/$/, '') === new URL(config.mcp.resource).href;
  }

  /** What the user has to know before they accept. */
  async describe(params) {
    const { location, client, redirect, scopes } = await this.readRequest(params);
    // The name is chosen by the application: only the addresses prove something
    return location ? { location } : { name: client.name, host: isMetadataUrl(client.client) ? new URL(client.client).hostname : undefined, redirect: new URL(redirect).host, local: isLocal(redirect), scopes };
  }

  /** The user chooses what is allowed, whatever the application asked. */
  async answer({ _id: userid, secured }, { request, accepted, scopes }) {
    const { location, client, redirect, state, challenge } = await this.readRequest(request ?? {});
    if (location) {
      return { location };
    }
    if (accepted !== true) {
      return { location: this.getLocation(redirect, state, { error: 'access_denied' }) };
    }
    const user = await users.getById(id(userid));
    const code = await this.createToken('code', id(), {
      challenge, redirect, values: {
        user: user._id, version: user.sessionversion || 0, ...(secured && { strong: true }), client: client.client, name: client.name, scopes: SCOPES.filter((scope) => scope === 'read' || (Array.isArray(scopes) && scopes.includes(scope)))
      }
    });
    return { location: this.getLocation(redirect, state, { code }) };
  }

  /* ---- Tokens ---- */

  async createToken(kind, grant, values = {}) {
    const value = randomBytes(32).toString('base64url');
    await tokens.insert({ kind, grant, hash: hash(value), expires: new Date(Date.now() + LIFETIMES[kind]), ...values });
    return value;
  }

  async createTokens({ _id, scopes }) {
    return {
      access_token: await this.createToken('access', _id), token_type: 'Bearer', expires_in: LIFETIMES.access / 1000,
      refresh_token: await this.createToken('refresh', _id), scope: scopes.join(' ')
    };
  }

  /** Each code and each refresh token is used once. The second time, somebody else has it: everything which comes from it stops. */
  async useToken(kind, value) {
    const token = await tokens.findOne({ hash: hash(text(value)), kind });
    if (!token || token.expires <= new Date()) {
      throw new OAuthRequestError('invalid_grant', 'It is not valid, or expired.');
    }
    if ((await tokens.update({ _id: token._id, spent: { $exists: false } }, { $set: { spent: new Date() } })).matched === 0) {
      this.logger.warn('A token was used twice, the access #' + token.grant + ' is removed');
      await this.removeGrants({ _id: token.grant }, token.grant);
      throw new OAuthRequestError('invalid_grant', 'It was already used.');
    }
    return token;
  }

  async exchange(body) {
    const { grant_type: type, client_id: client } = body;
    if (body.resource && !this.isResource(body.resource)) {
      throw new OAuthRequestError('invalid_target', 'The resource is unknown.');
    }
    if (type === 'authorization_code') {
      const { grant: _id, challenge, redirect, values } = await this.useToken('code', body.code);
      const verifier = text(body.code_verifier);
      if (values.client !== client || (body.redirect_uri !== undefined && body.redirect_uri !== redirect) || !/^[\w.~-]{43,128}$/.test(verifier) || createHash('sha256').update(verifier).digest('base64url') !== challenge) {
        throw new OAuthRequestError('invalid_grant', 'The code was not given for this request.');
      }
      const now = new Date();
      const grant = await grants.insert({ _id, ...values, created: now, used: now });
      if (!await this.getActiveUser(grant)) {
        throw new OAuthRequestError('invalid_grant', 'The access was removed.');
      }
      await clients.update({ client }, { $set: { used: now } });
      this.logger.info('Application connected for the user #' + values.user, { name: values.name, scopes: values.scopes });
      return this.createTokens(grant);
    }
    if (type === 'refresh_token') {
      const { grant: _id } = await this.useToken('refresh', body.refresh_token);
      const grant = await grants.findOne({ _id });
      if (!grant || grant.client !== client || !await this.getActiveUser(grant)) {
        throw new OAuthRequestError('invalid_grant', 'The access was removed.');
      }
      return this.createTokens(grant);
    }
    throw new OAuthRequestError('unsupported_grant_type', 'This type of grant is not supported.');
  }

  /** The user of an access, as they are now. It ends when they are blocked, or change their password. */
  async getActiveUser(grant) {
    const user = await users.getById(grant.user);
    if (user?.state === 'active' && (user.sessionversion || 0) === grant.version) {
      return { ...user, strong: grant.strong };
    }
    await this.removeGrants({ _id: grant._id });
    return undefined;
  }

  /** The access of a token of an application, or undefined. */
  async verify(value) {
    const token = await tokens.findOne({ hash: hash(text(value)), kind: 'access' });
    const grant = token && token.expires > new Date() && await grants.findOne({ _id: token.grant });
    const user = grant && await this.getActiveUser(grant);
    if (!user) {
      return undefined;
    }
    if (Date.now() - grant.used > 5 * MINUTE) {
      await grants.update({ _id: grant._id }, { $set: { used: new Date() } });
    }
    return { user, grant, expires: token.expires };
  }

  /** By the application itself (RFC 7009). */
  async revoke(value) {
    const token = await tokens.findOne({ hash: hash(text(value)), kind: { $in: ['access', 'refresh'] } });
    if (token) {
      await this.removeGrants({ _id: token.grant });
    }
  }

  /* ---- Connected applications ---- */

  /** The ones of a user, or all of them with who connected each one. */
  async getGrants(userid = undefined) {
    const list = await grants.find(userid ? { user: id(userid) } : {}, { sort: { created: -1 } });
    const owners = new Map(userid ? [] : await Promise.all([...new Set(list.map(({ user }) => String(user)))].map(async (user) => [user, await users.getById(id(user))])));
    return list.map(({ _id, user, name, client, scopes, created, used }) => {
      const contact = owners.get(String(user))?.contact;
      return { _id, name, host: isMetadataUrl(client) ? new URL(client).hostname : undefined, scopes, created, used, ...(contact && { user: { name: contact.firstname + ' ' + contact.lastname, email: contact.email } }) };
    });
  }

  removeGrant(grantid, userid = undefined) {
    return this.removeGrants({ _id: id(grantid), ...(userid && { user: id(userid) }) });
  }

  /** Also with an access which does not exist yet: its code could still be used. */
  async removeGrants(query, unknown = undefined) {
    const list = (await grants.find(query)).map(({ _id }) => _id);
    await tokens.remove({ grant: { $in: unknown ? [...list, unknown] : list } });
    return grants.remove({ _id: { $in: list } });
  }

  /** Every day: what cannot be used anymore. */
  async applyRetention(now = new Date()) {
    const old = new Date(now - LIFETIMES.refresh);
    await clients.remove({ created: { $lt: new Date(now - DAY) }, client: { $nin: (await grants.find()).map(({ client }) => client) }, $or: [{ used: { $exists: false } }, { used: { $lt: old } }] });
    return this.removeGrants({ _id: { $nin: (await tokens.find({ kind: 'refresh', spent: { $exists: false }, expires: { $gt: now } })).map(({ grant }) => grant) }, created: { $lt: new Date(now - DAY) } });
  }
}
