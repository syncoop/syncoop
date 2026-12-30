import config from '../config.js';
import { CONTRACTS } from '../modules/contracts.js';
import { modules } from '../modules/index.js';
import { canConfigure, getFields, getServerSettings, getSettings, getState, loadSettings } from '../modules/settings.js';
import { states } from '../modules/state.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { encrypt } from './mail/secrets.js';

const isEmpty = (value) => value === undefined || value === null || value === '';
const isPossible = (module) => module.isPossible?.(config) !== false;
const isAllowed = (module) => isPossible(module) && (canConfigure() || isDefault(module));

/** On without any choice of an administrator. A private module has to be turned on, unless it says something else. */
function isDefault(module) {
  const check = module.isDefault || CONTRACTS[module.kind].isDefault;
  return check ? !!check(config, module.id) : !module.private;
}

/** Everything that it needs is filled in. */
function isReady(module) {
  const settings = getSettings(module.id);
  return getFields(module).every(({ key, optional, type }) => optional || type === 'checkbox' || !isEmpty(settings[key]));
}

function isOn(module) {
  const { on, off } = getState(module.id);
  return module.fixed || (isPossible(module) && !off && ((canConfigure() && !!on) || isDefault(module)));
}

function isUsed({ kind }) {
  const { usedBy } = CONTRACTS[kind];
  return !usedBy || modules.some(module => (typeof usedBy === 'function' ? usedBy(module) : module.kind === usedBy) && isActive(module));
}
const isActive = (module) => isOn(module) && isReady(module) && isUsed(module);

/** A value of the form, or undefined when it is empty. */
function readValue({ key, type = 'text', max, pattern }, value) {
  const fail = () => {
    throw Object.assign(new RuleError('module_field', 'The field `' + key + '` is not valid.'), { details: { field: key } });
  };
  if (type === 'checkbox') {
    return value === true;
  }
  if (isEmpty(value)) {
    return undefined;
  }
  if (type === 'number') {
    const number = Number(value);
    return Number.isInteger(number) && number >= 0 && number <= (max ?? 1e9) ? number : fail();
  }
  const text = typeof value === 'string' ? value.trim() : fail();
  if (text.length > (max || 1000) || (pattern && !pattern.test(text)) || (type === 'url' && !(URL.canParse(text) && /^https?:$/.test(new URL(text).protocol)))) {
    fail();
  }
  return text;
}

/**
 * Connections with the outside services. The server gives the first settings, then an administrator can turn them on or off and configure them, without a
 * restart. Once off, nothing new starts with a service, but what was already given to it is still followed: a letter on its way, or a payment.
 */
