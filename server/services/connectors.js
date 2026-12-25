import { connectors } from '../db/connectors.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { decrypt, encrypt } from './mail/secrets.js';

/**
 * Accounts of a condominium or an SCI with external providers, for one use (`kind`). They are always optional, and belong to the entity itself: the
 * money and the invoices are its own ones. The secrets are encrypted, and never sent back.
 */
export class Connectors {
  constructor(kind, providers) {
    this.kind = kind;
    this.providers = providers;
  }

  async getAll(condoid) {
    const known = new Map((await connectors.getAll(condoid, { kind: this.kind })).map((item) => [item.provider, item]));
    return Object.entries(this.providers).map(([provider, { name, website, fields, isTest }]) => {
      const connector = known.get(provider);
      const values = connector && decrypt(connector.credentials);
      return {
        provider, name, website, choice: !isTest, fields: fields.map(({ key, secret, optional }) => ({ key, secret: !!secret, optional: !!optional })),
        ...(connector && { connected: connector.updated, test: connector.test, broken: !values, values: Object.fromEntries(fields.filter(({ secret }) => !secret).map(({ key }) => [key, values?.[key]])) })
      };
    });
  }

  /** The ones which can be used now. */
  async getUsable(condoid) {
    return (await this.getAll(condoid)).filter(({ connected, broken }) => connected && !broken);
  }

  /** `reference` is what the provider can check, such as a SIREN number. */
  async save(condo, provider, values, reference = condo.siren) {
    const target = Object.hasOwn(this.providers, provider) ? this.providers[provider] : undefined;
    if (!target) {
      return null;
    }
    const [previous] = await connectors.getAll(condo._id, { kind: this.kind, provider });
    const known = previous && decrypt(previous.credentials);
    const credentials = { test: values.test === true };
    for (const { key, optional, max = 1000 } of target.fields) {
      // A secret which is not given again stays the same
      credentials[key] = String(values[key] ?? '').trim().slice(0, max) || known?.[key];
      if (!credentials[key] && !optional) {
        throw new InvalidRequestError('The field `' + key + '` is missing.');
      }
    }
    target.checkFields?.(credentials);
    // Some accounts know by themselves whether they are test ones
    const checked = await target.check(credentials, reference);
    credentials.test = checked?.test ?? target.isTest?.(credentials) ?? credentials.test;
    await connectors.collection.update({ condo: condo._id, kind: this.kind, provider }, { $set: { credentials: encrypt(credentials), test: credentials.test, updated: new Date() } }, { upsert: true });
    return { saved: true, test: credentials.test };
  }

  remove(condoid, provider) {
    return connectors.remove(condoid, { kind: this.kind, provider: String(provider) });
  }

  async getCredentials(condoid, provider) {
    const [connector] = await connectors.getAll(condoid, { kind: this.kind, provider: String(provider) });
    const credentials = connector && decrypt(connector.credentials);
    if (!credentials) {
      throw new RuleError('connector_missing', 'This provider is not connected.');
    }
    return credentials;
  }
}
