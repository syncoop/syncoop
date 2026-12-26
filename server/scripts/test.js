// Run the tests in several processes, each one with its own database: starting one is slow, so the files are shared between them.
// Usage: npm test [-- <part of the name of a file>...]. TEST_JOBS is the number of processes.
import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const names = process.argv.slice(2);
// The largest ones first, to not wait for them at the end
const files = ['api', 'services'].flatMap((folder) => readdirSync(path.join(root, 'test', folder)).map((name) => 'test/' + folder + '/' + name))
  .filter((file) => file.endsWith('.js') && (names.length === 0 || names.some((name) => file.includes(name))))
  .map((file) => ({ file, size: statSync(path.join(root, file)).size }))
  .sort((a, b) => b.size - a.size);
const jobs = Number(process.env.TEST_JOBS) || Math.max(2, Math.floor(availableParallelism() * 0.6));
const groups = Array.from({ length: Math.min(jobs, files.length) }, () => ({ files: [], size: 0 }));
for (const { file, size } of files) {
  const smallest = groups.reduce((a, b) => (b.size < a.size ? b : a));
  smallest.files.push(file);
  smallest.size += size;
}

function run(group) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['node_modules/mocha/bin/mocha.js', '--no-config', '--require', 'test/setup.js', '--timeout', '30000', '--reporter', 'json', ...group], { cwd: root });
    let output = '';
    child.stdout.on('data', (data) => { output += data; });
    child.stderr.on('data', (data) => { output += data; });
    child.on('close', (code) => {
      const start = output.search(/^\{\r?\n {2}"stats"/m);
      let report;
      try {
        report = JSON.parse(output.slice(start, output.lastIndexOf('\n}') + 2));
      } catch {
        return resolve({ group, passes: 0, failures: ['The tests did not run (code ' + code + ')\n' + output.slice(-3000)] });
      }
      const failures = report.failures.map(({ fullTitle, err }) => fullTitle + '\n' + (err.stack || err.message));
      if (failures.length === 0 && code !== 0) {
        failures.push('Stopped with the code ' + code);
      }
      // What the server wrote explains an unexpected error
      const errors = output.slice(0, start).split('\n').filter((line) => /error|exception/i.test(line));
      resolve({ group, passes: report.stats.passes, failures: failures.length > 0 && errors.length > 0 ? [...failures, 'Errors of the server:\n' + [...new Set(errors)].slice(0, 15).join('\n').slice(0, 3000)] : failures });
    });
  });
}

const results = await Promise.all(groups.map(async ({ files: group }, index) => {
  // All the databases at once would be slow to start
  await new Promise((resolve) => setTimeout(resolve, index * 700));
  const result = await run(group);
  console.log((result.failures.length === 0 ? 'ok     ' : 'FAILED ') + group.join(' ') + ' (' + result.passes + ')');
  return result;
}));

const failed = results.filter(({ failures }) => failures.length > 0);
for (const { group, failures } of failed) {
  console.error('\n' + group.join(' ') + '\n' + failures.join('\n\n'));
}
console.log('\n' + results.reduce((sum, { passes }) => sum + passes, 0) + ' tests passed' + (failed.length > 0 ? ', ' + failed.length + ' groups with failures' : ''));
process.exit(failed.length > 0 || files.length === 0 ? 1 : 0);
