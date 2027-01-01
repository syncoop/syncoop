import container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';
import { processSocial } from '../services/agencySocial.js';

await runJob('social', () => processSocial(container));
await db.close();
