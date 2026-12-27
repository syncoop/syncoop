import { randomBytes } from 'node:crypto';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import config from '../config.js';
import { id } from '../db/connection.js';
import { challenges, passkeys } from '../db/passkeys.js';
import * as users from '../db/users.js';
import { RuleError } from './errors.js';

const MINUTES = 5;
const MAX_PASSKEYS = 20;
const ALGORITHMS = [-7, -8, -257]; // ES256, EdDSA and RS256
const { hostname, origin } = new URL(config.websiteRoot);

const text = (value) => (typeof value === 'string' ? value : '');
const fail = () => new RuleError('passkey_failed', 'This passkey is not accepted.');

/**
 * Sign-in without password (WebAuthn). The device keeps the secret key, and only uses it for this website once it recognised its user, with a
 * fingerprint, a face or a code: it is worth the two steps of a sign-in.
 */
export default class PasskeyService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async createChallenge(purpose, user = undefined) {
    const _id = randomBytes(32).toString('base64url');
    await challenges.insert({ _id, purpose, ...(user && { user }), expires: new Date(Date.now() + MINUTES * 60000) });
    return Buffer.from(_id, 'base64url');
  }

  /** The one of the answer, which cannot be used again. */
  async useChallenge(response, purpose, user = undefined) {
    let challenge;
    try {
      challenge = text(JSON.parse(Buffer.from(text(response?.response?.clientDataJSON), 'base64url').toString()).challenge);
    } catch {
      throw fail();
    }
    const { deleted } = await challenges.remove({ _id: challenge, purpose, user: user ?? { $exists: false }, expires: { $gt: new Date() } });
    if (!deleted) {
      throw fail();
    }
    return challenge;
  }

  async getAll(userid) {
    const list = await passkeys.find({ user: id(String(userid)) }, { sort: { created: 1 } });
    return list.map(({ _id, name, synced, created, used }) => ({ _id, name, synced, created, used }));
  }

  async getCredentials(user) {
    return (await passkeys.find({ user })).map(({ credential, transports }) => ({ id: credential, transports }));
  }

  /* ---- New passkey: the caller already asked who it is ---- */

  async getCreation(user) {
    const known = await this.getCredentials(user._id);
    if (known.length >= MAX_PASSKEYS) {
      throw new RuleError('passkey_count', 'There are too many passkeys.');
    }
    return generateRegistrationOptions({
      rpName: 'Syncoop', rpID: hostname, userID: new Uint8Array(user._id.id), userName: user.contact.email, userDisplayName: user.contact.firstname + ' ' + user.contact.lastname, challenge: await this.createChallenge('create', user._id),
      timeout: MINUTES * 60000, excludeCredentials: known, authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, supportedAlgorithmIDs: ALGORITHMS
    });
  }

  async create(userid, { response, name }) {
    const user = await users.getById(id(String(userid)));
    const expectedChallenge = await this.useChallenge(response, 'create', user._id);
    const { verified, registrationInfo } = await verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: origin, expectedRPID: hostname, requireUserVerification: true, supportedAlgorithmIDs: ALGORITHMS }).catch((error) => {
      this.logger.warn('Passkey refused: ' + error.message);
      throw fail();
    });
    if (!verified) {
      throw fail();
    }
    const { credential, credentialBackedUp } = registrationInfo;
    await passkeys.insert({
      user: user._id, credential: credential.id, key: Buffer.from(credential.publicKey).toString('base64url'), counter: credential.counter, transports: (credential.transports || []).slice(0, 10).map(String), name: text(name).trim().slice(0, 100) || 'Passkey',
      synced: credentialBackedUp, created: new Date()
    });
    this.container.get('externalcontact').sendSecurityChange(user, 'passkeyadded');
    return this.getAll(user._id);
  }

  /** Without any passkey nor password, nobody could sign in. */
  async remove(user, passkeyid) {
    const others = await passkeys.count({ user: user._id, _id: { $ne: id(String(passkeyid)) } });
    if (!user.password && others === 0) {
      throw new RuleError('passkey_last', 'It is the only way to sign in: choose a password first.');
    }
    const { deleted } = await passkeys.remove({ user: user._id, _id: id(String(passkeyid)) });
    return deleted ? this.getAll(user._id) : null;
  }

  removeAll(user) {
    return passkeys.remove({ user });
  }

  /* ---- Use of a passkey ---- */

  /** To sign in, the device proposes the accounts it knows. Later, only the passkeys of the user are accepted. */
  async getRequest(userid = undefined) {
    const user = userid && id(String(userid));
    const credentials = user && await this.getCredentials(user);
    if (credentials?.length === 0) {
      throw new RuleError('passkey_none', 'This account has no passkey.');
    }
    return generateAuthenticationOptions({ rpID: hostname, challenge: await this.createChallenge(user ? 'confirm' : 'login', user), timeout: MINUTES * 60000, allowCredentials: credentials, userVerification: 'required' });
  }

  /** The user of the passkey, with their secrets. With `userid`, only this one is accepted. */
  async verify(response, userid = undefined) {
    const owner = userid && id(String(userid));
    const expectedChallenge = await this.useChallenge(response, owner ? 'confirm' : 'login', owner);
    const passkey = await passkeys.findOne({ credential: text(response.id), ...(owner && { user: owner }) });
    const user = passkey && await users.getById(passkey.user, true);
    if (user?.state !== 'active') {
      throw fail();
    }
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response, expectedChallenge, expectedOrigin: origin, expectedRPID: hostname, requireUserVerification: true,
      credential: { id: passkey.credential, publicKey: new Uint8Array(Buffer.from(passkey.key, 'base64url')), counter: passkey.counter, transports: passkey.transports }
    }).catch((error) => {
      this.logger.warn('Passkey refused: ' + error.message);
      throw fail();
    });
    if (!verified) {
      throw fail();
    }
    await passkeys.update({ _id: passkey._id }, { $set: { counter: authenticationInfo.newCounter, synced: authenticationInfo.credentialBackedUp, used: new Date() } });
    return user;
  }
}
