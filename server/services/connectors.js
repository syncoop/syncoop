import { getSettings } from '../modules/settings.js';
import { connectors } from '../db/connectors.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { decrypt, encrypt } from './mail/secrets.js';

const getPublic = ({ fields }, values) => Object.fromEntries(fields.filter(({ secret }) => !secret).map(({ key }) => [key, values?.[key]]));

/**
 * Accounts of a condominium, an SCI or an organisation with the modules of one kind. They are always optional, and belong to the entity itself: the
 * money, the letters and the invoices are its own ones. The secrets are encrypted, and never sent back.
 */
export class Connectors {
  /** `missing` is the code of the error when there is no account. */
  constructor(kind, container, missing = 'connector_missing') {
    this.kind = kind;
    this.container = container;
    this.missing = missing;
  }

  get modules() {
    return this.container.get('module');
  }

  /** A module which is off is only shown when it is connected. */
  async getAll(owner, includeLocal = false) {
    const known = new Map((await connectors.getAll(owner, { kind: this.kind })).map((item) => [item.provider, item]));
    const states = (await this.modules.getStates(this.kind)).filter(({ module, off }) => (includeLocal || !module.localAccount) && (!off || known.has(module.id)));
    const others = new Map(await Promise.all(states.map(async ({ module }) => [module.id, await this.getShared(owner, module)])));
    return states.map(({ module, off }) => {
      const { id: provider, name, website, description, fields, isTest, methods, qualified } = module;
      const connector = known.get(provider);
      const values = connector && decrypt(connector.credentials);
      const shared = connector ? undefined : others.get(provider);
      return {
        ...(module.social && !module.manual && getSettings(provider).client && getSettings(provider).secret && { socialLogin: true }),
        provider, name, website, ...(module.private && { private: true, description }), choice: !isTest, ...(off && { off }), ...(module.connect && { connect: true, account: values?.account }), ...(methods && { methods, qualified }),
        fields: fields.map(({ key, label, secret, optional, live }) => ({ key, label, secret: !!secret, optional: !!optional, live: !!live })),
        ...(shared && { shared: true, values: getPublic(module, shared) }), ...(connector && { connected: connector.updated, test: connector.test, broken: !values, values: getPublic(module, values) })
      };
    });
  }

  // Never fall back to another account when the organisation's key is broken.
  async availableAccounts(owner) {
    const available = [];
    for (const account of await this.getAll(owner, true)) {
      if (account.off || account.broken) continue;
      const module = this.modules.find(this.kind, account.provider);
      if (module.localAccount) {
        available.push({ module, kind: this.kind, global: false, test: false, credentials: () => module.localAccount(owner) });
        continue;
      }
      const global = !account.connected && module.globalAccount?.(getSettings(module.id));
      if (account.connected || global) available.push({
        module, kind: this.kind, connected: account.connected, global: !!global, test: !!(global ? global.test : account.test),
        credentials: () => global || this.getCredentials(owner, module.id)
      });
    }
    return available;
  }

  /** The ones which can be used now. */
  async getUsable(owner) {
    return (await this.getAll(owner)).filter(({ connected, broken, off }) => connected && !broken && !off);
  }

  /** The same account, already connected for something else. */
  async getShared(owner, { shares }) {
    const [connector] = shares ? await connectors.getAll(owner, { kind: shares.kind, provider: shares.id }) : [];
    return connector && decrypt(connector.credentials) || undefined;
  }

  /** `reference` is what the module can check, such as a SIREN number. */
  async save(owner, provider, values, reference = undefined) {
    const credentials = await this.check(owner, provider, values, reference);
    return credentials && this.store(owner, provider, credentials);
  }

  /** The credentials to store, once the provider accepted them. */
  async check(owner, provider, values, reference = undefined) {
    if (!this.modules.find(this.kind, provider)) {
      return null;
    }
    const target = await this.modules.check(this.kind, provider);
    if (target.localAccount) throw new InvalidRequestError('Local feeds have no connector credentials.');
    const [previous] = await connectors.getAll(owner, { kind: this.kind, provider });
    const known = previous ? decrypt(previous.credentials) : await this.getShared(owner, target);
    const credentials = { test: values.test === true };
    for (const { key, optional, live, boundTo, max = 1000 } of target.fields) {
      // A secret which is not given again stays the same. Some fields are only for a real account
      if (boundTo && known && !String(values[key] ?? '').trim() && values[boundTo] && values[boundTo] !== known[boundTo]) {
        throw new RuleError('module_secret', 'Enter the key again for another destination.');
      }
      credentials[key] = String(values[key] ?? '').trim().slice(0, max) || known?.[key];
      if (!credentials[key] && !optional && !(live && credentials.test)) {
        throw new InvalidRequestError('The field `' + key + '` is missing.');
      }
    }
    target.checkFields?.(credentials);
    // Some accounts know by themselves whether they are test ones
    const checked = await target.check(credentials, reference);
    credentials.test = checked?.test ?? target.isTest?.(credentials) ?? credentials.test;
    return credentials;
  }

  async store(owner, provider, credentials) {
    const values = () => ({ $set: { credentials: encrypt(credentials), test: credentials.test, updated: new Date() } });
    await connectors.collection.update({ condo: owner, kind: this.kind, provider }, values(), { upsert: true });
    // A new key of the same account replaces the old one everywhere
    const module = this.modules.find(this.kind, provider);
    const shared = await this.getShared(owner, module);
    if (shared && module.fields.every(({ key, secret }) => secret || shared[key] === credentials[key])) {
      await connectors.collection.update({ condo: owner, kind: module.shares.kind, provider: module.shares.id }, values());
    }
    return { saved: true, test: credentials.test };
  }

  /** The service replaced `refresh`. Nothing changes if the account was removed or connected again since then. */
  async renew(owner, provider, refresh, credentials) {
    const [connector] = await connectors.getAll(owner, { kind: this.kind, provider });
    if (connector && decrypt(connector.credentials)?.refresh === refresh) {
      await connectors.collection.update({ _id: connector._id, credentials: connector.credentials }, { $set: { credentials: encrypt(credentials) } });
    }
  }

  remove(owner, provider) {
    return connectors.remove(owner, { kind: this.kind, provider: String(provider) });
  }

  /** Also when the module is off: what was started is still followed. */
  async getCredentials(owner, provider) {
    const [connector] = await connectors.getAll(owner, { kind: this.kind, provider: String(provider) });
    const credentials = connector && decrypt(connector.credentials);
    if (!credentials) {
      throw new RuleError(this.missing, 'This provider is not connected.');
    }
    return credentials;
  }
}
