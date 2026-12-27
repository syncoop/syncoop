import { spawn } from 'node:child_process';
import { readdirSync, statSync, watch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Starts the server for the development, and starts it again when a source changes: node scripts/dev-watch.js [options of node].
 * `node --watch` also restarts when a file is only read, as Windows writes the date of the last access: each email did it.
 */
const root = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['db', 'emails', 'jobs', 'locales', 'modules', 'routes', 'services'];
const isSource = (name) => /\.(js|json|pug|png)$/.test(name);
const DELAY = 200; // Several files are often saved together

let child;
let timer;
let stopping = false;
let restarting = false;

const getVersion = (file) => {
  try {
    const { mtimeMs, size } = statSync(file);
    return mtimeMs + '/' + size;
  } catch {
    return undefined; // Removed
  }
};

const versions = new Map();
for (const folder of ['.', ...FOLDERS]) {
  for (const name of readdirSync(path.join(root, folder), { recursive: folder !== '.' }).filter(isSource)) {
    const file = path.join(root, folder, name);
    versions.set(file, getVersion(file));
  }
}

function start() {
  const current = spawn(process.execPath, [...process.argv.slice(2), 'index.js'], { cwd: root, stdio: 'inherit' });
  child = current;
  current.on('exit', (code) => {
    child = undefined;
    if (stopping) {
      process.exit(code ?? 0);
    }
    // The port is free now
    if (restarting) {
      restarting = false;
      start();
    } else {
      console.log('The server stopped. It starts again after the next change.');
    }
  });
}

function restart(file) {
  console.log('Restarting the server: ' + path.relative(root, file) + ' changed');
  if (child) {
    restarting = true;
    child.kill();
  } else {
    start();
  }
}

for (const folder of ['.', ...FOLDERS]) {
  watch(path.join(root, folder), { recursive: folder !== '.' }, (event, name) => {
    const file = name && path.join(root, folder, name);
    const version = file && isSource(name) ? getVersion(file) : undefined;
    if (!file || !isSource(name) || version === versions.get(file)) {
      return;
    }
    versions.set(file, version);
    clearTimeout(timer);
    timer = setTimeout(restart, DELAY, file);
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true;
    if (!child) {
      process.exit(0);
    }
    child.kill(signal);
  });
}
start();
