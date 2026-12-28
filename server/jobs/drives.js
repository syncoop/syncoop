import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('drives', async () => {
  await Container.get('drive').runAll();
  await Container.get('vault').runAll();
});
await db.close();
