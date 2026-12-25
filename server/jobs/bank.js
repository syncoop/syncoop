import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('bank', () => Container.get('bank').synchronizeAll());

// The managers are notified when a connection ends
await Container.get('externalcontact').close();
await db.close();
