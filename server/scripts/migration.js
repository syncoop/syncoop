// Tell if a change of the models needs a migration, or create the file of a new one. See migrations/README.md.
// Usage: npm run migration [-- add <short-name>]
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { FOLDER, getMigrations } from '../services/migrations.js';
import { checkMigrations, getChanges, getRelease } from './releases.js';

const [command, name] = process.argv.slice(2);
const release = getRelease();
const names = await getMigrations();

if (command === 'add') {
  if (!release) {
    throw new Error('There is no release yet (no tag such as v1.0.0): change the models directly.');
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name || '')) {
    throw new Error('Usage: npm run migration -- add <short-name>');
  }
  const file = path.join(FOLDER, String(Number(names.at(-1)?.slice(0, 4) || 0) + 1).padStart(4, '0') + '-' + name + '.js');
  writeFileSync(file, 'export default {\n  async up({ db }) {\n    throw new Error(\'Not written yet\');\n  }\n};\n', { flag: 'wx' });
  console.log('Created ' + file);
} else if (!release) {
  console.log('No release yet: the models can change without a migration.');
} else {
  console.log('Last release: ' + release + '. Migrations: ' + (names.join(', ') || 'none'));
  const changes = getChanges(release, 'server/db');
  if (changes.length > 0) {
    console.log('Models changed since, check if the saved data needs a migration:\n' + changes.map(({ state, file }) => '  ' + state + ' ' + file).join('\n'));
  }
}
const problems = checkMigrations(await getMigrations());
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
}
