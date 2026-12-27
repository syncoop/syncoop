import { runUnlessLocked } from './lock.js';

const PATIENCE = 24 * 3600000; // Before somebody is told that the service does not answer

/**
 * Send what is missing to the drive or to the calendar of somebody, once at a time, and remember in `collection` how it ended. `fatal` are the errors for which
 * somebody has to do something: they are told at once, and only once.
 */
export function runSync({ kind, item, collection, logger, fatal, task, notify }) {
  const { condo: owner, provider } = item;
  const save = (changes) => collection.update({ condo: owner, provider }, changes);
  return runUnlessLocked(kind + ':' + owner + provider, async () => {
    try {
      await task();
      await save({ $set: { done: new Date() }, $unset: { failed: '', error: '', notified: '' } });
    } catch (error) {
      logger.warn('The ' + kind + ' of #' + owner + ' failed: ' + error.message);
      const failed = item.failed || new Date();
      const code = error.code && /^[a-z_]+$/.test(error.code) ? error.code : kind + '_failed';
      const told = !item.notified && (fatal.includes(code) || Date.now() - failed > PATIENCE);
      await save({ $set: { failed, error: code, ...(told && { notified: true }) } });
      if (told) {
        await notify();
      }
    }
  });
}
