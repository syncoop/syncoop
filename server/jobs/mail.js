import Container from '../container.js';
import db from '../db/connection.js';
import { stopBrowser } from '../services/DocumentService.js';
import { runJob } from './run.js';

await runJob('mail', () => Container.get('mail').runHourly());

// The recipients are reminded, and the managers notified
await Container.get('externalcontact').close();
await stopBrowser();
await db.close();
