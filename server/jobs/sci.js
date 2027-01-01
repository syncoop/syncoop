import { processAgencies } from '../services/agencyAutomation.js';
import Container from '../container.js';
import db from '../db/connection.js';
import { stopBrowser } from '../services/DocumentService.js';
import { runJob } from './run.js';

await runJob('sci', () => Container.get('sci').runDaily());

await runJob('agency', () => processAgencies(Container));

// The managers are notified of the late rents
await Container.get('externalcontact').close();
await stopBrowser();
await db.close();
