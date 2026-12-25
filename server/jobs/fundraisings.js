import Container from '../container.js';
import db from '../db/connection.js';
import { stopBrowser } from '../services/DocumentService.js';
import { runJob } from './run.js';

await runJob('fundraisings', async () => {
  await Container.get('accounting').confirmDueEntries();
  await Container.get('funding').recordAllPayments();
  await Container.get('fundraising').confirmDueCalls();
});

// The owners and the managers are notified of the new documents
await Container.get('externalcontact').close();
await stopBrowser();
await db.close();
