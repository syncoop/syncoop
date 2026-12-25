import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import config from '../../config.js';

const ALGORITHM = 'aes-256-gcm';
const getKey = () => Buffer.from(hkdfSync('sha256', config.secretsKey, '', 'syncoop-secrets', 32));

/** Encrypt a value kept in the database, such as the key of a provider. The database alone does not reveal it. */
export function encrypt(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const content = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), content].map((part) => part.toString('base64')).join('.');
}

/** Returns undefined when it was encrypted with another key, or changed. */
export function decrypt(text) {
  try {
    const [iv, tag, content] = String(text).split('.').map((part) => Buffer.from(part, 'base64'));
    const decipher = createDecipheriv(ALGORITHM, getKey(), iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(content), decipher.final()]).toString('utf8'));
  } catch {
    return undefined;
  }
}
