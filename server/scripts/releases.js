import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const RELEASE = /^v?\d+\.\d+\.\d+$/;
const git = (cwd, ...values) => execFileSync('git', values, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split('\n').map((line) => line.trim()).filter(Boolean);

/** Last release of this branch: a tag such as v1.0.0. Undefined before the first one. */
export function getRelease(cwd = root) {
  return git(cwd, 'tag', '--merged', 'HEAD', '--sort=-v:refname').find((tag) => RELEASE.test(tag));
}

/** Changes of a folder since a tag, committed or not: [{ state, file }], with the states of git (M, D...). */
export function getChanges(tag, folder, cwd = root) {
  return git(cwd, 'diff', '--no-renames', '--name-status', tag, '--', folder).map((line) => ({ state: line[0], file: line.slice(1).trim() }));
}

/** What is wrong with the migrations, from the names of the folder and the tags. */
export function checkMigrations(names, cwd = root) {
  const release = getRelease(cwd);
  if (!release) {
    return names.map((name) => name + ': there is no release yet, change the models directly');
  }
  const folder = 'server/migrations';
  const isMigration = (file) => file.endsWith('.js');
  const released = git(cwd, 'ls-tree', '--name-only', release, folder + '/').filter(isMigration).map((file) => path.posix.basename(file, '.js'));
  const last = released.sort().at(-1) || '';
  return [
    ...getChanges(release, folder, cwd).filter(({ state, file }) => state !== 'A' && isMigration(file)).map(({ file }) => file + ': released with ' + release + ', it cannot change'),
    ...names.filter((name) => !released.includes(name) && name < last).map((name) => name + ': its number has to be after ' + last)
  ];
}
