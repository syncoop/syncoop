import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('pictures', () => Container.get('picture').runHourly());
await db.close();
