import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('legalrates', () => Container.get('legalrate').runDaily());
await db.close();
