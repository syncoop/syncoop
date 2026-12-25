import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('payments', async () => {
  await Container.get('payment').runOften();
  await Container.get('plan').runOften();
});

// The managers are notified
await Container.get('externalcontact').close();
await db.close();
