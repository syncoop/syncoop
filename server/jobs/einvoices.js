import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('einvoices', () => Container.get('einvoice').runHourly());

// The managers are notified
await Container.get('externalcontact').close();
await db.close();
