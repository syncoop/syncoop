import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('retention', () => Container.get('privacy').applyRetention());
await db.close();
