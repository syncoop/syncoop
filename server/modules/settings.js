import config from '../config.js';
import { decrypt } from '../services/mail/secrets.js';
import { CONTRACTS } from './contracts.js';
import { states } from './state.js';

/** Modules of this server, by identifier. */
export const known = new Map();
let saved = new Map();

/** What the administrators chose. It is read again before each use of a module, as the jobs do not share the memory of the server. */
export async function loadSettings() {
  const previous = saved;
  saved = new Map((await states.find()).map(({ _id, values, ...state }) => {
    const last = previous.get(_id);
    return [_id, { ...state, text: values, values: values && (last?.text === values ? last.values : decrypt(values)) }];
  }));
}

export const getState = (id) => saved.get(id) || {};

/** With MODULES_WEB=false, only the settings of the server count: an administrator can still turn a module off. */
export const canConfigure = () => config.modules.web;

/** The fields that an administrator fills in: the ones of its kind, then its own ones. */
export const getFields = ({ kind, settings = [] }) => [...settings, ...(CONTRACTS[kind].settings || [])];

/** What the server gives, without what the administrators saved. */
export function getServerSettings(module) {
  const values = Object.fromEntries(getFields(module).map(({ key, value }) => [key, value]));
  for (const read of [CONTRACTS[module.kind].fromServer, module.fromServer].filter(Boolean)) {
    Object.assign(values, Object.fromEntries(Object.entries(read(config, module.id) || {}).filter(([, value]) => value !== undefined)));
  }
  return values;
}

/** Settings of a module: what was saved on the website replaces what the server gives. An empty field is `undefined`. */
export function getSettings(id) {
  const module = known.get(id);
  const values = { ...(module && getServerSettings(module)), ...(canConfigure() && getState(id).values) };
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value ?? undefined]));
}
