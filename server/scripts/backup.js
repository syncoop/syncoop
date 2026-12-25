// Save the database and the uploaded files in a new folder. The server can keep running.
// Usage: npm run backup -- <folder>
import { createBackup } from '../services/backup.js';

const [folder] = process.argv.slice(2);
if (!folder) {
  throw new Error('Usage: npm run backup -- <folder>');
}
console.log('Backup written in ' + await createBackup(folder));
