import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

const MINUTES = 15;
const ATTEMPTS = 5;
const hash = (content) => createHash('sha256').update(content).digest('hex');
export const isEqual = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** One-time code sent by email, kept in the field `path` of the document of the query. Returns it, or nothing when there is no such document. */
export async function createCode(collection, query, path) {
  const code = String(randomInt(1000000)).padStart(6, '0');
  const { matched } = await collection.update(query, { $set: { [path]: { hash: hash(query._id + path + code), expires: new Date(Date.now() + MINUTES * 60000), attempts: 0 } } });
  return matched ? code : undefined;
}

/** The attempts are counted before the code is compared: they cannot be made together. */
export async function checkCode(collection, query, path, code) {
  const current = await collection.increment({ ...query, [path + '.expires']: { $gt: new Date() }, [path + '.attempts']: { $lt: ATTEMPTS } }, { [path + '.attempts']: 1 });
  const known = current && path.split('.').reduce((value, key) => value?.[key], current);
  return !!known && isEqual(known.hash, hash(query._id + path + String(code ?? '').trim()));
}
