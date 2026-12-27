import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('meters', () => Container.get('meterlink').runAll());
await db.close();
