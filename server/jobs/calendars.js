import { refreshFeeds } from '../services/seasonconnections.js';
import Container from '../container.js';
import db from '../db/connection.js';
import { runJob } from './run.js';

await runJob('calendars', async () => {
  await refreshFeeds();
  await Container.get('calendarsync').runAll();
});
await db.close();
