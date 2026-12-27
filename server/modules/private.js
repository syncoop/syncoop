import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RuleError } from '../services/errors.js';
import { createHttp, refuse } from './http.js';
import { getSettings } from './settings.js';

/** What a private module can use. It is given to its function, so that its files do not depend on where this server is installed. */
const tools = { createHttp, refuse, getSettings, RuleError };

/**
 * Modules which are not in this repository: each folder of `directory` is one of them. They have all the rights of the server, so they can only be added
 * by who installs it, never from the website.
 */
export async function loadPrivate(directory) {
  if (!directory) {
    return [];
  }
  const root = path.resolve(directory);
  if (!existsSync(root)) {
    throw new Error('The folder of MODULES_PATH does not exist: ' + root);
  }
  const names = readdirSync(root).filter((name) => !name.startsWith('.') && name !== 'node_modules' && statSync(path.join(root, name)).isDirectory()).sort();
  const modules = [];
  for (const name of names) {
    try {
      const file = ['index.js', 'index.mjs'].map((item) => path.join(root, name, item)).find((item) => existsSync(item));
      if (!file) {
        throw new Error('it has no index.js.');
      }
      const { default: content } = await import(pathToFileURL(file));
      const module = typeof content === 'function' ? await content(tools) : content;
      if (module?.id !== name) {
        throw new Error('its `id` must be the name of its folder.');
      }
      modules.push({ ...module, private: true });
    } catch (error) {
      throw new Error('The private module `' + name + '` cannot be used: ' + error.message, { cause: error });
    }
  }
  return modules;
}
