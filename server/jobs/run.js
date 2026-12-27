import db from '../db/connection.js';
import logger from '../logger.js';
import { loadSettings } from '../modules/settings.js';
import { runUnlessLocked } from '../services/lock.js';

/**
 * Run a job once at a time, even with several servers, and remember how it ended for the monitoring. A failure does not stop the process: what was
 * started, such as an email, is finished first.
 */
export async function runJob(name, task) {
  const save = async (values, removed) => {
    await db.get('jobs').insertIfMissing({ name }, { name });
    await db.get('jobs').update({ name }, { $set: values, $unset: removed });
  };
  try {
    const done = await runUnlessLocked('job:' + name, async () => {
      await loadSettings();
      await task();
      await save({ done: new Date() }, { failed: '', error: '' });
    });
    if (!done) {
      logger.info('The job ' + name + ' already runs');
    }
  } catch (error) {
    logger.error(error);
    await save({ failed: new Date(), error: String(error.message).slice(0, 300) }, {}).catch((failure) => logger.error(failure));
  }
}
