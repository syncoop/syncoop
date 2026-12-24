const queues = new Map();

/** Run the tasks of a same key one after the other, for the changes which depend on what they read first. */
export function runAlone(key, task) {
  const name = key.toString();
  const run = (queues.get(name) || Promise.resolve()).then(task);
  const queue = run.catch(() => {}).finally(() => {
    if (queues.get(name) === queue) {
      queues.delete(name);
    }
  });
  queues.set(name, queue);
  return run;
}