export default class ModuleService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** The ones which can be used now. */
  async getGeneratorProviders() {
    await loadSettings();
    return modules.filter(module => module.documentGenerators?.length && isActive(module));
  }

  async getActive(kind) {
    await loadSettings();
    return modules.filter((module) => module.kind === kind && isActive(module));
  }

  async getFirst(kind) {
    return (await this.getActive(kind))[0];
  }

  /** On or off, with `off`. */
  async getStates(kind) {
    await loadSettings();
    return modules.filter((module) => module.kind === kind).map((module) => ({ module, off: !isActive(module) }));
  }

  /** Also when they are off, to end what was started. */
  async getConfigured(kind) {
    await loadSettings();
    return modules.filter((module) => module.kind === kind && isReady(module));
  }

  /** Known by this server, on or off. */
  getNames(kind) {
    return modules.filter((module) => module.kind === kind).map(({ id }) => id);
  }

  /** Also when it is off, to follow what was started. */
  find(kind, id) {
    return modules.find((module) => module.kind === kind && module.id === id);
  }

  /** Before something new. */
  async check(kind, id) {
    const module = (await this.getActive(kind)).find((item) => item.id === id);
    if (!module) {
      throw new RuleError('module_off', 'This service is turned off.');
    }
    return module;
  }

  /* ---- For the administrators ---- */

  /** The secrets are never sent back: only whether there is one. */
  describeSettings(module) {
    const settings = getSettings(module.id);
    return getFields(module).map(({ key, type = 'text', label, help, secret, optional, boundTo }) => ({
      key, type, label, help, secret: !!secret, optional: !!optional || type === 'checkbox', boundTo, ...(secret ? { filled: !isEmpty(settings[key]) } : { value: settings[key] })
    }));
  }

  async getAll() {
    await loadSettings();
    return modules.map((module) => {
      const { id, kind, name, company, website, description, data, domains, fields, fixed, redirect } = module;
      const { used, problem, text, values } = getState(id);
      const [on, ready, active] = [isOn(module), isReady(module), isActive(module)];
      return {
        // Catalogue placement only. The technical contract and activation still belong to kind.
        categories: [kind, ...(module.alsoListedIn || [])],
        id, kind, name, company, website, description, data, redirect, domains: typeof domains === 'function' ? domains(getSettings(id)) : domains, account: !!fields, fixed: !!fixed, private: !!module.private, single: !!CONTRACTS[kind].single,
        on, active, allowed: isAllowed(module), state: active ? 'on' : (on ? (ready ? 'waiting' : 'incomplete') : (isAllowed(module) ? 'off' : 'forbidden')),
        settings: this.describeSettings(module), configurable: canConfigure() && getFields(module).length > 0, saved: canConfigure() && !!text, broken: !!text && !values, used, problem
      };
    });
  }

  getModule(id) {
    const module = modules.find((item) => item.id === id);
    if (!module) {
      throw new InvalidRequestError('Unknown module.');
    }
    return module;
  }

  async setActive(id, active) {
    const module = this.getModule(id);
    if (module.fixed || typeof active !== 'boolean') {
      throw new InvalidRequestError('This module cannot change.');
    }
    await loadSettings();
    if (active && !isAllowed(module)) {
      throw new RuleError('module_forbidden', 'The settings of the server do not allow this service.');
    }
    if (active && !isReady(module)) {
      throw new RuleError('module_settings', 'The settings of this module are missing.');
    }
    this.logger.info('Turning ' + (active ? 'on' : 'off') + ' the module ' + id);
    await states.update({ _id: id }, active ? { $set: { on: true }, $unset: { off: '' } } : { $set: { off: true }, $unset: { on: '' } }, { upsert: true });
    return this.getAll();
  }

  /** They are first tried with the service. The caller already asked who it is. */
  async saveSettings(id, given = {}) {
    const module = this.getModule(id);
    await loadSettings();
    if (!canConfigure()) {
      throw new RuleError('module_forbidden', 'The settings are only on the server.');
    }
    const previous = getSettings(id);
    const values = {};
    const kept = {}; // Secrets which are not typed again
    for (const field of getFields(module)) {
      const { key, secret, optional, type, boundTo, only } = field;
      const isUnused = !!only && isEmpty(readValue({ key: only }, given[only]));
      const value = readValue(field, given[key]);
      if (secret && value === undefined && !isEmpty(previous[key]) && given[key] !== null && !isUnused) {
        if (boundTo && readValue({ key: boundTo }, given[boundTo]) !== previous[boundTo]) {
          throw new RuleError('module_secret', 'The secret must be typed again for another server.');
        }
        kept[key] = previous[key];
      } else {
        values[key] = value ?? null;
        if (value === undefined && !optional) {
          throw Object.assign(new RuleError('module_field', 'The field `' + key + '` is missing.'), { details: { field: key } });
        }
      }
      if (type === 'checkbox') {
        values[key] = value;
      }
    }
    const all = Object.fromEntries(Object.entries({ ...values, ...kept }).map(([key, value]) => [key, value ?? undefined]));
    try {
      await module.checkSettings?.(all);
    } catch (error) {
      if (['module_refused', 'module_field'].includes(error.code)) {
        throw error;
      }
      throw Object.assign(new RuleError('module_refused', 'The service refused these settings.'), { details: { reason: String(error.details?.reason ?? error.message).slice(0, 300) } });
    }
    // A secret of the server stays there and follows it, unless it is only for one address: this address is now saved
    const server = getServerSettings(module);
    const bound = new Set(getFields(module).filter(({ boundTo }) => boundTo).map(({ key }) => key));
    for (const [key, value] of Object.entries(kept)) {
      if (bound.has(key) || server[key] !== value) {
        values[key] = value;
      }
    }
    await states.update({ _id: id }, { $set: { values: encrypt(values) }, $unset: { problem: '' } }, { upsert: true });
    this.logger.info('New settings of the module ' + id);
    return this.getAll();
  }

  /** Back to the ones of the server. */
  async resetSettings(id) {
    this.getModule(id);
    await states.update({ _id: id }, { $unset: { values: '' } });
    return this.getAll();
  }

  /** For the privacy policy: who can receive which data. */
  async getPublic() {
    return (await this.getAll()).filter(({ active, data }) => active && data.length > 0).map(({ id, kind, name, company, website, data, account }) => ({ id, kind, name, company, website, data, account }));
  }
}
