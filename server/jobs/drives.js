import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('drives', () => Container.get('drive').runAll());
await db.close();
