import app from './app.js';
import container from './container.js';
import worker from './worker.js';
import db from './db/connection.js';
import { loadSettings } from './modules/settings.js';

// Background tasks (tracking, notifications...) are not awaited by the routes: log their failures rather than stopping the server
process.on('unhandledRejection', (error) => {
  console.error('Unhandled rejection', error);
});

await db.checkReplicaSet();
await db.checkIndexes();
await loadSettings();
await worker();
container.get('externalcontact').check();

const port = process.env.PORT || 4000;
app.listen(port, (error) => {
  if (error) {
    throw error;
  }
  console.log(`listening on ${port}`);
});
