import Container from '../container.js';
import db from '../db/connection.js';

await Container.get('sci').runDaily();

// The managers are notified of the late rents
await Container.get('externalcontact').close();
await db.close();
