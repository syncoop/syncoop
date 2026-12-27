import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('calendars', () => Container.get('calendarsync').runAll());
await db.close();
