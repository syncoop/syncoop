// Fill an empty development database with an administrator and the default accounting data.
// With --demo, also add an example: a condominium and an SCI, with their accounts.
// Usage: MONGODB_URI=... TOKEN_SECRET=... node scripts/dev-seed.js [--demo]
import { MongoClient } from 'mongodb';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Only for the development: the passwords are known by everybody.');
}
const withDemo = process.argv.includes('--demo');
process.env.NODE_ENV = 'test'; // No log nor email preview
process.env.PASSWORD_MIN = '4'; // Only for these users
delete process.env.SMTP_HOST; // No confirmation email to the administrator

// Check first with a separate connection: the application creates its indexes as soon as it is loaded
const client = new MongoClient(process.env.MONGODB_URI);
const isEmpty = async (name) => await client.db().collection(name).countDocuments() === 0;
const createAdmin = await isEmpty('users');
const createDefaults = await isEmpty('accountingnumbers');
await client.close();
if (!createAdmin && !createDefaults && !withDemo) process.exit();

const { default: container } = await import('../container.js');
const { default: db } = await import('../db/connection.js');
const { default: config } = await import('../config.js');

async function waitForCount(collection, query, expected) {
  for (let i = 0; i < 100; ++i) {
    if (await db.get(collection).count(query) >= expected) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The default ' + collection + ' were not created.');
}

if (createAdmin) {
  await container.get('user').create({
    username: 'admin',
    password: 'admin',
    contact: { firstname: 'Dev', lastname: 'Admin', email: 'admin@example.com' },
    language: 'en'
  });
  await db.get('users').update({ username: 'admin' }, { $set: { state: 'active', roles: ['ROLE_USER', 'ROLE_ADMIN'], terms: { version: config.legal.terms, date: new Date() } } });
  console.log('Administrator created: admin / admin');
}

if (createDefaults) {
  await container.get('accounting').createDefaultAccountingNumbers();
  // The child numbers are created in the background, and the expense categories need them
  const codes = ['401', '450', '512', '601', '602', '603', '662', '701', '702'];
  await waitForCount('accountingnumbers', { code: { $in: codes } }, codes.length);
  await container.get('expense').createDefaultCategories();
  console.log('Default accounting numbers and expense categories created');
}

if (withDemo) {
  const { createDemo } = await import('./dev-demo.js');
  await createDemo({ container, db, config });
}

await db.close();
process.exit();
