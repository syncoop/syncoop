import config from '../config.js';
import db from '../db/connection.js';
import logger from '../logger.js';
import { createBackup, getBackups, removeOldBackups } from '../services/backup.js';
import { runJob } from './run.js';

const RECENT = 20 * 3600 * 1000;

await runJob('backup', async () => {
  const { directory, keep } = config.backup;
  const [last] = await getBackups(directory);
  // The server was restarted since
  if (last && Date.now() - last.date < RECENT) {
    return;
  }
  logger.info('Backup written in ' + await createBackup(directory));
  logger.info('Old backups removed', await removeOldBackups(directory, keep));
});
await db.close();
