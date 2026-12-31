import { readFileSync } from 'node:fs';

// Only application constants name files. A template is plain text, never executable code or HTML.
const cache = new Map();
export function readTemplate(name) {
  if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)+$/.test(name)) throw new Error('Invalid template name: ' + name);
  if (!cache.has(name)) {
    const url = new URL('../templates/' + name + '.md', import.meta.url);
    const source = readFileSync(url, 'utf8').replace(/\r\n?/g, '\n').trim();
    const header = /^---\nversion: ([\w.-]+)\n---\n+/.exec(source);
    if (!header && source.startsWith('---')) throw new Error('Invalid template metadata: ' + name);
    const content = source.slice(header?.[0].length || 0);
    const heading = /^# ([^\n]+)\n+/.exec(content);
    const body = content.slice(heading?.[0].length || 0);
    if (!body) throw new Error('Empty template: ' + name);
    cache.set(name, Object.freeze({ version: header?.[1], title: heading?.[1] || '', body, content }));
  }
  return cache.get(name);
}

export function render(text, values, prompt) {
  return text.replace(/\{\{([\w.]+)(?:\|([^{}\n]+))?\}\}|\{\{|\}\}/g, (token, key, hint) => {
    if (hint && prompt) return prompt(key, hint);
    if (!key || hint || !Object.hasOwn(values, key) || values[key] == null) throw new Error('Invalid template variable: ' + token);
    return String(values[key]);
  });
}
