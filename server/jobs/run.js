import db from '../db/connection.js';
import logger from '../logger.js';
import { loadSettings } from '../modules/settings.js';
import { runUnlessLocked } from '../services/lock.js';
import { notifyFailure } from '../services/monitor.js';

/**
 * Run a job once at a time, even with several servers, and remember how it ended for the monitoring. A failure does not stop the process: what was
 * started, such as an email, is finished first.
 */
export async function runJob(name, task) {
  const runs = db.get('jobRuns');
  const save = async (values, removed) => {
    await db.get('jobs').insertIfMissing({ name }, { name });
    await db.get('jobs').update({ name }, { $set: values, $unset: removed });
  };
  try {
    const done = await runUnlessLocked('job:' + name, async () => {
      const started = new Date();
      const { _id } = await runs.insert({ name, started });
      try {
        await loadSettings();
        await task();
        const done = new Date();
        await save({ done }, { failed: '', error: '' });
        await runs.update({ _id }, { $set: { done } });
      } catch (error) {
        const failed = new Date();
        await runs.update({ _id }, { $set: { failed, kind: error.name || 'Error' } });
        await save({ failed, error: String(error.message).slice(0, 300) }, {});
        await notifyFailure(name, failed).catch(failure => logger.error(failure));
        throw error;
      }
    });
    if (!done) {
      logger.info('The job ' + name + ' already runs');
    }
  } catch (error) {
    logger.error(error);
  }
}
