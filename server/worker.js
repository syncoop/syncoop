import path from 'node:path';
import Bree from 'bree';
import db from './db/connection.js';
import { getDelay, getSchedule } from './jobs/schedule.js';
import logger from './logger.js';

/** Each job goes on from its last run: a server which often restarts would never reach the end of an interval. */
export default async function () {
  const jobs = db.get('jobs');
  const schedule = getSchedule();
  for (const { name } of schedule) {
    await jobs.insertIfMissing({ name }, { name, started: new Date() });
  }
  const known = new Map((await jobs.find()).map((job) => [job.name, job]));
  const bree = new Bree({
    logger: logger,
    root: path.join(import.meta.dirname, 'jobs'),
    jobs: schedule.map(({ name, hours }) => ({ name, timeout: getDelay(known.get(name), hours), interval: hours * 3600000 }))
  });

  return bree.start();
}
