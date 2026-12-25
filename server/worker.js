import path from 'node:path';
import Bree from 'bree';
import { getSchedule } from './jobs/schedule.js';
import logger from './logger.js';

export default function () {
  const bree = new Bree({
    logger: logger,
    root: path.join(import.meta.dirname, 'jobs'),
    jobs: getSchedule().map(({ name, hours }) => ({ name, interval: 'every ' + (hours < 1 ? hours * 60 + ' minutes' : hours + ' hours') }))
  });

  return bree.start();
}
