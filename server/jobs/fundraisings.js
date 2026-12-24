import Container from '../container.js';
import db from '../db/connection.js';

await Container.get('fundraising').confirmDueCalls();

// The owners and the managers are notified of the new documents
await Container.get('externalcontact').close();
await db.close();
