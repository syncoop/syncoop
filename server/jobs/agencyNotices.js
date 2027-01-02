import container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';
import { processNotices } from '../services/agencyNotices.js';

await runJob('agencyNotices', () => processNotices(container));
await container.get('externalcontact').close?.();
await db.close();
