// Give the administration to a registered user, for the first one of a new installation. Their account is confirmed too.
// Usage: npm run admin -- <username>
import { MongoClient } from 'mongodb';

const [username] = process.argv.slice(2);
if (!username) {
  throw new Error('Usage: npm run admin -- <username>');
}
const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost/syncoop');
try {
  const { matchedCount } = await client.db().collection('users').updateOne({ username: username.toLowerCase() }, { $set: { state: 'active' }, $addToSet: { roles: 'ROLE_ADMIN' } });
  if (matchedCount === 0) {
    throw new Error('Unknown user `' + username + '`: register it on the website first.');
  }
  console.log('`' + username + '` is an administrator.');
} finally {
  await client.close();
}
