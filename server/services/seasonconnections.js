import * as sci from '../db/sci.js';
import { requestOutside } from '../modules/outside.js';
import { encrypt, decrypt } from './mail/secrets.js';
import { change } from './lock.js';
import { RuleError } from './errors.js';
import { readCalendar, readStatement } from './seasonfeeds.js';

const invalid = () => new RuleError('season_feed', 'Invalid rental calendar or statement.');

async function download(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || value.length > 4096) throw invalid();
    const { status, body } = await requestOutside(url.href, { timeout: 10000 });
    if (status === 200) return readCalendar(body);
  } catch {
    // Network errors may contain the private calendar URL.
  }
  throw invalid();
}

export async function listFeeds(condo) {
  return (await sci.seasonfeeds.getAll(condo)).map(({ _id, property, source, synced, failed, credentials }) =>
    ({ _id, property, source, synced, failed, connected: !!credentials }));
}

export async function connectFeed(condo, { source, property, url, csv }) {
  const values = sci.seasonfeeds.validate({ condo, source, property });
  if (!url && !csv) throw invalid();
  if (csv) {
    try {
      values.statement = readStatement(csv);
    } catch {
      throw invalid();
    }
  }
  if (url) {
    values.events = await download(url);
    values.credentials = encrypt(url);
    values.synced = new Date();
    values.failed = false;
  }
  return change(condo, async () => {
    if ((await sci.properties.getById(condo, values.property))?.type !== 'dwelling') throw invalid();
    const feeds = await sci.seasonfeeds.getAll(condo, { property: values.property });
    const previous = feeds.find(feed => feed.source.toLowerCase() === values.source.toLowerCase());
    if (previous) {
      await sci.seasonfeeds.collection.update({ condo, _id: previous._id }, { $set: { ...values, source: previous.source } });
      return { _id: previous._id };
    }
    if (feeds.length >= 12) throw invalid();
    const { _id } = await sci.seasonfeeds.create(values);
    return { _id };
  });
}

export async function refreshFeed(condo, _id) {
  const feed = await sci.seasonfeeds.getById(condo, _id);
  if (!feed?.credentials) return null;
  const { credentials, synced } = feed;
  const filter = { condo, _id, credentials, synced };
  let events;
  try {
    events = await download(decrypt(credentials));
  } catch {
    await sci.seasonfeeds.collection.update(filter, { $set: { failed: true } });
    throw invalid();
  }
  return change(condo, () => sci.seasonfeeds.collection.update(filter, { $set: { events, synced: new Date(), failed: false } }));
}

export async function refreshFeeds() {
  const feeds = await sci.seasonfeeds.collection.find({ credentials: { $exists: true } }, { projection: { condo: 1 } });
  for (const { condo, _id } of feeds) {
    try {
      await refreshFeed(condo, _id);
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
    }
  }
}
