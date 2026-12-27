import Container from '../container.js';
import db from '../db/connection.js';
import { stopBrowser } from '../services/DocumentService.js';
import { runJob } from './run.js';

await runJob('fundraisings', async () => {
  await Container.get('accounting').confirmDueEntries();
  await Container.get('funding').recordAllPayments();
  const failures = await Container.get('fundraising').confirmDueCalls();
  if (failures > 0) {
    throw new Error(failures + ' calls for funds could not be finished: the next run tries again.');
  }
});

// The owners and the managers are notified of the new documents
await Container.get('externalcontact').close();
await stopBrowser();
await db.close();
